"""12/7 평가 설문 저장 시험."""

from contextlib import closing
from pathlib import Path

import pytest
from conftest import sign_in
from fastapi.testclient import TestClient

from app import auth, db, main

ANSWERS = {
    "record_method": "녹음",
    "emotion_match": 4,
    "taste_fit": 5,
    "direction_fit": 3,
    "reason_fit": 4,
    "mood_change": 2,
    "comment": "녹음 결과가 빨리 나와서 좋았어요.",
}


@pytest.fixture
def client(monkeypatch, tmp_path):
    monkeypatch.setattr(auth, "_attempts", auth.OrderedDict())
    monkeypatch.setattr(auth, "_blocked_logins", auth.OrderedDict())
    monkeypatch.setenv("MOODWAVE_DB_PATH", str(tmp_path / "survey.db"))
    monkeypatch.setenv("MOODWAVE_SCORES_CSV", str(Path(__file__).parent / "fixtures" / "sample_song_scores.csv"))
    with TestClient(main.app) as test_client:
        yield test_client


def test_survey_is_null_then_saved_and_overwritten(client):
    headers = sign_in(client, "eval01")
    before = client.get("/api/me/survey", headers=headers)
    assert before.status_code == 200 and before.json() is None
    assert before.headers["cache-control"] == "no-store"

    saved = client.put("/api/me/survey", headers=headers, json=ANSWERS)
    assert saved.status_code == 200, saved.text
    body = saved.json()
    assert {key: body[key] for key in ANSWERS} == ANSWERS and body["submitted_at"].endswith("Z")
    assert client.get("/api/me/survey", headers=headers).json() == body

    again = client.put("/api/me/survey", headers=headers, json={**ANSWERS, "direction_fit": 5})
    assert again.json()["direction_fit"] == 5
    with closing(db.connect()) as con:
        assert con.execute("SELECT COUNT(*) FROM tb_survey").fetchone()[0] == 1


def test_optional_answers_default_to_null(client):
    headers = sign_in(client, "eval01")
    required = {key: ANSWERS[key] for key in ("record_method", "emotion_match", "direction_fit", "reason_fit")}
    body = client.put("/api/me/survey", headers=headers, json=required).json()
    assert body["taste_fit"] is None and body["mood_change"] is None and body["comment"] is None


def test_survey_is_per_account_and_needs_login(client):
    client.put("/api/me/survey", headers=sign_in(client, "eval01"), json=ANSWERS)
    assert client.get("/api/me/survey", headers=sign_in(client, "eval02")).json() is None
    assert client.get("/api/me/survey").status_code == 401
    assert client.put("/api/me/survey", json=ANSWERS).status_code == 401
    # 분석은 평가용 아이디(tb_user.email)로 묶음 (로그인 설계 5.3절)
    with closing(db.connect()) as con:
        row = con.execute(
            "SELECT u.email, s.reason_fit FROM tb_survey AS s JOIN tb_user AS u ON u.user_id = s.user_id"
        ).fetchone()
    assert (row["email"], row["reason_fit"]) == ("eval01", 4)


@pytest.mark.parametrize("change", [
    {"emotion_match": 0}, {"emotion_match": 6}, {"reason_fit": "3"}, {"direction_fit": True},
    {"taste_fit": 3.5}, {"record_method": "사진"}, {"comment": "가" * 501}, {"extra": 1},
])
def test_invalid_survey_is_422_and_not_saved(client, change):
    headers = sign_in(client, "eval01")
    assert client.put("/api/me/survey", headers=headers, json={**ANSWERS, **change}).status_code == 422
    assert client.get("/api/me/survey", headers=headers).json() is None


def test_missing_required_answer_is_422(client):
    headers = sign_in(client, "eval01")
    answers = {key: value for key, value in ANSWERS.items() if key != "reason_fit"}
    assert client.put("/api/me/survey", headers=headers, json=answers).status_code == 422
