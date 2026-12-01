"""감정별 기본곡과 회원이 새긴 곡으로 현재 LP를 구성합니다."""

import sqlite3

LP_SIZE = 10


def _base_slots(con: sqlite3.Connection, emotion: str) -> dict[int, str]:
    rows = con.execute(
        "SELECT slot, song_id FROM tb_lp_base_song WHERE emotion = ? ORDER BY slot",
        (emotion,),
    )
    return {row["slot"]: row["song_id"] for row in rows}


def _engraved_slots(con: sqlite3.Connection, user_id: int, emotion: str) -> dict[int, str]:
    rows = con.execute(
        """SELECT slot, song_id
           FROM tb_user_lp_engraving
           WHERE engraving_id IN (
               SELECT MAX(engraving_id) FROM tb_user_lp_engraving
               WHERE user_id = ? AND emotion = ? AND slot IS NOT NULL
               GROUP BY slot
           )
           ORDER BY engraving_id""",
        (user_id, emotion),
    )
    # 마지막 새김 시점이 오래된 자리부터 순회합니다.
    return {row["slot"]: row["song_id"] for row in rows}


def _visible_slots(base: dict[int, str], engraved: dict[int, str]) -> dict[int, str]:
    visible = engraved.copy()
    engraved_songs = set(engraved.values())
    displaced = []
    for slot, song_id in base.items():
        if song_id in engraved_songs:
            continue
        if slot in engraved:
            displaced.append(song_id)
        else:
            visible[slot] = song_id
    # 기본곡이 뒤늦게 등록되거나 바뀌어 중복이 생긴 자리를 남는 기본곡으로 채웁니다.
    vacant = (slot for slot in range(1, LP_SIZE + 1) if slot not in visible)
    visible.update(zip(vacant, displaced, strict=False))
    return visible


def read_emotion_lp(con: sqlite3.Connection, user_id: int, emotion: str) -> dict:
    base = _base_slots(con, emotion)
    engraved = _engraved_slots(con, user_id, emotion)
    visible = _visible_slots(base, engraved)
    songs = []
    if visible:
        placeholders = ", ".join("?" for _ in visible)
        metadata = {
            row["song_id"]: dict(row)
            for row in con.execute(
                "SELECT song_id, title, artist FROM tb_song WHERE song_id IN (" + placeholders + ")",
                tuple(visible.values()),
            )
        }
        songs = [
            {"slot": slot, **metadata[song_id], "source": "engraved" if slot in engraved else "base"}
            for slot, song_id in sorted(visible.items())
        ]
    return {"emotion": emotion, "base_ready": len(base) == LP_SIZE, "songs": songs}


def apply_engraved_songs(con: sqlite3.Connection, record_id: int, song_ids: list[str]) -> None:
    """기록 저장 트랜잭션에서 선택된 곡을 추천 순서대로 현재 LP에 편입합니다."""
    if not song_ids:
        return
    record = con.execute(
        "SELECT user_id, emotion_final FROM tb_record WHERE record_id = ?", (record_id,),
    ).fetchone()
    user_id, emotion = record["user_id"], record["emotion_final"]
    if emotion is None:
        return

    processed = {
        row["song_id"]
        for row in con.execute(
            "SELECT song_id FROM tb_user_lp_engraving WHERE record_id = ? AND emotion = ?",
            (record_id, emotion),
        )
    }
    pending = list(dict.fromkeys(song_id for song_id in song_ids if song_id not in processed))
    if not pending:
        return

    base = _base_slots(con, emotion)
    engraved = _engraved_slots(con, user_id, emotion)
    engraved_song_ids = set(engraved.values())
    selected_base_slots = {
        song_id: slot for slot, song_id in _visible_slots(base, engraved).items()
        if slot not in engraved and song_id in pending
    }
    # 같은 요청의 새 곡이 선택된 기본곡을 먼저 밀어내지 않도록 자리를 확보합니다.
    reserved_slots = set(selected_base_slots.values())
    free_slots = [slot for slot in range(1, LP_SIZE + 1) if slot not in engraved and slot not in reserved_slots]
    selected_song_ids = set(song_ids)
    oldest_slots = [slot for slot, song_id in engraved.items() if song_id not in selected_song_ids]
    replacement_slots = iter(free_slots + oldest_slots)

    for song_id in pending:
        slot = selected_base_slots.get(song_id)
        if slot is None and song_id not in engraved_song_ids:
            slot = next(replacement_slots)
        con.execute(
            """INSERT INTO tb_user_lp_engraving (user_id, record_id, emotion, slot, song_id)
               VALUES (?, ?, ?, ?, ?)""",
            (user_id, record_id, emotion, slot, song_id),
        )
