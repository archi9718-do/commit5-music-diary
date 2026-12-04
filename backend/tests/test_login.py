"""계정 세션, 기록 저장본, 취향 복원 시험."""

import hashlib
import sqlite3
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from datetime import datetime, timedelta
from pathlib import Path
from threading import Event

import pytest
from conftest import TEST_PASSWORD, bearer, draft_version, sign_in
from fastapi.testclient import TestClient

from app import auth, db, main, minihome
from app.schemas import Song


@pytest.fixture
def client(monkeypatch, tmp_path):
    monkeypatch.setattr(auth, "_attempts", auth.OrderedDict())
    monkeypatch.setattr(auth, "_blocked_logins", auth.OrderedDict())
    monkeypatch.setenv("MOODWAVE_DB_PATH", str(tmp_path / "login.db"))
    monkeypatch.setenv("MOODWAVE_SCORES_CSV", str(Path(__file__).parent / "fixtures" / "sample_song_scores.csv"))
    monkeypatch.setenv("MOODWAVE_RECOMMEND_SCOPE", "DEAM")
    with TestClient(main.app) as test_client:
        yield test_client


def credentials(login_id="eval01", password=TEST_PASSWORD):
    return {"login_id": login_id, "password": password}


def test_account_and_session_store_hashes_only(client):
    response = client.post("/api/auth/signup", json=credentials())
    assert response.status_code == 201
    token = response.json()["token"]
    assert response.headers["cache-control"] == "no-store"
    assert client.get("/api/me", headers=bearer(token)).json() == {"login_id": "eval01", "taste_offered": False}
    assert client.post("/api/auth/signup", json=credentials()).status_code == 409
    other_token = sign_in(client, "eval02")["Authorization"].split()[1]
    with closing(db.connect()) as con:
        users = con.execute("SELECT password_hash FROM tb_user ORDER BY email").fetchall()
        sessions = con.execute("SELECT token_hash, created_at, expires_at FROM tb_session").fetchall()
    hashes = [row["password_hash"] for row in users]
    assert len(hashes) == 2 and hashes[0] != hashes[1]
    assert all(value.startswith("scrypt$") and TEST_PASSWORD not in value for value in hashes)
    assert {row["token_hash"] for row in sessions} == {
        hashlib.sha256(value.encode()).hexdigest() for value in (token, other_token)
    }
    for session in sessions:
        assert datetime.fromisoformat(session["expires_at"]) - datetime.fromisoformat(
            session["created_at"]
        ) == timedelta(days=30)


@pytest.mark.parametrize("value", [credentials("ABCd"), credentials("a@b.com"), credentials("abc"),
                                   credentials(password="short!"), credentials(password="x" * 65)])
def test_invalid_credentials_are_422_without_password_echo(client, value):
    response = client.post("/api/auth/signup", json=value)
    assert response.status_code == 422
    assert value["password"] not in response.text


def test_login_returns_same_error_for_wrong_password_and_unknown_user(client):
    sign_in(client, "eval01")
    wrong = client.post("/api/auth/login", json=credentials(password="incorrect-password"))
    missing = client.post("/api/auth/login", json=credentials("unknown"))
    assert wrong.status_code == missing.status_code == 401
    assert wrong.json() == missing.json()


def test_fifth_failure_locks_only_that_login_for_five_minutes(client, monkeypatch):
    sign_in(client, "eval01")
    sign_in(client, "eval02")
    clock = 1000.0
    monkeypatch.setattr(auth, "monotonic", lambda: clock)
    monkeypatch.setattr(auth, "MAX_TRACKED_LOGINS", 1)
    bad = credentials(password="incorrect-password")
    for _ in range(4):
        assert client.post("/api/auth/login", json=bad).status_code == 401
    locked = client.post("/api/auth/login", json=bad, headers={"Origin": "http://localhost:5173"})
    assert locked.status_code == 429 and locked.headers["retry-after"] == "300"
    assert "retry-after" in locked.headers["access-control-expose-headers"].lower()
    assert client.post("/api/auth/login", json=credentials("eval02", "incorrect-password")).status_code == 401
    assert client.post("/api/auth/login", json=credentials("eval02")).status_code == 200
    clock += 299
    assert client.post("/api/auth/login", json=credentials()).status_code == 429
    clock += 1
    assert client.post("/api/auth/login", json=credentials()).status_code == 200


def test_new_login_revokes_old_token_and_expired_token_is_rejected(client):
    first = sign_in(client, "eval01")
    assert client.get("/api/me").status_code == 401
    assert client.get("/api/me", headers=bearer("bad")).status_code == 401
    response = client.post("/api/auth/login", json=credentials())
    assert response.status_code == 200
    second = bearer(response.json()["token"])
    assert first != second
    assert client.get("/api/me", headers=first).status_code == 401
    assert client.post("/api/auth/logout", headers=first).status_code == 401
    assert client.get("/api/me", headers=second).status_code == 200
    with closing(db.connect()) as con, con:
        assert con.execute("SELECT COUNT(*) FROM tb_session").fetchone()[0] == 1
        con.execute("UPDATE tb_session SET expires_at = '2000-01-01T00:00:00Z'")
    assert client.get("/api/me", headers=second).status_code == 401


def start_record(client, headers, text):
    response = client.post("/api/records", headers=headers, json={"text": text})
    assert response.status_code == 201
    return response.json()["record_id"]


def history(client, headers):
    response = client.get("/api/me/records", headers=headers)
    assert response.status_code == 200
    return response.json()["records"]


def engrave(client, headers, record_id, draft_version, orders):
    return client.post(f"/api/records/{record_id}/engrave", headers=headers, json={
        "draft_version": draft_version, "recommend_orders": orders,
    })


def seed_emotion_lp(emotion, song_ids):
    with closing(db.connect()) as con, con:
        for slot, song_id in enumerate(song_ids, start=1):
            db.ensure_song(con, song_id, 0.5, 0.5)
            con.execute("UPDATE tb_song SET title = ? WHERE song_id = ?", (song_id, song_id))
            con.execute(
                "INSERT INTO tb_lp_base_song (emotion, slot, song_id) VALUES (?, ?, ?)",
                (emotion, slot, song_id),
            )


def recommend_for_lp(client, monkeypatch, headers, emotion, song_ids):
    recommendations = [Song(song_id=song_id, brightness=0.5, energy=0.5, step="시연") for song_id in song_ids]
    monkeypatch.setattr(main, "recommend_three", lambda *args, **kwargs: recommendations)
    record_id = start_record(client, headers, "감정별 LP를 위한 기록")
    response = client.post("/api/recommendations", headers=headers, json={
        "record_id": record_id,
        "draft_version": draft_version(client, record_id, headers),
        "confirmed_emotion": emotion,
    })
    assert response.status_code == 200
    version = response.json()["draft_version"]
    for order in range(1, len(song_ids) + 1):
        liked = client.patch(f"/api/records/{record_id}/songs/{order}", headers=headers, json={
            "draft_version": version, "is_liked": True,
        })
        assert liked.status_code == 200
    return record_id, version


def emotion_lp(client, headers, emotion):
    response = client.get("/api/me/lps", headers=headers, params={"emotion": emotion})
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    return response.json()


def test_minihome_rewards_only_once_per_finalized_record_day(client, monkeypatch):
    owner = sign_in(client, "eval01")
    other = sign_in(client, "eval02")
    url = "/api/me/minihome"
    assert client.get(url).status_code == 401

    def rewards(headers):
        response = client.get(url, headers=headers)
        assert response.status_code == 200
        assert response.headers["cache-control"] == "no-store"
        return response.json()["rewards"]

    songs = ["deam_200", "deam_201", "deam_202"]
    monkeypatch.setattr(db, "today_kst", lambda: "2026-12-01")
    record_id, version = recommend_for_lp(client, monkeypatch, owner, "좋음", songs)
    assert rewards(owner) == []
    assert engrave(client, other, record_id, version, []).status_code == 404
    assert engrave(client, owner, record_id, version, []).status_code == 200
    first = rewards(owner)
    assert len(first) == 1 and first[0]["date"] == "2026-12-01"
    assert engrave(client, owner, record_id, version, [1]).status_code == 200
    assert rewards(owner) == first
    assert rewards(other) == []

    monkeypatch.setattr(db, "today_kst", lambda: "2026-12-02")
    record_id, version = recommend_for_lp(client, monkeypatch, owner, "좋음", songs)
    assert engrave(client, owner, record_id, version, [1]).status_code == 200
    second = rewards(owner)
    assert [reward["date"] for reward in second] == ["2026-12-02", "2026-12-01"]
    assert len({reward["itemId"] for reward in second}) == 2


def test_minihome_room_is_saved_per_user_for_this_month_only(client, monkeypatch):
    owner = sign_in(client, "eval01")
    other = sign_in(client, "eval02")
    monkeypatch.setattr(db, "today_kst", lambda: "2026-12-01")
    record_id, version = recommend_for_lp(client, monkeypatch, owner, "좋음", ["deam_200", "deam_201", "deam_202"])
    assert engrave(client, owner, record_id, version, []).status_code == 200
    item = client.get("/api/me/minihome", headers=owner).json()["rewards"][0]["itemId"]
    url = "/api/me/minihome/rooms/2026-12"
    room = {"placements": [{"itemId": item, "x": 30.5, "y": 60}], "placementComplete": True}

    saved = client.put(url, headers=owner, json=room)
    assert saved.status_code == 200
    assert saved.json() == {"month": "2026-12", **room}
    assert client.get("/api/me/minihome", headers=owner).json()["rooms"] == [saved.json()]
    # 다른 사용자는 남의 방을 보지 못하고, 자기가 받지 않은 아이템도 놓을 수 없습니다.
    assert client.get("/api/me/minihome", headers=other).json()["rooms"] == []
    assert client.put(url, headers=other, json=room).status_code == 409
    assert client.put(url, json=room).status_code == 401
    for bad in ([{"itemId": "unknown-item", "x": 1, "y": 1}], [{"itemId": item, "x": 1, "y": 1}] * 2,
                [{"itemId": item, "x": 101, "y": 1}]):
        assert client.put(url, headers=owner, json={"placements": bad}).status_code == 422
    assert client.put("/api/me/minihome/rooms/2026-11", headers=owner, json={"placements": []}).status_code == 409
    assert client.get("/api/me/minihome", headers=owner).json()["rooms"] == [saved.json()]

    # 모두 보관함으로 돌려놓으면 배치 완료도 풀립니다.
    cleared = client.put(url, headers=owner, json={"placements": [], "placementComplete": True})
    assert cleared.json() == {"month": "2026-12", "placementComplete": False, "placements": []}


def test_minihome_catalog_failure_keeps_server_and_records_working(monkeypatch, tmp_path, caplog):
    attempts = []

    def broken_import(*args, **kwargs):
        attempts.append(1)
        raise ValueError("이미지 파일의 해시가 다릅니다")

    monkeypatch.setattr(minihome, "import_minihome", broken_import)
    monkeypatch.setattr(minihome, "_failed_databases", set())
    monkeypatch.setattr(auth, "_attempts", auth.OrderedDict())
    monkeypatch.setattr(auth, "_blocked_logins", auth.OrderedDict())
    monkeypatch.setenv("MOODWAVE_DB_PATH", str(tmp_path / "broken_catalog.db"))
    monkeypatch.setenv("MOODWAVE_SCORES_CSV", str(Path(__file__).parent / "fixtures" / "sample_song_scores.csv"))
    monkeypatch.setenv("MOODWAVE_RECOMMEND_SCOPE", "DEAM")
    with TestClient(main.app) as test_client:  # 등록이 실패해도 서버는 켜집니다.
        owner = sign_in(test_client, "eval01")
        record_id, version = recommend_for_lp(test_client, monkeypatch, owner, "좋음", ["deam_200", "deam_201", "deam_202"])
        assert engrave(test_client, owner, record_id, version, []).status_code == 200
        assert engrave(test_client, owner, record_id, version, [1]).status_code == 200
        assert test_client.get("/api/me/minihome", headers=owner).json()["rewards"] == []
    assert len(attempts) == 1  # 실패한 DB는 기록을 저장할 때마다 다시 등록하지 않습니다.
    assert "보상 지급을 멈춥니다" in caplog.text


def test_engraving_a_base_song_protects_its_slot_on_the_next_save(client, monkeypatch):
    owner = sign_in(client, "eval01")
    emotion = "좋음"
    base_ids = [f"deam_{number}" for number in range(100, 110)]
    seed_emotion_lp(emotion, base_ids)

    monkeypatch.setattr(db, "today_kst", lambda: "2026-12-01")
    record_id, version = recommend_for_lp(client, monkeypatch, owner, emotion, [base_ids[0], "deam_200", "deam_201"])
    assert engrave(client, owner, record_id, version, [1]).status_code == 200
    first = emotion_lp(client, owner, emotion)["songs"]
    assert [song["song_id"] for song in first] == base_ids
    assert first[0]["source"] == "engraved"

    monkeypatch.setattr(db, "today_kst", lambda: "2026-12-02")
    record_id, version = recommend_for_lp(client, monkeypatch, owner, emotion, ["deam_200", "deam_201", "deam_202"])
    assert engrave(client, owner, record_id, version, [1]).status_code == 200
    second = emotion_lp(client, owner, emotion)["songs"]
    assert [song["song_id"] for song in second] == [base_ids[0], "deam_200", *base_ids[2:]]
    assert [song["source"] for song in second[:2]] == ["engraved", "engraved"]


def test_emotion_lp_is_account_specific_and_updates_once_on_save(client, monkeypatch):
    owner = sign_in(client, "eval01")
    other = sign_in(client, "eval02")
    base_ids = [f"deam_{number}" for number in range(100, 110)]
    seed_emotion_lp("좋음", base_ids)
    initial = emotion_lp(client, owner, "좋음")
    assert initial["base_ready"] is True
    assert [song["song_id"] for song in initial["songs"]] == base_ids
    assert initial["songs"][0] == {
        "slot": 1, "song_id": base_ids[0], "title": base_ids[0], "artist": None, "source": "base", "audio_url": None,
    }

    new_ids = ["deam_200", "deam_201"]
    record_id, version = recommend_for_lp(client, monkeypatch, owner, "좋음", [*new_ids, base_ids[0]])
    assert emotion_lp(client, owner, "좋음") == initial
    assert engrave(client, other, record_id, version, [1, 2, 3]).status_code == 404
    assert engrave(client, owner, record_id, version, [1, 2, 3]).status_code == 200
    updated = emotion_lp(client, owner, "좋음")
    assert [song["song_id"] for song in updated["songs"]] == [base_ids[0], *new_ids, *base_ids[3:]]
    assert [song["source"] for song in updated["songs"]] == ["engraved"] * 3 + ["base"] * 7
    assert engrave(client, owner, record_id, version, [1, 2, 3]).status_code == 200
    assert emotion_lp(client, owner, "좋음") == updated
    assert emotion_lp(client, other, "좋음") == initial
    assert emotion_lp(client, owner, "예민함")["songs"] == []
    assert len(history(client, owner)[0]["songs"]) == 3

    assert start_record(client, owner, "새로 쓴 초안") == record_id
    assert engrave(client, owner, record_id, version, [1, 2, 3]).status_code == 409
    assert client.post("/api/auth/logout", headers=owner).status_code == 204
    assert client.get("/api/me/lps", headers=owner, params={"emotion": "좋음"}).status_code == 401
    owner = sign_in(client, "eval01")
    assert emotion_lp(client, owner, "좋음") == updated
    assert client.get("/api/me/lps", headers=owner, params={"emotion": "침착함"}).status_code == 422


def test_emotion_lp_accepts_engraving_before_base_and_evicts_oldest_when_full(client, monkeypatch):
    owner = sign_in(client, "eval01")
    emotion = "예민함"
    assert emotion_lp(client, owner, emotion) == {"emotion": emotion, "base_ready": False, "songs": []}
    new_ids = [f"deam_{number}" for number in range(200, 212)]
    for day, start in enumerate(range(0, len(new_ids), 3), start=1):
        monkeypatch.setattr(db, "today_kst", lambda day=day: f"2026-12-{day:02d}")
        record_id, version = recommend_for_lp(client, monkeypatch, owner, emotion, new_ids[start:start + 3])
        assert engrave(client, owner, record_id, version, [1, 2, 3]).status_code == 200
        if day == 1:
            pending = emotion_lp(client, owner, emotion)
            assert pending["base_ready"] is False
            assert [song["song_id"] for song in pending["songs"]] == new_ids[:3]
            base_ids = [*(f"deam_{number}" for number in range(100, 104)), new_ids[0],
                        *(f"deam_{number}" for number in range(105, 110))]
            seed_emotion_lp(emotion, base_ids)
            seeded = emotion_lp(client, owner, emotion)
            assert seeded["base_ready"] is True
            assert [song["slot"] for song in seeded["songs"]] == list(range(1, 11))
            assert len({song["song_id"] for song in seeded["songs"]}) == 10

    full = emotion_lp(client, owner, emotion)
    assert [song["song_id"] for song in full["songs"]] == [*new_ids[10:], *new_ids[2:10]]
    assert all(song["source"] == "engraved" for song in full["songs"])

    monkeypatch.setattr(db, "today_kst", lambda: "2026-12-05")
    additional_ids = ["deam_212", "deam_213"]
    record_id, version = recommend_for_lp(client, monkeypatch, owner, emotion, [new_ids[2], *additional_ids])
    assert engrave(client, owner, record_id, version, [1]).status_code == 200
    assert emotion_lp(client, owner, emotion) == full
    assert engrave(client, owner, record_id, version, [1, 2, 3]).status_code == 200
    updated = emotion_lp(client, owner, emotion)
    assert [song["song_id"] for song in updated["songs"]] == [
        *new_ids[10:], new_ids[2], *additional_ids, *new_ids[5:10],
    ]


def test_record_history_filters_saved_records_by_month(client, monkeypatch):
    path = "/api/me/records"
    owner = sign_in(client, "eval01")
    other = sign_in(client, "eval02")
    saved_dates = ["2026-11-30", "2026-12-01", "2026-12-31", "2027-01-01"]
    for record_date in saved_dates:
        monkeypatch.setattr(db, "today_kst", lambda day=record_date: day)
        record_id = start_record(client, owner, record_date)
        assert engrave(client, owner, record_id, draft_version(client, record_id, owner), []).status_code == 200

    monkeypatch.setattr(db, "today_kst", lambda: "2026-12-31")
    start_record(client, owner, "new draft for the saved day")
    other_record = start_record(client, other, "another account")
    assert engrave(client, other, other_record, draft_version(client, other_record, other), []).status_code == 200
    monkeypatch.setattr(db, "today_kst", lambda: "2026-12-15")
    start_record(client, owner, "unsaved draft")

    all_records = history(client, owner)
    assert [record["record_date"] for record in all_records] == saved_dates[::-1]

    response = client.get(path, headers=owner, params={"month": "2026-12"})
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    assert response.json() == {"records": all_records[1:3]}
    assert response.json()["records"][0]["record_text"] == "2026-12-31"
    other_history = client.get(path, headers=other, params={"month": "2026-12"})
    assert other_history.status_code == 200
    assert [record["record_id"] for record in other_history.json()["records"]] == [other_record]

    for month in ["2026-10", "9999-12"]:
        empty = client.get(path, headers=owner, params={"month": month})
        assert empty.status_code == 200
        assert empty.json() == {"records": []}

    assert client.get(path, params={"month": "2026-12"}).status_code == 401


def test_record_history_uses_korean_record_date_at_utc_month_boundary(client, monkeypatch):
    saved_at = "2026-11-30T15:05:00Z"
    saved_instant = datetime.fromisoformat(saved_at)

    class FixedDateTime(datetime):
        @classmethod
        def now(cls, tz=None):
            return saved_instant.astimezone(tz)

    monkeypatch.setattr(db, "datetime", FixedDateTime)
    owner = sign_in(client, "eval01")
    record_id = start_record(client, owner, "한국 시간으로 12월 1일 새벽에 저장")
    assert engrave(client, owner, record_id, draft_version(client, record_id, owner), []).status_code == 200

    path = "/api/me/records"
    december = client.get(path, headers=owner, params={"month": "2026-12"})
    assert december.status_code == 200
    [record] = december.json()["records"]
    assert record["record_id"] == record_id
    assert record["record_date"] == "2026-12-01"
    assert record["saved_at"] == saved_at

    november = client.get(path, headers=owner, params={"month": "2026-11"})
    assert november.status_code == 200
    assert november.json() == {"records": []}


def test_record_history_rejects_invalid_month(client):
    owner = sign_in(client, "eval01")
    for month in ["", "2026", "2026-2", "2026-00", "2026-13", "0000-12", "2026-12-01"]:
        response = client.get("/api/me/records", headers=owner, params={"month": month})
        assert response.status_code == 422, month
        assert response.json() == {"detail": {
            "code": "invalid_month",
            "message": "유효한 연도와 월을 YYYY-MM 형식으로 입력해 주세요.",
        }}, month


def test_record_history_openapi_documents_invalid_month_response(client):
    response = client.get("/openapi.json")
    assert response.status_code == 200
    spec = response.json()
    schemas = spec["components"]["schemas"]
    response_schema = spec["paths"]["/api/me/records"]["get"]["responses"]["422"]
    error_ref = response_schema["content"]["application/json"]["schema"]["$ref"]
    error = schemas[error_ref.rsplit("/", 1)[-1]]
    detail_ref = error["properties"]["detail"]["$ref"]
    detail = schemas[detail_ref.rsplit("/", 1)[-1]]
    assert error["required"] == ["detail"]
    assert detail["type"] == "object"
    assert set(detail["required"]) == {"code", "message"}
    assert detail["properties"]["code"]["const"] == "invalid_month"
    assert detail["properties"]["message"]["type"] == "string"


def test_logout_account_isolation_relogin_and_same_day_replacement(client):
    owner = sign_in(client, "eval01")
    assert client.get("/api/me/taste", headers=owner).json() is None
    answers = ["나", "나", "가", "가", "나", "가", "가", "나", "나", "나", "가", "나"]
    taste_response = client.put("/api/me/taste", headers=owner, json={"answers": answers})
    assert taste_response.status_code == 200
    taste = taste_response.json()
    assert taste["answers"] == answers
    assert taste["sides"] == {"가라앉음": "머무름", "예민함": "진정", "좋음": "증폭", "무난함": "전환"}
    rid = start_record(client, owner, "첫 저장본")
    assert history(client, owner) == []
    recommended = client.post(
        "/api/recommendations", headers=owner,
        json={"record_id": rid, "draft_version": draft_version(client, rid, owner),
              "confirmed_emotion": "가라앉음", "taste_side": "머무름"},
    )
    assert recommended.status_code == 200
    version = recommended.json()["draft_version"]
    assert client.patch(f"/api/records/{rid}/songs/1", headers=owner,
                        json={"draft_version": version, "is_liked": True}).status_code == 200
    assert engrave(client, owner, rid, version, [1]).status_code == 200
    [saved] = history(client, owner)
    assert saved["record_text"] == "첫 저장본"
    assert saved["emotion_final"] == "가라앉음" and saved["taste_side"] == "머무름"
    assert saved["saved_at"]
    assert len(saved["songs"]) == 3 and saved["songs"][0]["is_engraved"]
    assert start_record(client, owner, "저장하지 않은 새 초안") == rid
    assert history(client, owner) == [saved]
    latest = client.get(f"/api/records/{rid}/lp", headers=owner).json()["draft_version"]

    assert client.post("/api/auth/logout", headers=owner).status_code == 204
    assert client.get("/api/me/records", headers=owner).status_code == 401
    other = sign_in(client, "eval02")
    assert history(client, other) == []
    assert client.get("/api/me/taste", headers=other).json() is None
    assert client.get(f"/api/records/{rid}/lp", headers=other).status_code == 404
    assert engrave(client, other, rid, latest, []).status_code == 404
    assert client.post("/api/auth/logout", headers=other).status_code == 204

    relogin = client.post("/api/auth/login", json=credentials())
    assert relogin.status_code == 200
    owner = bearer(relogin.json()["token"])
    assert history(client, owner) == [saved]
    assert client.get("/api/me/taste", headers=owner).json() == taste
    assert engrave(client, owner, rid, latest, []).status_code == 200
    [updated] = history(client, owner)
    assert updated["record_id"] == rid
    assert updated["record_text"] == "저장하지 않은 새 초안" and updated["songs"] == []


def test_saved_lp_and_stale_engrave_are_isolated_from_active_draft(client):
    owner = sign_in(client, "eval01")
    rid = start_record(client, owner, "저장본")
    path = f"/api/records/{rid}/lp"
    assert client.get(path, params={"view": "saved"}, headers=owner).status_code == 404
    assert client.get(path, params={"view": "other"}, headers=owner).status_code == 422

    def recommend(emotion):
        response = client.post("/api/recommendations", headers=owner, json={
            "record_id": rid, "draft_version": draft_version(client, rid, owner), "confirmed_emotion": emotion,
        })
        assert response.status_code == 200
        return response.json()["draft_version"]

    saved_version = recommend("좋음")
    assert client.patch(f"/api/records/{rid}/songs/1", headers=owner,
                        json={"draft_version": saved_version, "is_liked": True}).status_code == 200
    assert client.post(f"/api/records/{rid}/engrave", headers=owner, json={"recommend_orders": [1]}).status_code == 422
    assert engrave(client, owner, rid, saved_version, [1]).status_code == 200
    [saved] = history(client, owner)
    saved_lp = client.get(path, params={"view": "saved"}, headers=owner).json()
    assert saved_lp["text"] == saved["record_text"]
    assert saved_lp["songs"] == saved["songs"]
    assert saved_lp["songs"][0]["is_engraved"] is True

    assert start_record(client, owner, "새 초안") == rid
    before_recommend = client.get(path, headers=owner).json()["draft_version"]
    new_version = recommend("가라앉음")
    draft_lp = client.get(path, headers=owner).json()
    assert draft_lp["text"] == "새 초안"
    assert draft_lp["confirmed_emotion"] == "가라앉음"
    assert draft_lp["draft_version"] == new_version > before_recommend > saved_version
    assert client.get(path, params={"view": "saved"}, headers=owner).json() == saved_lp
    assert draft_lp["songs"][0]["song_id"] != saved_lp["songs"][0]["song_id"]

    record_path = f"/api/records/{rid}"
    state_path = f"{record_path}/post-listening"
    state = client.get(state_path, headers=owner).json()
    stale_writes = [
        ("POST", "/api/emotions", {
            "record_id": rid, "text": "이전 초안", "emotion": "좋음", "confidence": "높음",
            "probs": {"좋음": 0.7, "가라앉음": 0.1, "무난함": 0.1, "예민함": 0.1},
        }),
        ("POST", "/api/recommendations", {"record_id": rid, "confirmed_emotion": "좋음"}),
        ("PATCH", f"{record_path}/songs/1", {"is_liked": True}),
        ("POST", f"{record_path}/flow/end", {}),
        ("POST", f"{record_path}/mood-question", {}),
        ("PATCH", f"{record_path}/mood-after", {"mood_after": "그대로예요"}),
        ("POST", f"{record_path}/engrave", {"recommend_orders": [1]}),
    ]
    for method, url, body in stale_writes:
        rejected = client.request(method, url, headers=owner, json={**body, "draft_version": saved_version})
        assert rejected.status_code == 409, (url, rejected.text)
        assert rejected.json()["detail"]["code"] == "stale_draft"
    assert client.get(state_path, headers=owner).json() == state

    assert engrave(client, owner, rid, before_recommend, []).status_code == 409
    assert history(client, owner) == [saved]
    assert client.get(path, headers=owner).json() == draft_lp

    assert engrave(client, owner, rid, new_version, []).status_code == 200
    assert client.get(path, params={"view": "saved"}, headers=owner).json()["text"] == "새 초안"


def test_recommendation_rechecks_version_after_loading_scores(client, monkeypatch):
    owner = sign_in(client, "eval01")
    record_id = start_record(client, owner, "첫 초안")
    version = draft_version(client, record_id, owner)
    load_scores = main.load_recommendation_candidates
    loading, resume = Event(), Event()

    def delayed_scores():
        loading.set()
        assert resume.wait(timeout=5)
        return load_scores()

    monkeypatch.setattr(main, "load_recommendation_candidates", delayed_scores)
    with ThreadPoolExecutor(max_workers=1) as pool:
        pending = pool.submit(client.post, "/api/recommendations", headers=owner, json={
            "record_id": record_id, "draft_version": version, "confirmed_emotion": "좋음",
        })
        try:
            assert loading.wait(timeout=5)
            assert start_record(client, owner, "재기록한 초안") == record_id
        finally:
            resume.set()
        response = pending.result(timeout=5)
    assert response.status_code == 409
    assert response.json()["detail"]["code"] == "stale_draft"
    lp = client.get(f"/api/records/{record_id}/lp", headers=owner).json()
    assert lp["text"] == "재기록한 초안"
    assert lp["confirmed_emotion"] is None and lp["songs"] == []


@pytest.mark.parametrize("answers", [["가"] * 11, ["다"] * 12, ["나"] * 13])
def test_bad_taste_answers_do_not_save(client, answers):
    owner = sign_in(client, "eval01")
    result = client.put("/api/me/taste", headers=owner, json={"answers": answers})
    assert result.status_code == 422
    assert client.get("/api/me/taste", headers=owner).json() is None


def test_legacy_db_keeps_rows_and_adds_login_columns(monkeypatch, tmp_path):
    path = tmp_path / "legacy.db"
    monkeypatch.setenv("MOODWAVE_DB_PATH", str(path))
    legacy_schema = db.SCHEMA_PATH.read_text(encoding="utf-8").splitlines()
    new_items = ("taste_answers ", "taste_taken_at ", "taste_offered_at ", "saved_at ", "draft_version ")
    previous_schema = "\n".join(
        line for line in legacy_schema if not line.lstrip().startswith(new_items)
    ).replace("CHECK (record_consent_agreed IN (0, 1)),", "CHECK (record_consent_agreed IN (0, 1))")
    with closing(sqlite3.connect(path)) as con, con:
        con.executescript(previous_schema)
        con.executescript("DROP TABLE tb_session; DROP TABLE tb_saved_record; DROP TABLE tb_user_lp_engraving;")
        con.execute("INSERT INTO tb_user (user_id, email, password_hash) VALUES (7, 'demo@moodwave.local', 'legacy')")
        con.execute("INSERT INTO tb_record (record_id, user_id, record_date, record_text) "
                    "VALUES (4, 7, '2026-11-27', 'legacy diary')")
    db.init_db()
    db.init_db()
    with closing(db.connect()) as con:
        assert tuple(con.execute("SELECT email, taste_answers, taste_taken_at, taste_offered_at FROM tb_user").fetchone()) == (
            "demo@moodwave.local", None, None, None,
        )
        assert tuple(con.execute(
            "SELECT record_id, user_id, record_text, saved_at, draft_version FROM tb_record"
        ).fetchone()) == (
            4, 7, "legacy diary", None, 1,
        )
        assert not con.execute("SELECT * FROM tb_session").fetchall()
        assert not con.execute("SELECT * FROM tb_saved_record").fetchall()
        assert not con.execute("SELECT * FROM tb_user_lp_engraving").fetchall()
        assert con.execute("PRAGMA foreign_key_check").fetchall() == []
