"""등록 음원의 모델 예측 CSV를 곡 카탈로그에 가져옵니다."""

import argparse
import csv
import re
from contextlib import closing
from pathlib import Path

from .audio_files import audio_sha256, resolve_audio_path
from .db import connect, init_db

FIELDS = {"song_id", "source_folder", "emotion", "valence", "arousal", "model", "audio_sha256"}
EMOTIONS = {"happy", "sad", "tense", "calm"}
EXCLUDED_FOLDERS = {"분노", "불안", "분노,불안"}


def import_song_scores(manifest: Path, audio_dir: Path) -> int:
    with manifest.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        if not FIELDS.issubset(reader.fieldnames or ()):
            raise ValueError("분류 CSV에 필요한 열이 없습니다.")
        rows = []
        ids = set()
        for raw in reader:
            song_id, folder, emotion, model, digest = (
                (raw[field] or "").strip()
                for field in ("song_id", "source_folder", "emotion", "model", "audio_sha256")
            )
            valence = float(raw["valence"] or "")
            arousal = float(raw["arousal"] or "")
            if re.sub(r"\s+", "", folder) in EXCLUDED_FOLDERS:
                raise ValueError(f"분류 제외 폴더의 곡입니다: {song_id}")
            if (
                not re.fullmatch(r"custom_[0-9]+", song_id) or song_id in ids
                or not folder or emotion not in EMOTIONS or not model or not re.fullmatch(r"[0-9a-f]{64}", digest)
                or not 0 <= valence <= 1 or not 0 <= arousal <= 1
            ):
                raise ValueError(f"분류 CSV {reader.line_num}행에 올바르지 않은 값이 있습니다.")
            ids.add(song_id)
            rows.append((song_id, folder, emotion, valence, arousal, model, digest))
    if not rows:
        raise ValueError("가져올 분류 결과가 없습니다.")

    init_db()
    root = audio_dir.resolve(strict=True)
    with closing(connect()) as con, con:
        con.execute("BEGIN IMMEDIATE")
        for song_id, folder, emotion, valence, arousal, model, digest in rows:
            audio = con.execute(
                "SELECT title, artist, relative_path, audio_sha256 FROM tb_audio WHERE audio_id = ?", (song_id,),
            ).fetchone()
            if audio is None:
                raise ValueError(f"음원 목록에 등록되지 않은 ID입니다: {song_id}")
            path = resolve_audio_path(root, audio["relative_path"])
            if path is None:
                raise ValueError(f"등록된 MP3를 찾을 수 없습니다: {song_id}")
            if audio_sha256(path) != digest:
                raise ValueError(f"분류에 사용한 MP3와 현재 파일이 다릅니다: {song_id}")
            if audio["audio_sha256"] not in (None, digest):
                raise ValueError(f"기존 곡 ID에는 같은 MP3만 등록할 수 있습니다: {song_id}. 다른 곡은 새 ID를 사용하세요.")
            con.execute(
                "UPDATE tb_audio SET audio_sha256 = ? WHERE audio_id = ? AND audio_sha256 IS NULL",
                (digest, song_id),
            )
            con.execute(
                """INSERT INTO tb_song (song_id, dataset, original_id, title, artist, valence, arousal)
                   VALUES (?, 'CUSTOM', ?, ?, ?, ?, ?)
                   ON CONFLICT (song_id) DO UPDATE SET title = excluded.title, artist = excluded.artist,
                       valence = excluded.valence, arousal = excluded.arousal,
                       label_type = NULL""",  # LP 기본곡으로 먼저 들어온 곡(점수 없음 표시)도 실제 점수로 바꿈
                (song_id, song_id.removeprefix("custom_"), audio["title"], audio["artist"], valence, arousal),
            )
            con.execute(
                """INSERT INTO tb_registered_song_profile
                       (song_id, audio_id, source_folder, predicted_emotion, model, audio_sha256)
                   VALUES (?, ?, ?, ?, ?, ?)
                   ON CONFLICT (song_id) DO UPDATE SET audio_id = excluded.audio_id,
                       source_folder = excluded.source_folder, predicted_emotion = excluded.predicted_emotion,
                       model = excluded.model, audio_sha256 = excluded.audio_sha256,
                       classified_at = CURRENT_TIMESTAMP""",
                (song_id, song_id, folder, emotion, model, digest),
            )
    return len(rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("--audio-dir", type=Path, required=True)
    args = parser.parse_args()
    try:
        count = import_song_scores(args.manifest, args.audio_dir)
    except (OSError, ValueError) as exc:
        parser.exit(1, f"분류 결과 가져오기 실패: {exc}\n")
    print(f"등록 음원 {count}곡의 분류 결과를 저장했습니다.")


if __name__ == "__main__":
    main()
