"""계정 간 기록 접근과 최근 추천곡을 분리합니다."""

from contextlib import closing
from pathlib import Path

import pytest
from conftest import draft_version, sign_in
from fastapi.testclient import TestClient
from test_analyze import FakeEmotionService
from test_voice import FakeSttService

from app import db, main

FIXTURE = Path(__file__).parent / "fixtures" / "sample_song_scores.csv"


@pytest.fixture
def client(monkeypatch, tmp_path):
    monkeypatch.setenv("MOODWAVE_DB_PATH", str(tmp_path / "record_access.db"))
    monkeypatch.setenv("MOODWAVE_SCORES_CSV", str(FIXTURE))
    monkeypatch.setenv("MOODWAVE_RECOMMEND_SCOPE", "DEAM")
    with TestClient(main.app) as test_client:
        yield test_client


@pytest.fixture
def accounts(client):
    return sign_in(client, "accounta"), sign_in(client, "accountb")


def email_of(record_id):
    with closing(db.connect()) as con:
        return con.execute(
            "SELECT u.email FROM tb_record r JOIN tb_user u ON u.user_id = r.user_id WHERE r.record_id = ?",
            (record_id,),
        ).fetchone()[0]


def count_records():
    with closing(db.connect()) as con:
        return con.execute("SELECT COUNT(*) FROM tb_record").fetchone()[0]


def new_record(client, headers, text="오늘 기록"):
    response = client.post("/api/records", json={"text": text}, headers=headers)
    assert response.status_code == 201
    return response.json()["record_id"]


def recommend(client, headers, record_id, *, version=None, emotion="가라앉음"):
    if version is None:
        version = draft_version(client, record_id, headers)
    return client.post("/api/recommendations", headers=headers, json={
        "record_id": record_id, "draft_version": version, "confirmed_emotion": emotion,
    })


def test_participant_header_no_longer_grants_access(client):
    response = client.post("/api/records", json={"text": "기록"}, headers={"X-Participant": "AAAA"})
    assert response.status_code == 401
    assert count_records() == 0


def test_two_accounts_same_day_keep_both_records(client, accounts):
    owner, other = accounts
    a, b = new_record(client, owner), new_record(client, other)
    assert a != b
    assert email_of(a) == "accounta"
    assert email_of(b) == "accountb"
    assert new_record(client, owner, "다시") == a


def test_analyze_and_voice_use_signed_in_account(client, monkeypatch, accounts):
    owner, other = accounts
    monkeypatch.setattr(main, "emotion_service", FakeEmotionService())
    monkeypatch.setattr(main, "stt_service", FakeSttService())
    monkeypatch.setitem(main.EMOTION_STATUS, "ready", True)
    monkeypatch.setitem(main.STT_STATUS, "ready", True)
    analyzed = client.post("/api/records/analyze", json={"text": "오늘 좀 지쳤어"}, headers=owner)
    assert analyzed.status_code == 201 and email_of(analyzed.json()["record_id"]) == "accounta"
    voiced = client.post("/api/records/voice", content=b"fake",
                         headers={"Content-Type": "audio/webm", **other})
    assert voiced.status_code == 201 and email_of(voiced.json()["record_id"]) == "accountb"


def test_cors_preflight_allows_authorization_and_put(client):
    response = client.options("/api/me/taste", headers={
        "Origin": "http://localhost:5173",
        "Access-Control-Request-Method": "PUT",
        "Access-Control-Request-Headers": "content-type,authorization",
    })
    assert response.status_code == 200
    assert "authorization" in response.headers["access-control-allow-headers"].lower()
    assert "x-participant" not in response.headers["access-control-allow-headers"].lower()


def test_owner_can_use_own_record(client, accounts):
    owner, _ = accounts
    record_id = new_record(client, owner)
    assert recommend(client, owner, record_id).status_code == 200
    assert client.get(f"/api/records/{record_id}/lp", headers=owner).status_code == 200


@pytest.mark.parametrize(("signed_in", "status"), [(True, 404), (False, 401)])
def test_other_requests_cannot_see_or_change_record(client, accounts, signed_in, status):
    owner, other = accounts
    record_id = new_record(client, owner)
    assert recommend(client, owner, record_id).status_code == 200
    path = f"/api/records/{record_id}"
    headers = other if signed_in else {}
    version = {"draft_version": draft_version(client, record_id, owner)}
    assert client.get(f"{path}/lp", headers=headers).status_code == status
    assert client.get(f"{path}/lp?view=saved", headers=headers).status_code == status
    assert recommend(client, headers, record_id, version=version["draft_version"]).status_code == status
    assert client.patch(f"{path}/songs/1", json={**version, "is_liked": True}, headers=headers).status_code == status
    assert client.post(f"{path}/engrave", json={**version, "recommend_orders": []},
                       headers=headers).status_code == status
    assert client.get(f"{path}/post-listening", headers=headers).status_code == status
    assert client.post(f"{path}/flow/end", json=version, headers=headers).status_code == status
    assert client.post(f"{path}/mood-question", json=version, headers=headers).status_code == status
    assert client.patch(f"{path}/mood-after", json={**version, "mood_after": "그대로예요"},
                        headers=headers).status_code == status
    assert client.post(f"{path}/reasons", headers=headers).status_code == status
    emotion = {**version, "record_id": record_id, "text": "남의 기록", "emotion": "좋음", "confidence": "높음",
               "probs": {"좋음": 0.7, "무난함": 0.1, "가라앉음": 0.1, "예민함": 0.1}}
    assert client.post("/api/emotions", json=emotion, headers=headers).status_code == status
    # 주인의 기록은 그대로
    lp = client.get(f"{path}/lp", headers=owner).json()
    assert lp["text"] == "오늘 기록" and not any(song["is_liked"] for song in lp["songs"])


# 건호 리뷰(#30): 주인 확인이 FastAPI와 다르게 id를 해석해 "+5" 같은 주소로 빠져나가던 문제
@pytest.mark.parametrize("form", ["+{id}", "0{id}"])
def test_owner_check_uses_same_record_id_as_route(client, accounts, form):
    owner, other = accounts
    record_id = new_record(client, owner)
    assert recommend(client, owner, record_id).status_code == 200
    path = f"/api/records/{form.format(id=record_id)}"
    assert client.get(f"{path}/lp", headers=other).status_code == 404
    assert client.get(f"{path}/post-listening", headers=other).status_code == 404
    assert client.post(f"{path}/reasons", headers=other).status_code == 404
    assert client.get(f"{path}/lp", headers=owner).status_code == 200


@pytest.mark.parametrize("bad", ["²", "abc", "1.5", "-1", "0"])
def test_invalid_record_id_is_422_not_500(client, bad):
    owner = sign_in(client, "accounta")
    assert client.get(f"/api/records/{bad}/lp", headers=owner).status_code == 422
    assert client.get(f"/api/records/{bad}/post-listening", headers=owner).status_code == 422
    assert client.post(f"/api/records/{bad}/reasons", headers=owner).status_code == 422


def test_one_accounts_history_does_not_change_anothers_recommendation(client, accounts):
    owner, other = accounts
    yesterday = new_record(client, owner, "어제")
    first = recommend(client, owner, yesterday, emotion="좋음").json()["songs"]
    with closing(db.connect()) as con, con:
        con.execute("UPDATE tb_record SET record_date = date(record_date, '-1 days') WHERE record_id = ?", (yesterday,))
    seen = {song["song_id"] for song in first}

    def today_songs(headers):
        record_id = new_record(client, headers, "오늘")
        response = recommend(client, headers, record_id, emotion="좋음")
        return {song["song_id"] for song in response.json()["songs"]}

    assert today_songs(other) == seen
    assert today_songs(owner).isdisjoint(seen)
