"""월별 미니홈피의 보유·배치·하루 보상 제약과 기존 DB 호환성을 검증합니다."""

import sqlite3
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing

import pytest

from app import db


@pytest.fixture
def room_db(monkeypatch, tmp_path):
    monkeypatch.setenv("MOODWAVE_DB_PATH", str(tmp_path / "minihome.db"))
    db.init_db()
    with closing(db.connect()) as con:
        with con:
            con.executemany(
                "INSERT INTO tb_user (user_id, email, password_hash) VALUES (?, ?, 'test-hash')",
                [(1, 'room-owner'), (2, 'other-owner')],
            )
            con.executemany(
                "INSERT INTO tb_item (item_id, item_type) VALUES (?, ?)",
                [(1, 'FURNITURE'), (2, 'DECORATION'), (3, 'DECORATION')],
            )
            con.executemany(
                "INSERT INTO tb_minihome_item (item_id, name, image_path) VALUES (?, ?, ?)",
                [(1, '책상', '/items/desk-v1.png'), (2, '그림', '/items/picture-v1.png'),
                 (3, '시계', '/items/clock-v1.png')],
            )
            con.executemany(
                "INSERT INTO tb_minihome_item_slot (item_id, slot_key) VALUES (?, ?)",
                [(1, 'desk'), (2, 'wall'), (3, 'wall')],
            )
            con.executemany(
                "INSERT INTO tb_minihome_month_item (month, item_id, reward_order) VALUES (?, ?, ?)",
                [('2026-11', 1, 1), ('2026-12', 1, 1), ('2026-12', 2, 2), ('2026-12', 3, 3)],
            )
            con.executemany(
                "INSERT INTO tb_minihome_room (user_id, month) VALUES (?, ?)",
                [(1, '2026-11'), (1, '2026-12'), (2, '2026-12')],
            )
            con.executemany(
                "INSERT INTO tb_minihome_inventory (user_id, month, item_id) VALUES (?, ?, ?)",
                [(1, '2026-11', 1), (1, '2026-12', 1), (1, '2026-12', 2), (2, '2026-12', 3)],
            )
        yield con


def test_existing_db_upgrade_is_repeatable_and_keeps_existing_items(monkeypatch, tmp_path):
    monkeypatch.setenv("MOODWAVE_DB_PATH", str(tmp_path / "legacy.db"))
    previous_schema = db.SCHEMA_PATH.read_text(encoding="utf-8").split(
        "CREATE TABLE IF NOT EXISTS tb_minihome_item"
    )[0]
    with closing(db.connect()) as con, con:
        con.executescript(previous_schema)
        con.execute("INSERT INTO tb_user (user_id, email, password_hash) VALUES (1, 'legacy', 'hash')")
        con.execute("INSERT INTO tb_item (item_id, item_type) VALUES (8, 'SKIN')")
        con.execute(
            "INSERT INTO tb_user_item (user_id, item_id, acquired_by) VALUES (1, 8, 'ATTENDANCE')"
        )
        con.execute(
            "INSERT INTO tb_record (user_id, record_date, record_text) VALUES (1, '2026-11-30', '이전 기록')"
        )

    with ThreadPoolExecutor(max_workers=2) as pool:
        startups = [pool.submit(db.init_db) for _ in range(2)]
        for startup in startups:
            startup.result()
    db.init_db()

    with closing(db.connect()) as con:
        assert tuple(con.execute("SELECT user_id, item_id, acquired_by FROM tb_user_item").fetchone()) == (
            1, 8, 'ATTENDANCE',
        )
        assert con.execute("SELECT record_text FROM tb_record").fetchone()[0] == '이전 기록'
        tables = {row[0] for row in con.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
        assert {
            'tb_minihome_item', 'tb_minihome_item_slot', 'tb_minihome_month_item',
            'tb_minihome_room', 'tb_minihome_inventory', 'tb_minihome_reward', 'tb_minihome_placement',
        } <= tables
        assert con.execute("PRAGMA foreign_key_check").fetchall() == []


@pytest.mark.parametrize('month', ['2026-00', '2026-13', '2026-1', '2026-12-01', 'abcd-12', ''])
def test_invalid_catalog_month_is_rejected(room_db, month):
    with pytest.raises(sqlite3.IntegrityError), room_db:
        room_db.execute(
            "INSERT INTO tb_minihome_month_item (month, item_id, reward_order) VALUES (?, 1, 1)",
            (month,),
        )


@pytest.mark.parametrize('reward_date, month', [
    ('2026-11-31', '2026-11'), ('2026-02-29', '2026-02'),
    ('2026-12-01 00:00:00', '2026-12'), ('2026-12-01', '2026-11'),
])
def test_invalid_reward_date_or_month_is_rejected(room_db, reward_date, month):
    with pytest.raises(sqlite3.IntegrityError), room_db:
        room_db.execute(
            "INSERT INTO tb_minihome_reward (user_id, reward_date, month, item_id) VALUES (1, ?, ?, 1)",
            (reward_date, month),
        )


def test_daily_reward_stays_after_record_deletion_and_cannot_be_granted_twice(room_db):
    with room_db:
        room_db.execute(
            "INSERT INTO tb_record (user_id, record_date, record_text) VALUES (1, '2026-12-01', '기록')"
        )
        room_db.execute(
            "INSERT INTO tb_minihome_reward (user_id, reward_date, month, item_id) "
            "VALUES (1, '2026-12-01', '2026-12', 1)"
        )
        room_db.execute("DELETE FROM tb_record WHERE user_id = 1")
    with pytest.raises(sqlite3.IntegrityError), room_db:
        room_db.execute(
            "INSERT INTO tb_minihome_reward (user_id, reward_date, month, item_id) "
            "VALUES (1, '2026-12-01', '2026-12', 2)"
        )
    with pytest.raises(sqlite3.IntegrityError), room_db:
        room_db.execute(
            "INSERT INTO tb_minihome_reward (user_id, reward_date, month, item_id) "
            "VALUES (1, '2026-12-02', '2026-12', 1)"
        )
    assert room_db.execute("SELECT count(*) FROM tb_minihome_reward").fetchone()[0] == 1


@pytest.mark.parametrize('user_id, month, slot_key, item_id', [
    (1, '2026-12', 'wall', 3),  # 다른 회원의 아이템
    (1, '2026-11', 'wall', 2),  # 다른 달의 아이템
    (1, '2026-12', 'wall', 1),  # 허용되지 않은 슬롯
    (1, '2026-10', 'desk', 1),  # 없는 방과 보유 내역
])
def test_placement_requires_same_owner_month_and_allowed_slot(room_db, user_id, month, slot_key, item_id):
    with pytest.raises(sqlite3.IntegrityError), room_db:
        room_db.execute(
            "INSERT INTO tb_minihome_placement (user_id, month, slot_key, item_id) VALUES (?, ?, ?, ?)",
            (user_id, month, slot_key, item_id),
        )


def test_new_month_keeps_previous_room_and_does_not_copy_inventory(room_db):
    with room_db:
        room_db.execute(
            "INSERT INTO tb_minihome_placement (user_id, month, slot_key, item_id) "
            "VALUES (1, '2026-12', 'desk', 1)"
        )
        room_db.execute("INSERT INTO tb_minihome_room (user_id, month) VALUES (1, '2027-01')")
    assert tuple(room_db.execute(
        "SELECT slot_key, item_id FROM tb_minihome_placement WHERE user_id = 1 AND month = '2026-12'"
    ).fetchone()) == ('desk', 1)
    assert room_db.execute(
        "SELECT count(*) FROM tb_minihome_inventory WHERE user_id = 1 AND month = '2027-01'"
    ).fetchone()[0] == 0
    db.init_db()
    assert room_db.execute("SELECT count(*) FROM tb_minihome_placement").fetchone()[0] == 1
    with pytest.raises(sqlite3.IntegrityError), room_db:
        room_db.execute("DELETE FROM tb_minihome_item WHERE item_id = 1")
    assert room_db.execute("PRAGMA foreign_key_check").fetchall() == []


def test_account_deletion_cascades_monthly_data(room_db):
    with room_db:
        room_db.execute(
            "INSERT INTO tb_minihome_placement (user_id, month, slot_key, item_id) "
            "VALUES (1, '2026-12', 'desk', 1)"
        )
        room_db.execute(
            "INSERT INTO tb_minihome_reward (user_id, reward_date, month, item_id) "
            "VALUES (1, '2026-12-01', '2026-12', 1)"
        )
        room_db.execute("DELETE FROM tb_user WHERE user_id = 1")
    for table in ('tb_minihome_room', 'tb_minihome_inventory', 'tb_minihome_reward', 'tb_minihome_placement'):
        assert room_db.execute(f"SELECT count(*) FROM {table} WHERE user_id = 1").fetchone()[0] == 0
    assert room_db.execute("PRAGMA foreign_key_check").fetchall() == []


def test_previous_room_keeps_item_and_scene_versions(room_db):
    with room_db:
        room_db.execute(
            "INSERT INTO tb_minihome_scene_version (version, background_image_path, slots_json) "
            "VALUES (2, '/rooms/base-v1.png', '{\"desk\": {\"x\": 10, \"y\": 20}}')"
        )
        room_db.execute("UPDATE tb_minihome_room SET scene_version = 2 WHERE month = '2026-11'")
        room_db.execute(
            "INSERT INTO tb_minihome_placement (user_id, month, slot_key, item_id) "
            "VALUES (1, '2026-11', 'desk', 1)"
        )
        room_db.execute("UPDATE tb_minihome_item SET image_path = '/items/desk-v2.png' WHERE item_id = 1")
        room_db.execute(
            "INSERT INTO tb_minihome_item_version VALUES (1, 2, '새 책상', '/items/desk-v2.png')"
        )
        room_db.execute(
            "INSERT INTO tb_minihome_scene_version (version, background_image_path, slots_json) "
            "VALUES (3, '/rooms/base-v2.png', '{\"desk\": {\"x\": 50, \"y\": 70}}')"
        )
        room_db.execute("UPDATE tb_minihome_room SET scene_version = 3 WHERE month = '2026-12'")
        room_db.execute(
            "INSERT INTO tb_minihome_placement (user_id, month, slot_key, item_id, item_version) "
            "VALUES (1, '2026-12', 'desk', 1, 2)"
        )
    db.init_db()  # 재시작 때도 최초 버전이 현재 표시 정보로 바뀌지 않아야 합니다.
    rows = room_db.execute(
        """SELECT p.month, v.image_path, s.background_image_path, s.slots_json
           FROM tb_minihome_placement p
           JOIN tb_minihome_item_version v ON v.item_id = p.item_id AND v.version = p.item_version
           JOIN tb_minihome_room r ON r.user_id = p.user_id AND r.month = p.month
           JOIN tb_minihome_scene_version s ON s.version = r.scene_version
           ORDER BY p.month"""
    ).fetchall()
    assert [tuple(row) for row in rows] == [
        ('2026-11', '/items/desk-v1.png', '/rooms/base-v1.png', '{"desk": {"x": 10, "y": 20}}'),
        ('2026-12', '/items/desk-v2.png', '/rooms/base-v2.png', '{"desk": {"x": 50, "y": 70}}'),
    ]


@pytest.mark.parametrize('sql', [
    "UPDATE tb_minihome_item_version SET image_path = '/changed.png' WHERE item_id = 1",
    "UPDATE tb_minihome_scene_version SET slots_json = '{\"changed\": true}' WHERE version = 1",
    "INSERT OR REPLACE INTO tb_minihome_item_version VALUES (1, 1, '바뀐 책상', '/changed.png')",
    "INSERT OR REPLACE INTO tb_minihome_scene_version (version, slots_json) VALUES (1, '{\"changed\": true}')",
    "DELETE FROM tb_minihome_scene_version WHERE version = 1",
    "UPDATE tb_minihome_room SET scene_version = 999 WHERE user_id = 1",
])
def test_version_data_is_immutable_and_references_must_exist(room_db, sql):
    with pytest.raises(sqlite3.IntegrityError), room_db:
        room_db.execute(sql)


def test_item_cannot_be_placed_twice_even_if_two_slots_are_allowed(room_db):
    with room_db:
        room_db.execute("INSERT INTO tb_minihome_item_slot VALUES (1, 'desk-extra')")
        room_db.execute(
            "INSERT INTO tb_minihome_placement (user_id, month, slot_key, item_id) "
            "VALUES (1, '2026-12', 'desk', 1)"
        )
    with pytest.raises(sqlite3.IntegrityError), room_db:
        room_db.execute(
            "INSERT INTO tb_minihome_placement (user_id, month, slot_key, item_id) "
            "VALUES (1, '2026-12', 'desk-extra', 1)"
        )
    with pytest.raises(sqlite3.IntegrityError), room_db:
        room_db.execute("DELETE FROM tb_minihome_item_version WHERE item_id = 1 AND version = 1")
    with pytest.raises(sqlite3.IntegrityError), room_db:
        room_db.execute("UPDATE tb_minihome_placement SET item_version = 999")


@pytest.mark.parametrize('sql', [
    "UPDATE tb_minihome_month_item SET reward_order = 1.5 WHERE month = '2026-11'",
    "INSERT INTO tb_minihome_month_item VALUES ('2027-01', 1, 1.5)",
    "UPDATE tb_minihome_room SET layout_version = 1.5 WHERE user_id = 1",
    "INSERT INTO tb_minihome_room (user_id, month, layout_version) VALUES (1, '2027-01', 1.5)",
    "UPDATE tb_minihome_room SET scene_version = 1.5 WHERE user_id = 1",
    "INSERT INTO tb_minihome_item_version VALUES (1, 1.5, '이름', '/image.png')",
])
def test_fractional_order_and_versions_are_rejected(room_db, sql):
    with pytest.raises(sqlite3.IntegrityError), room_db:
        room_db.execute(sql)


@pytest.fixture
def legacy_minihome_db(monkeypatch, tmp_path):
    """버전 열·제약을 추가하기 전의 방과 아이템 데이터를 준비합니다."""
    monkeypatch.setenv("MOODWAVE_DB_PATH", str(tmp_path / "legacy-room.db"))
    schema = db.SCHEMA_PATH.read_text(encoding="utf-8")
    schema = schema.replace(
        "CHECK (typeof(reward_order) = 'integer' AND reward_order >= 1)", "CHECK (reward_order >= 1)"
    ).replace(
        "CHECK (typeof(layout_version) = 'integer' AND layout_version >= 1)", "CHECK (layout_version >= 1)"
    )
    # 이 두 선언만 제거해 실제 이전 테이블의 열과 제약을 재현합니다.
    for declaration in (
        (
            "  scene_version  INTEGER NOT NULL DEFAULT 1\n"
            "                 CHECK (typeof(scene_version) = 'integer' AND scene_version >= 1),\n"
        ),
        (
            "  item_version INTEGER NOT NULL DEFAULT 1\n"
            "               CHECK (typeof(item_version) = 'integer' AND item_version >= 1),\n"
        ),
    ):
        assert declaration in schema
        schema = schema.replace(declaration, '')
    with closing(db.connect()) as con, con:
        con.executescript(schema)
        con.execute("INSERT INTO tb_user (user_id, email, password_hash) VALUES (1, 'old-room', 'hash')")
        con.execute("INSERT INTO tb_item (item_id, item_type) VALUES (1, 'FURNITURE')")
        con.execute("INSERT INTO tb_minihome_item VALUES (1, '이전 책상', '/items/old-desk.png')")
        con.executemany("INSERT INTO tb_minihome_item_slot VALUES (1, ?)", [('desk',), ('extra',)])
        con.execute("INSERT INTO tb_minihome_month_item VALUES ('2026-11', 1, 1)")
        con.execute("INSERT INTO tb_minihome_room (user_id, month) VALUES (1, '2026-11')")
        con.execute("INSERT INTO tb_minihome_inventory (user_id, month, item_id) VALUES (1, '2026-11', 1)")
        con.execute("INSERT INTO tb_minihome_reward (user_id, reward_date, month, item_id) "
                    "VALUES (1, '2026-11-01', '2026-11', 1)")
        con.execute("INSERT INTO tb_minihome_placement VALUES (1, '2026-11', 'desk', 1)")


def test_existing_monthly_rooms_migrate_once_and_get_new_constraints(legacy_minihome_db):
    with ThreadPoolExecutor(max_workers=2) as pool:
        startups = [pool.submit(db.init_db) for _ in range(2)]
        for startup in startups:
            startup.result()
    db.init_db()
    with closing(db.connect()) as con:
        assert tuple(con.execute("SELECT * FROM tb_minihome_placement").fetchone()) == (
            1, '2026-11', 'desk', 1, 1,
        )
        assert con.execute("SELECT scene_version FROM tb_minihome_room").fetchone()[0] == 1
        assert con.execute("SELECT image_path FROM tb_minihome_item_version").fetchone()[0] == '/items/old-desk.png'
        assert con.execute("SELECT count(*) FROM tb_minihome_reward").fetchone()[0] == 1
        for sql in (
            "UPDATE tb_minihome_month_item SET reward_order = 1.5",
            "UPDATE tb_minihome_room SET layout_version = 1.5",
            "INSERT INTO tb_minihome_month_item VALUES ('2026-12', 1, 1.5)",
            "INSERT INTO tb_minihome_room (user_id, month, layout_version) VALUES (1, '2026-12', 1.5)",
            "INSERT INTO tb_minihome_placement VALUES (1, '2026-11', 'extra', 1, 1)",
        ):
            with pytest.raises(sqlite3.IntegrityError), con:
                con.execute(sql)
        assert con.execute("PRAGMA foreign_key_check").fetchall() == []


@pytest.mark.parametrize('invalid_sql', [
    "UPDATE tb_minihome_month_item SET reward_order = 1.5",
    "UPDATE tb_minihome_room SET layout_version = 1.5",
    "INSERT INTO tb_minihome_placement VALUES (1, '2026-11', 'extra', 1)",
])
def test_invalid_legacy_rows_roll_back_upgrade_without_losing_data(legacy_minihome_db, invalid_sql):
    with closing(db.connect()) as con, con:
        con.execute(invalid_sql)
        previous = {
            table: [tuple(row) for row in con.execute(f"SELECT * FROM {table}")]
            for table in ('tb_minihome_room', 'tb_minihome_month_item', 'tb_minihome_placement')
        }
    with pytest.raises(sqlite3.IntegrityError):
        db.init_db()
    with closing(db.connect()) as con:
        for table, rows in previous.items():
            assert [tuple(row) for row in con.execute(f"SELECT * FROM {table}")] == rows
        assert 'scene_version' not in {row[1] for row in con.execute('PRAGMA table_info(tb_minihome_room)')}
        assert not con.execute("SELECT 1 FROM sqlite_master WHERE name = 'tb_minihome_item_version'").fetchall()
