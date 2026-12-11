"""데이터셋과 분류된 등록 음원의 정규화 점수를 이용한 3곡 추천 규칙.

이 모듈은 추천 후보 조회와 추천 계산을 담당합니다. API와 결과 저장은 main.py가 담당합니다.
"""

import csv
import json
import math
import os
import random
import re
from collections.abc import Set
from contextlib import closing
from dataclasses import dataclass
from pathlib import Path

from .db import connect
from .schemas import SIDES, Emotion, Song, TasteSide


class ScoreDataError(Exception):
    """추천에 필요한 점수 파일이 없거나 유효한 후보를 만들 수 없을 때 발생합니다."""


@dataclass(frozen=True)
class ScoredSong:
    song_id: str
    dataset: str
    valence: float
    arousal: float
    predicted_emotion: str | None = None


MUSIC_EMOTIONS = {"좋음": "happy", "가라앉음": "sad", "예민함": "tense", "무난함": "calm"}


# 구현 제안: 목표 좌표는 기존 가상 추천곡의 값을 출발점으로 사용합니다.
# 실제 추천 적합도는 사용자 평가 후 조정해야 하며, 검증된 최적값은 아닙니다.
TARGETS: dict[str, tuple[tuple[float, float, str], ...]] = {
    "좋음": (
        (0.80, 0.70, "비슷한 분위기 1"),
        (0.78, 0.72, "비슷한 분위기 2"),
        (0.82, 0.68, "비슷한 분위기 3"),
    ),
    "무난함": (
        (0.50, 0.40, "비슷한 분위기 1"),
        (0.55, 0.45, "비슷한 분위기 2"),
        (0.52, 0.42, "비슷한 분위기 3"),
    ),
    "가라앉음": (
        (0.20, 0.30, "맞추기"),
        (0.45, 0.32, "조금 밝게"),
        (0.70, 0.35, "더 밝게"),
    ),
    "예민함": (
        (0.25, 0.85, "맞추기"),
        (0.30, 0.50, "에너지 낮추기"),
        (0.55, 0.30, "차분하고 조금 밝게"),
    ),
}

# 취향 유형의 쪽별 목표. 기본 쪽은 위 감정별 표 그대로, 다른 쪽 4개는 설계 문서 8절 값입니다.
SIDE_TARGETS: dict[str, tuple[tuple[float, float, str], ...]] = {
    **{default: TARGETS[emotion] for emotion, (default, _) in SIDES.items()},
    "머무름": ((0.20, 0.30, "맞추기"), (0.22, 0.25, "곁에 머물기"), (0.28, 0.22, "잔잔하게 마무리")),
    # DEAM에 밝기 < 0.45·에너지 ≥ 0.8인 곡이 1곡뿐이라 목표를 데이터 안(에너지 상위 약 4%)으로 낮춤 (11/27)
    "발산": ((0.30, 0.70, "맞추기"), (0.28, 0.74, "쏟아내기"), (0.30, 0.78, "끝까지 쏟아내기")),
    "증폭": ((0.80, 0.70, "맞추기"), (0.83, 0.80, "더 신나게"), (0.85, 0.88, "끌어올리기")),
    "전환": ((0.50, 0.40, "맞추기"), (0.65, 0.55, "조금 밝게"), (0.78, 0.65, "활기차게")),
}
# 밝기·에너지가 정해진 방향으로만 이어져야 하는 쪽 (_can_follow)
ORDERED_SIDES = {"위로", "진정", "발산"}
# 단계마다 목표에 가장 가까운 몇 곡 중에서 무작위로 고릅니다. 같은 감정이어도 매번 같은 3곡이 나오지 않게 합니다.
CHOICE_POOL_SIZE = 5


def load_song_scores(csv_path: Path) -> list[ScoredSong]:
    """원본 CSV를 수정하지 않고 정규화 점수만 읽습니다.

    헤더·결측치·범위·중복을 검사해 잘못된 곡이 추천에 섞이는 것을 방지합니다.
    """
    if not csv_path.is_file():
        raise ScoreDataError("음악 점수 CSV 파일을 찾을 수 없습니다.")

    songs: list[ScoredSong] = []
    seen_ids: set[str] = set()
    required = {"song_id", "dataset", "valence", "arousal"}

    try:
        with csv_path.open("r", encoding="utf-8-sig", newline="") as handle:
            reader = csv.DictReader(handle, skipinitialspace=True)
            reader.fieldnames = [(name or "").strip() for name in (reader.fieldnames or [])]
            if not required.issubset(reader.fieldnames or []):
                raise ScoreDataError("CSV에 song_id, dataset, valence, arousal 열이 필요합니다.")

            for line_num, row in enumerate(reader, start=2):
                try:
                    song_id = (row["song_id"] or "").strip()
                    dataset = (row["dataset"] or "").strip()
                    valence = float(row["valence"])
                    arousal = float(row["arousal"])
                except (TypeError, ValueError, KeyError) as exc:
                    raise ScoreDataError(f"CSV {line_num}행에 잘못된 점수가 있습니다.") from exc

                if not song_id or dataset not in {"DEAM", "PMEmo"}:
                    raise ScoreDataError(f"CSV {line_num}행에 곡 ID 또는 데이터셋 오류가 있습니다.")
                if song_id in seen_ids:
                    raise ScoreDataError(f"CSV {line_num}행에 중복된 곡 ID가 있습니다.")
                if not (
                    math.isfinite(valence)
                    and math.isfinite(arousal)
                    and 0.0 <= valence <= 1.0
                    and 0.0 <= arousal <= 1.0
                ):
                    raise ScoreDataError(f"CSV {line_num}행 점수가 0~1 범위를 벗어났습니다.")
                seen_ids.add(song_id)
                songs.append(ScoredSong(song_id, dataset, valence, arousal))
    except OSError as exc:
        raise ScoreDataError("음악 점수 CSV를 읽지 못했습니다.") from exc

    if not songs:
        raise ScoreDataError("점수 CSV에 추천 가능한 곡이 없습니다.")
    return songs


def load_recommendation_candidates() -> list[ScoredSong]:
    """설정에 따라 기존 점수표 또는 모델로 분류한 등록 음원을 읽습니다."""
    scope = os.environ.get("MOODWAVE_RECOMMEND_SCOPE", "CUSTOM").upper()
    if scope not in {"DEAM", "ALL", "CUSTOM"}:
        raise ScoreDataError("MOODWAVE_RECOMMEND_SCOPE는 DEAM, ALL 또는 CUSTOM이어야 합니다.")
    if scope == "CUSTOM":
        with closing(connect()) as con:
            rows = con.execute(
                """SELECT s.song_id, s.dataset, s.valence, s.arousal, p.predicted_emotion
                   FROM tb_song AS s JOIN tb_registered_song_profile AS p ON p.song_id = s.song_id
                   WHERE s.dataset = 'CUSTOM'""",
            )
            candidates = [ScoredSong(**dict(row)) for row in rows]
    else:
        file_name = os.environ.get("MOODWAVE_SCORES_CSV")
        if not file_name:
            raise ScoreDataError("MOODWAVE_SCORES_CSV 환경변수가 설정되지 않았습니다.")
        catalog = load_song_scores(Path(file_name))
        candidates = [song for song in catalog if scope == "ALL" or song.dataset == "DEAM"]
    if len(candidates) < 3:
        raise ScoreDataError("선택한 데이터셋에 추천 가능한 곡이 3개 미만입니다.")
    return candidates


def recommend_three(
    emotion: Emotion,
    recent_song_ids: Set[str] = frozenset(),
    *,
    side: TasteSide | None = None,
    candidates: list[ScoredSong] | None = None,
    rng: random.Random | None = None,
) -> list[Song]:
    """감정·쪽별 순서를 지키면서 이전 추천곡이 가장 적은 3곡을 고릅니다. side가 없으면 기본 쪽.

    rng가 있으면 단계마다 목표에 가장 가까운 CHOICE_POOL_SIZE곡 중 하나를 무작위로 고르고,
    없으면 가장 가까운 곡을 고릅니다. 무작위로 고를 때도 이전 추천곡·다른 감정의 곡은
    새 곡·같은 감정의 곡이 있으면 고르지 않습니다.
    """
    if side is None:
        side = SIDES[emotion][0]
    elif side not in SIDES[emotion]:
        raise ValueError(f"{emotion}의 쪽이 아닙니다: {side}")
    if candidates is None:
        candidates = load_recommendation_candidates()

    # 발산은 서로 다른 에너지 값이 3개 미만일 때만 동률을 허용합니다.
    allow_energy_ties = side == "발산" and len({song.arousal for song in candidates}) < 3

    def rank(song: ScoredSong, stage: int) -> tuple[bool, bool, float, str]:
        target_v, target_a, _ = SIDE_TARGETS[side][stage]
        return (
            song.song_id in recent_song_ids,
            stage == 0 and song.predicted_emotion not in (None, MUSIC_EMOTIONS[emotion]),
            (song.valence - target_v) ** 2 + (song.arousal - target_a) ** 2,
            song.song_id,
        )

    selected: list[ScoredSong] = []
    for stage in range(3):
        eligible = sorted(
            (
                song for song in candidates
                if song not in selected
                and (
                    not selected
                    or _can_follow(side, selected[-1], song, stage, allow_energy_ties=allow_energy_ties)
                )
            ),
            key=lambda song: rank(song, stage),
        )
        if not eligible:
            break
        # 가장 가까운 곡과 우선순위(이전 추천 여부·감정 일치)가 같은 곡만 후보로 둡니다.
        best_group = rank(eligible[0], stage)[:2]
        pool = [song for song in eligible[:CHOICE_POOL_SIZE] if rank(song, stage)[:2] == best_group]
        selected.append(rng.choice(pool) if rng is not None else pool[0])

    # 새 곡이 충분하면 0곡, 부족하면 부족분이 재추천 곡 수의 하한입니다.
    min_repeats = max(0, 3 - sum(song.song_id not in recent_song_ids for song in candidates))
    if side in ORDERED_SIDES and (
        len(selected) < 3 or sum(song.song_id in recent_song_ids for song in selected) > min_repeats
    ):
        def path_rank(path: tuple[ScoredSong, ...], start: int):
            return (
                sum(song.song_id in recent_song_ids for song in path),
                tuple(rank(song, stage) for stage, song in enumerate(path, start)),
            )

        # 밝기·에너지 또는 동률일 때 곡 ID가 한 방향으로만 변하므로 곡은 중복되지 않습니다.
        # 마지막부터 각 후보가 이어 갈 수 있는 최선의 조합을 찾아 모든 유효한 첫 곡을 비교합니다.
        tails: list[tuple[ScoredSong, ...]] = [(song,) for song in candidates]
        for stage in (1, 0):
            tails.sort(key=lambda tail: path_rank(tail, stage + 1))
            paths = []
            for song in candidates:
                tail = next(
                    (
                        tail for tail in tails
                        if _can_follow(side, song, tail[0], stage + 1, allow_energy_ties=allow_energy_ties)
                    ),
                    None,
                )
                if tail is not None:
                    paths.append((song, *tail))
            tails = paths
        selected = list(min(tails, key=lambda path: path_rank(path, 0), default=()))

    if len(selected) != 3:
        raise ScoreDataError("감정·쪽별 3곡 흐름을 만족하는 후보가 부족합니다.")

    return [
        Song(song_id=song.song_id, brightness=song.valence, energy=song.arousal, step=step)
        for song, (_, _, step) in zip(selected, SIDE_TARGETS[side], strict=True)
    ]


# 예민함은 모델 점수 대신 random_songs.json에 적은 분노·불안 곡 중에서 무작위로 3곡을 고릅니다.
# 음원 폴더 구조(PC마다 다름)가 아니라 곡 ID 목록으로 고르므로 어느 PC·서버에서나 같게 동작합니다.
# 이 곡들은 분류표에 없어(점수 없음) 밝기·에너지를 중간값으로 둡니다.
RANDOM_EMOTIONS = frozenset({"예민함"})
RANDOM_SONGS = Path(__file__).with_name("random_songs.json")
UNSCORED_VALUE = 0.5
# 무작위 추천은 밝기·에너지 흐름이 없으므로 취향 쪽(진정·발산)의 단계 이름 대신 이 이름을 씁니다.
# 추천 이유 템플릿(ai/agent/rules.py TEMPLATES)에 같은 이름이 있어야 합니다.
RANDOM_STEPS = ("예민한 분위기 1", "예민한 분위기 2", "예민한 분위기 3")


def load_random_song_ids(emotion: str, path: Path | None = None) -> list[str]:
    """무작위 추천 감정의 후보 곡 ID. 목록 파일이 없거나 잘못되면 ScoreDataError."""
    path = path or RANDOM_SONGS
    try:
        items = json.loads(path.read_text(encoding="utf-8"))[emotion]
        ids = [item["song_id"] for item in items]
    except (OSError, ValueError, KeyError, TypeError) as exc:
        raise ScoreDataError(f"{path.name}에서 {emotion} 곡 목록을 읽지 못했습니다.") from exc
    if not all(isinstance(song_id, str) and re.fullmatch(r"custom_[0-9]+", song_id) for song_id in ids):
        raise ScoreDataError(f"{path.name}의 {emotion} 곡 ID가 올바르지 않습니다.")
    return list(dict.fromkeys(ids))


def load_random_candidates(con, emotion: str) -> list[ScoredSong]:
    """무작위 추천 감정이면 목록 파일의 곡 중 음원이 등록된 곡을 후보로 읽습니다. 아니면 빈 목록입니다."""
    if emotion not in RANDOM_EMOTIONS:
        return []
    ids = load_random_song_ids(emotion)
    registered = {
        row["audio_id"]
        for row in con.execute(
            "SELECT audio_id FROM tb_audio WHERE audio_id IN (SELECT value FROM json_each(?))", (json.dumps(ids),),
        )
    }
    return [
        ScoredSong(song_id, "CUSTOM", UNSCORED_VALUE, UNSCORED_VALUE, MUSIC_EMOTIONS[emotion])
        for song_id in ids
        if song_id in registered
    ]


def recommend_random(
    emotion: Emotion,
    recent_song_ids: Set[str] = frozenset(),
    *,
    side: TasteSide | None = None,
    candidates: list[ScoredSong],
    rng: random.Random | None = None,
) -> list[Song]:
    """후보 중 3곡을 무작위로 고릅니다. 최근 추천곡은 새 곡이 모자랄 때만 고릅니다.

    side는 recommend_three와 같은 모양으로 부르기 위해 받기만 하고 쓰지 않습니다(취향 쪽과 상관없이 무작위).
    """
    rng = rng or random.Random()
    fresh = [song for song in candidates if song.song_id not in recent_song_ids]
    stale = [song for song in candidates if song.song_id in recent_song_ids]
    rng.shuffle(fresh)
    rng.shuffle(stale)
    selected = (fresh + stale)[:3]
    if len(selected) != 3:
        raise ScoreDataError("무작위로 추천할 곡이 3곡 미만입니다.")
    return [
        Song(song_id=song.song_id, brightness=song.valence, energy=song.arousal, step=step)
        for song, step in zip(selected, RANDOM_STEPS, strict=True)
    ]


def _can_follow(
    side: str, previous: ScoredSong, song: ScoredSong, stage: int, *, allow_energy_ties: bool = False
) -> bool:
    if side == "위로":
        return song.valence > previous.valence
    if side == "진정":
        return song.arousal < previous.arousal and (stage == 1 or song.valence > previous.valence)
    if side == "발산":
        if allow_energy_ties:
            return (song.arousal, song.song_id) > (previous.arousal, previous.song_id)
        return song.arousal > previous.arousal
    return True
