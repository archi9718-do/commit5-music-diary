"""SQLite 연결과 v5 스키마 준비.

표 구조는 같은 폴더의 schema.sql(테이블 명세서 v5)을 그대로 따릅니다.
이 파일에는 여러 API가 함께 쓰는 저장 규칙(하루 1건 덮어쓰기, 곡 등록)만 둡니다.
"""

import json
import os
import sqlite3
from contextlib import closing
from datetime import datetime, timedelta, timezone
from pathlib import Path

from .schemas import DraftBaseline

DEFAULT_DB_PATH = Path(__file__).resolve().parents[1] / "moodwave.db"
SCHEMA_PATH = Path(__file__).resolve().parent / "schema.sql"
AUDIO_SCHEMA_PATH = SCHEMA_PATH.with_name("audio_schema.sql")
MINIHOME_VERSIONS_PATH = SCHEMA_PATH.with_name("minihome_versions.sql")

# 기록 날짜는 한국 날짜로 정합니다. (SQLite CURRENT_TIMESTAMP는 UTC라서 쓰지 않음)
# zoneinfo 대신 고정 +9시간을 써서 Windows에 tzdata가 없어도 동작합니다.
KST = timezone(timedelta(hours=9))

DATASET_BY_PREFIX = {"deam": "DEAM", "pmemo": "PMEmo", "custom": "CUSTOM"}
LEGACY_SONG_DATASETS = "CHECK (dataset IN ('DEAM', 'PMEmo'))"


def database_path() -> Path:
    return Path(os.environ.get("MOODWAVE_DB_PATH", str(DEFAULT_DB_PATH)))


def connect() -> sqlite3.Connection:
    path = database_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(path, timeout=15)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")  # SQLite는 연결마다 켜야 외래키를 검사합니다.
    return con


def init_db() -> None:
    con = connect()
    try:
        with con:
            con.executescript(SCHEMA_PATH.read_text(encoding="utf-8"))
            # 여러 서버가 같은 기존 DB를 열어도 열 확인과 추가를 한 번에 실행합니다.
            con.execute("BEGIN IMMEDIATE")
            add_taste_side_column(con)
            add_login_columns(con)
            init_audio_catalog(con)
            add_minihome_versions(con)
        add_custom_song_source(con)
    finally:
        con.close()


def add_custom_song_source(con: sqlite3.Connection) -> None:
    query = "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'tb_song'"
    if LEGACY_SONG_DATASETS not in con.execute(query).fetchone()[0]:
        return

    # SQLite의 CHECK 제약을 바꾸면서 기존 기록과 LP의 song_id 외래키를 유지합니다.
    con.execute("PRAGMA foreign_keys = OFF")
    try:
        with con:
            con.execute("BEGIN IMMEDIATE")
            old_sql = con.execute(query).fetchone()[0]
            if LEGACY_SONG_DATASETS not in old_sql:
                return
            new_sql = old_sql.replace("CREATE TABLE tb_song", "CREATE TABLE tb_song_new", 1).replace(
                LEGACY_SONG_DATASETS, "CHECK (dataset IN ('DEAM', 'PMEmo', 'CUSTOM'))", 1,
            )
            con.execute(new_sql)
            con.execute("INSERT INTO tb_song_new SELECT * FROM tb_song")
            con.execute("DROP TABLE tb_song")
            con.execute("ALTER TABLE tb_song_new RENAME TO tb_song")
            con.execute("CREATE INDEX idx_song_va ON tb_song (valence, arousal)")
            if con.execute("PRAGMA foreign_key_check").fetchone() is not None:
                raise sqlite3.IntegrityError("곡 테이블 갱신 후 외래키를 검증하지 못했습니다.")
    finally:
        con.execute("PRAGMA foreign_keys = ON")


def add_minihome_versions(con: sqlite3.Connection) -> None:
    """기존 월별 방을 보존하면서 정수·배치 제약과 변경 불가능한 표시 버전을 추가합니다."""
    room_item_columns = {row[1] for row in con.execute("PRAGMA table_info(tb_minihome_room_item)")}
    if "flipped" not in room_item_columns:
        con.execute(
            "ALTER TABLE tb_minihome_room_item ADD COLUMN flipped INTEGER NOT NULL DEFAULT 0 "
            "CHECK (flipped IN (0, 1))"
        )
    if "direction" not in room_item_columns:
        con.execute(
            "ALTER TABLE tb_minihome_room_item ADD COLUMN direction INTEGER NOT NULL DEFAULT 0 "
            "CHECK (typeof(direction) = 'integer' AND direction BETWEEN 0 AND 3)"
        )
    if "layer" not in room_item_columns:
        con.execute(
            "ALTER TABLE tb_minihome_room_item ADD COLUMN layer INTEGER NOT NULL DEFAULT 0 "
            "CHECK (typeof(layer) = 'integer' AND layer BETWEEN -1000 AND 1000)"
        )
    for table, column in (
        ("tb_minihome_room", "scene_version"),
        ("tb_minihome_placement", "item_version"),
    ):
        columns = {row[1] for row in con.execute(f"PRAGMA table_info({table})")}
        if column not in columns:
            con.execute(
                f"ALTER TABLE {table} ADD COLUMN {column} INTEGER NOT NULL DEFAULT 1 "
                f"CHECK (typeof({column}) = 'integer' AND {column} >= 1)"
            )

    # 잘못된 기존 값을 반올림하거나 중복 배치를 삭제하지 않고 전체 변경을 취소합니다.
    for table, column in (
        ("tb_minihome_room", "layout_version"),
        ("tb_minihome_month_item", "reward_order"),
    ):
        invalid = con.execute(
            f"SELECT 1 FROM {table} WHERE typeof({column}) != 'integer' OR {column} < 1 LIMIT 1"
        ).fetchone()
        if invalid:
            raise sqlite3.IntegrityError(f"미니홈피 마이그레이션: {table}.{column}의 정수 값을 확인하세요.")

    # executescript는 진행 중인 트랜잭션을 커밋하므로 완성된 SQL 문장별로 실행합니다.
    # complete_statement로 트리거 내부의 세미콜론도 같은 문장에 유지합니다.
    statement = ""
    for line in MINIHOME_VERSIONS_PATH.read_text(encoding="utf-8").splitlines(keepends=True):
        statement += line
        if sqlite3.complete_statement(statement):
            con.execute(statement)
            statement = ""
    if statement.strip():
        raise ValueError("미니홈피 버전 스키마에 끝나지 않은 SQL 문장이 있습니다.")

    # 최초 전환 시점의 표시 정보를 1번 버전으로 보존합니다. 이후 재시작은 덮어쓰지 않습니다.
    con.execute(
        """INSERT INTO tb_minihome_item_version (item_id, version, name, image_path)
           SELECT i.item_id, 1, i.name, i.image_path FROM tb_minihome_item i
           WHERE NOT EXISTS (
               SELECT 1 FROM tb_minihome_item_version v WHERE v.item_id = i.item_id AND v.version = 1
           )"""
    )


def add_taste_side_column(con: sqlite3.Connection) -> None:
    """취향 유형 전에 만든 DB에 taste_side 열을 더합니다 (CREATE TABLE IF NOT EXISTS는 열을 안 늘림)."""
    if "taste_side" not in {row[1] for row in con.execute("PRAGMA table_info(tb_record)")}:
        con.execute(
            "ALTER TABLE tb_record ADD COLUMN taste_side TEXT "
            "CHECK (taste_side IN ('위로','머무름','진정','발산','유지','증폭','잔잔','전환'))"
        )


def init_audio_catalog(con: sqlite3.Connection) -> None:
    con.execute(AUDIO_SCHEMA_PATH.read_text(encoding="utf-8"))
    if "audio_sha256" not in {row[1] for row in con.execute("PRAGMA table_info(tb_audio)")}:
        con.execute("ALTER TABLE tb_audio ADD COLUMN audio_sha256 TEXT CHECK (length(audio_sha256) = 64)")
    if con.execute("SELECT 1 FROM sqlite_master WHERE name = 'tb_registered_song_profile'").fetchone():
        # 기존 분류곡은 분류할 때 검증한 원본 파일의 해시를 사용합니다.
        con.execute(
            """UPDATE tb_audio SET audio_sha256 = p.audio_sha256
               FROM tb_registered_song_profile AS p
               WHERE tb_audio.audio_id = p.audio_id AND tb_audio.audio_sha256 IS NULL""",
        )


def add_login_columns(con: sqlite3.Connection) -> None:
    user_columns = {row[1] for row in con.execute("PRAGMA table_info(tb_user)")}
    if "taste_answers" not in user_columns:
        con.execute(
            "ALTER TABLE tb_user ADD COLUMN taste_answers TEXT "
            "CHECK (taste_answers IS NULL OR json_valid(taste_answers))"
        )
    if "taste_taken_at" not in user_columns:
        con.execute("ALTER TABLE tb_user ADD COLUMN taste_taken_at TEXT")
    if "taste_offered_at" not in user_columns:
        con.execute("ALTER TABLE tb_user ADD COLUMN taste_offered_at TEXT")
    if "pet" not in user_columns:
        # 내역 달력 캐릭터. 기존 회원은 강아지로 시작합니다.
        con.execute(
            "ALTER TABLE tb_user ADD COLUMN pet TEXT NOT NULL DEFAULT 'dog' "
            "CHECK (pet IN ('dog', 'cat', 'hamster'))"
        )
    record_columns = {row[1] for row in con.execute("PRAGMA table_info(tb_record)")}
    if "saved_at" not in record_columns:
        con.execute("ALTER TABLE tb_record ADD COLUMN saved_at TEXT")
    if "draft_version" not in record_columns:
        con.execute("ALTER TABLE tb_record ADD COLUMN draft_version INTEGER NOT NULL DEFAULT 1 CHECK (draft_version >= 1)")


def record_owner(con: sqlite3.Connection, record_id: int) -> int | None:
    row = con.execute("SELECT user_id FROM tb_record WHERE record_id = ?", (record_id,)).fetchone()
    return None if row is None else row["user_id"]


def today_kst() -> str:
    return datetime.now(KST).date().isoformat()


def today_draft(con: sqlite3.Connection, user_id: int) -> DraftBaseline:
    record_date = today_kst()
    row = con.execute(
        "SELECT record_id, draft_version FROM tb_record WHERE user_id = ? AND record_date = ?",
        (user_id, record_date),
    ).fetchone()
    return DraftBaseline(
        record_date=record_date,
        record_id=row["record_id"] if row else None,
        draft_version=row["draft_version"] if row else None,
    )


def read_today_draft(user_id: int) -> DraftBaseline:
    with closing(connect()) as con:
        return today_draft(con, user_id)


def utc_timestamp(value: datetime) -> str:
    return value.isoformat(timespec="seconds").replace("+00:00", "Z")


def save_today_record(
    con: sqlite3.Connection,
    user_id: int,
    text: str,
    emotion_pred: str | None = None,
    confidence_level: str | None = None,
    emotion_probs: dict[str, float] | None = None,
    *,
    record_date: str | None = None,
) -> tuple[int, int]:
    """오늘 초안을 저장하고 기록 ID와 초안 버전을 반환합니다.

    덮어쓸 때 감정·취향 쪽·흐름 종료·추천곡은 새로 시작하고,
    감상 후 응답(mood_after)과 질문 표시 일시(mood_asked_at)는 남겨서 질문이 하루 1번만 나오게 합니다.
    """
    probs_json = json.dumps(emotion_probs, ensure_ascii=False) if emotion_probs is not None else None
    record_date = record_date if record_date is not None else today_kst()
    record = con.execute(
        """INSERT INTO tb_record
               (user_id, record_date, record_text, emotion_pred, confidence_level, emotion_probs)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT (user_id, record_date) DO UPDATE SET
               record_text      = excluded.record_text,
               emotion_pred     = excluded.emotion_pred,
               confidence_level = excluded.confidence_level,
               emotion_probs    = excluded.emotion_probs,
               emotion_final    = NULL,
               taste_side       = NULL,
               flow_ended_at    = NULL,
               draft_version    = tb_record.draft_version + 1
           RETURNING record_id, draft_version""",
        (user_id, record_date, text, emotion_pred, confidence_level, probs_json),
    ).fetchone()
    record_id = record["record_id"]
    con.execute("DELETE FROM tb_record_song WHERE record_id = ?", (record_id,))
    return record_id, record["draft_version"]


def ensure_song(con: sqlite3.Connection, song_id: str, valence: float, arousal: float) -> None:
    """추천된 곡이 tb_song에 없으면 등록합니다. (tb_record_song.song_id 외래키를 맞추기 위함)

    곡 제목·아티스트는 데이터셋 메타데이터를 넣는 단계에서 채웁니다. 여기서는 비워 둡니다.
    """
    prefix, _, original_id = song_id.partition("_")
    dataset = DATASET_BY_PREFIX.get(prefix.lower())
    if dataset is None or not original_id:
        raise ValueError(f"곡 ID 형식이 '출처_번호'가 아닙니다: {song_id}")
    con.execute(
        """INSERT INTO tb_song (song_id, dataset, original_id, valence, arousal)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT (song_id) DO NOTHING""",
        (song_id, dataset, original_id, valence, arousal),
    )


def read_lp_songs(con: sqlite3.Connection, record_id: int) -> list[dict]:
    rows = con.execute(
        """SELECT rs.recommend_order, rs.song_id, s.title, s.artist,
                  rs.valence_at_rec AS brightness, rs.arousal_at_rec AS energy, rs.step,
                  rs.is_liked, rs.is_skipped, rs.is_completed, rs.is_engraved
           FROM tb_record_song rs JOIN tb_song s ON s.song_id = rs.song_id
           WHERE rs.record_id = ? ORDER BY rs.recommend_order""",
        (record_id,),
    )
    flags = ("is_liked", "is_skipped", "is_completed", "is_engraved")
    return [{**dict(row), **{flag: bool(row[flag]) for flag in flags}} for row in rows]


def save_record_snapshot(con: sqlite3.Connection, record_id: int) -> None:
    """새김과 같은 트랜잭션에서 계정 내역에 표시하는 내용을 갱신합니다."""
    record = con.execute(
        "SELECT record_text, emotion_final, taste_side, mood_after FROM tb_record WHERE record_id = ?",
        (record_id,),
    ).fetchone()
    content = {**dict(record), "songs": read_lp_songs(con, record_id)}
    con.execute(
        """INSERT INTO tb_saved_record (record_id, content) VALUES (?, ?)
           ON CONFLICT (record_id) DO UPDATE SET content = excluded.content""",
        (record_id, json.dumps(content, ensure_ascii=False)),
    )
    con.execute("UPDATE tb_record SET saved_at = ? WHERE record_id = ?",
                (utc_timestamp(datetime.now(timezone.utc)), record_id))
