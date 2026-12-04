"""기록 삭제와 회원 탈퇴: 내 것만 지워지고, 지운 뒤에는 남은 데이터가 없어야 합니다."""

import sqlite3
from contextlib import closing
from pathlib import Path

import test_login
from conftest import TEST_PASSWORD, sign_in
from test_login import emotion_lp, engrave, history, recommend_for_lp, seed_emotion_lp

from app import db

# 로그인 시험의 임시 DB 클라이언트(픽스처)를 함께 씁니다.
client = test_login.client

BASE_IDS = [f"deam_{number}" for number in range(100, 110)]
SONGS = ["deam_200", "deam_201", "deam_202"]
OTHER_SONGS = ["deam_203", "deam_204", "deam_205"]


def saved_record(client, monkeypatch, headers, day, songs=SONGS):
    """그날 기록을 저장하고 첫 곡을 LP에 새깁니다."""
    monkeypatch.setattr(db, "today_kst", lambda: day)
    record_id, version = recommend_for_lp(client, monkeypatch, headers, "좋음", songs)
    assert engrave(client, headers, record_id, version, [1]).status_code == 200
    return record_id


def rows_for_user(user_id):
    """user_id 열이 있는 모든 표에서 그 사용자의 행 수."""
    with closing(db.connect()) as con:
        tables = [row[0] for row in con.execute("SELECT name FROM sqlite_master WHERE type = 'table'")]
        counts = {}
        for table in tables:
            columns = [row[1] for row in con.execute(f"PRAGMA table_info({table})")]
            if "user_id" in columns:
                counts[table] = con.execute(f"SELECT count(*) FROM {table} WHERE user_id = ?", (user_id,)).fetchone()[0]
    return {table: count for table, count in counts.items() if count}


def user_id_of(login_id):
    with closing(db.connect()) as con:
        row = con.execute("SELECT user_id FROM tb_user WHERE email = ?", (login_id,)).fetchone()
    return row and row["user_id"]


def test_delete_record_removes_it_and_its_engraving_but_keeps_minihome_reward(client, monkeypatch):
    owner = sign_in(client, "eval01")
    other = sign_in(client, "eval02")
    seed_emotion_lp("좋음", BASE_IDS)
    first = saved_record(client, monkeypatch, owner, "2026-12-01")
    second = saved_record(client, monkeypatch, owner, "2026-12-02", OTHER_SONGS)

    def first_two_slots():
        return [(song["song_id"], song["source"]) for song in emotion_lp(client, owner, "좋음")["songs"][:2]]

    # 날마다 다른 곡을 새겨 1·2번 자리가 각각 내 곡
    assert first_two_slots() == [("deam_200", "engraved"), ("deam_203", "engraved")]
    rewards = client.get("/api/me/minihome", headers=owner).json()["rewards"]

    url = f"/api/me/records/{second}"
    assert client.delete(url).status_code == 401
    assert client.delete(url, headers=other).status_code == 404  # 다른 계정의 기록은 없는 것처럼
    assert client.delete("/api/me/records/0", headers=owner).status_code == 422
    assert client.delete(url, headers=owner).status_code == 204
    assert client.delete(url, headers=owner).status_code == 404

    assert [record["record_id"] for record in history(client, owner)] == [first]
    assert client.get(f"/api/records/{second}/lp", headers=owner).status_code == 404
    with closing(db.connect()) as con:
        for table in ("tb_record_song", "tb_saved_record", "tb_user_lp_engraving"):
            assert con.execute(f"SELECT count(*) FROM {table} WHERE record_id = ?", (second,)).fetchone()[0] == 0
    # 지운 기록으로 새긴 2번 자리는 기본곡으로 돌아가고, 첫째 날 새김은 그대로
    assert first_two_slots() == [("deam_200", "engraved"), (BASE_IDS[1], "base")]
    with closing(db.connect()) as con:
        engraved = con.execute("SELECT record_id FROM tb_user_lp_engraving").fetchall()
    assert [row["record_id"] for row in engraved] == [first]
    # 미니홈피 보상은 기록과 따로 남음
    assert client.get("/api/me/minihome", headers=owner).json()["rewards"] == rewards
    assert rewards  # 저장할 때 보상을 받아 둔 상태에서 비교

    # 지운 날에 다시 기록할 수 있음
    again = saved_record(client, monkeypatch, owner, "2026-12-02", OTHER_SONGS)
    assert again != second
    assert {record["record_id"] for record in history(client, owner)} == {first, again}


def test_withdraw_needs_password_and_removes_every_row_of_the_account(client, monkeypatch):
    owner = sign_in(client, "eval01")
    other = sign_in(client, "eval02")
    seed_emotion_lp("좋음", BASE_IDS)
    saved_record(client, monkeypatch, owner, "2026-12-01")
    other_record = saved_record(client, monkeypatch, other, "2026-12-01")
    owner_id, other_id = user_id_of("eval01"), user_id_of("eval02")
    assert client.put("/api/me/minihome/rooms/2026-12", headers=owner, json={"placements": [], "placementComplete": False}).status_code == 200
    assert rows_for_user(owner_id)  # 지우기 전에는 여러 표에 행이 있음
    other_before = rows_for_user(other_id)

    url = "/api/auth/withdraw"
    assert client.post(url, json={"password": TEST_PASSWORD}).status_code == 401
    wrong = client.post(url, headers=owner, json={"password": "wrong-password"})
    assert wrong.status_code == 403
    assert "wrong-password" not in wrong.text
    assert user_id_of("eval01") == owner_id

    assert client.post(url, headers=owner, json={"password": TEST_PASSWORD}).status_code == 204
    assert user_id_of("eval01") is None
    assert rows_for_user(owner_id) == {}
    assert client.get("/api/me", headers=owner).status_code == 401  # 세션도 사라짐
    assert client.post("/api/auth/login", json={"login_id": "eval01", "password": TEST_PASSWORD}).status_code == 401

    # 다른 계정은 그대로
    assert rows_for_user(other_id) == other_before
    assert [record["record_id"] for record in history(client, other)] == [other_record]

    # 같은 아이디로 새로 가입하면 빈 계정
    fresh = sign_in(client, "eval01")
    assert history(client, fresh) == []
    assert client.get("/api/me/minihome", headers=fresh).json()["rewards"] == []


def test_withdraw_wrong_password_is_limited_like_login(client):
    owner = sign_in(client, "eval01")
    for _ in range(4):
        assert client.post("/api/auth/withdraw", headers=owner, json={"password": "wrong-password"}).status_code == 403
    # 다섯 번째로 틀리면 로그인처럼 잠기고, 잠긴 동안은 맞는 비밀번호도 받지 않음
    assert client.post("/api/auth/withdraw", headers=owner, json={"password": "wrong-password"}).status_code == 429
    locked = client.post("/api/auth/withdraw", headers=owner, json={"password": TEST_PASSWORD})
    assert locked.status_code == 429
    assert user_id_of("eval01") is not None


def test_foreign_keys_cascade_from_user_in_fresh_schema(tmp_path):
    """새 DB의 모든 user_id 표가 회원 삭제를 따라 지워지는지(탈퇴가 표 추가 때 깨지지 않도록)."""
    con = sqlite3.connect(tmp_path / "schema.db")
    con.executescript(Path(db.__file__).with_name("schema.sql").read_text(encoding="utf-8"))
    for (table,) in con.execute("SELECT name FROM sqlite_master WHERE type = 'table'").fetchall():
        for row in con.execute(f"PRAGMA foreign_key_list({table})"):
            if row[2] == "tb_user":
                assert row[6] == "CASCADE", table
