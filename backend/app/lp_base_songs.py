"""감정별 LP의 기본곡(대표곡)을 lp_base_songs.json에서 DB에 등록합니다.

서버가 켜질 때마다 목록 파일 그대로 다시 등록하므로, 목록을 바꾸려면 JSON만 고치고 서버를 다시 켭니다.
회원이 새긴 곡(tb_user_lp_engraving)은 건드리지 않습니다.
"""

import json
import logging
import sqlite3
from contextlib import closing
from pathlib import Path

from . import db
from .emotion_lp import LP_SIZE

EMOTIONS = ("좋음", "무난함", "가라앉음", "예민함")
CATALOG = Path(__file__).with_name("lp_base_songs.json")
# 모델 점수가 없는 곡(예: 분노·불안 폴더 곡)은 곡 정보만 쓰려고 중간값으로 넣고 이 표시를 남깁니다.
# 이 0.5는 점수가 아니라 임시값입니다. 점수 추천 후보는 분류 결과(tb_registered_song_profile)가 있는 곡만이라
# 점수 추천에는 쓰이지 않지만, 예민함 무작위 추천(recommender.py RANDOM_EMOTIONS)에서는 추천 기록에 0.5가 그대로 저장됩니다.
UNSCORED = "lp_base_unscored"

logger = logging.getLogger(__name__)


def load_base_songs(path: Path = CATALOG) -> dict[str, list[dict]]:
    data = json.loads(path.read_text(encoding="utf-8"))
    songs = {}
    for emotion in EMOTIONS:
        items = data.get(emotion)
        if not isinstance(items, list) or len(items) != LP_SIZE:
            raise ValueError(f"{emotion} 기본곡은 {LP_SIZE}곡이어야 합니다.")
        ids = [item.get("song_id") for item in items]
        if not all(isinstance(song_id, str) and song_id for song_id in ids) or len(set(ids)) != LP_SIZE:
            raise ValueError(f"{emotion} 기본곡의 song_id가 비었거나 겹칩니다.")
        if not all(isinstance(item.get("title"), str) and item["title"] for item in items):
            raise ValueError(f"{emotion} 기본곡에 제목이 없는 곡이 있습니다.")
        songs[emotion] = items
    return songs


def apply_base_songs(con: sqlite3.Connection, songs: dict[str, list[dict]]) -> None:
    for emotion, items in songs.items():
        for item in items:
            # 곡 정보가 이미 있으면(분류표를 가져온 곡) 그대로 두고, 없을 때만 목록의 제목·가수로 만듭니다.
            con.execute(
                """INSERT INTO tb_song (song_id, dataset, original_id, title, artist, valence, arousal, label_type)
                   VALUES (?, 'CUSTOM', ?, ?, ?, 0.5, 0.5, ?)
                   ON CONFLICT (song_id) DO NOTHING""",
                (item["song_id"], item["song_id"].removeprefix("custom_"), item["title"], item.get("artist"), UNSCORED),
            )
        con.execute("DELETE FROM tb_lp_base_song WHERE emotion = ?", (emotion,))
        con.executemany(
            "INSERT INTO tb_lp_base_song (emotion, slot, song_id) VALUES (?, ?, ?)",
            [(emotion, slot, item["song_id"]) for slot, item in enumerate(items, start=1)],
        )


def register_base_songs(path: Path = CATALOG) -> bool:
    """기본곡을 등록합니다. 실패해도 서버는 켜지고, 감정별 LP에는 회원이 새긴 곡만 보입니다."""
    try:
        songs = load_base_songs(path)
        with closing(db.connect()) as con, con:
            con.execute("BEGIN IMMEDIATE")
            apply_base_songs(con, songs)
    except (OSError, ValueError, AttributeError, sqlite3.Error) as error:
        logger.warning("감정별 LP 기본곡을 등록하지 못했습니다. 서버는 그대로 켜집니다. 원인: %s", error)
        return False
    return True
