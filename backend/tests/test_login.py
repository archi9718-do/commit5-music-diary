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

from app import auth, db, main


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
    assert client.get("/api/me", headers=bearer(token)).json() == {"login_id": "eval01"}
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
    new_items = ("taste_answers ", "taste_taken_at ", "saved_at ", "draft_version ")
    previous_schema = "\n".join(
        line for line in legacy_schema if not line.lstrip().startswith(new_items)
    ).replace("CHECK (record_consent_agreed IN (0, 1)),", "CHECK (record_consent_agreed IN (0, 1))")
    with closing(sqlite3.connect(path)) as con, con:
        con.executescript(previous_schema)
        con.executescript("DROP TABLE tb_session; DROP TABLE tb_saved_record;")
        con.execute("INSERT INTO tb_user (user_id, email, password_hash) VALUES (7, 'demo@moodwave.local', 'legacy')")
        con.execute("INSERT INTO tb_record (record_id, user_id, record_date, record_text) "
                    "VALUES (4, 7, '2026-11-27', 'legacy diary')")
    db.init_db()
    db.init_db()
    with closing(db.connect()) as con:
        assert tuple(con.execute("SELECT email, taste_answers, taste_taken_at FROM tb_user").fetchone()) == (
            "demo@moodwave.local", None, None,
        )
        assert tuple(con.execute(
            "SELECT record_id, user_id, record_text, saved_at, draft_version FROM tb_record"
        ).fetchone()) == (
            4, 7, "legacy diary", None, 1,
        )
        assert not con.execute("SELECT * FROM tb_session").fetchall()
        assert not con.execute("SELECT * FROM tb_saved_record").fetchall()
        assert con.execute("PRAGMA foreign_key_check").fetchall() == []
