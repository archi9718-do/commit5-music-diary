"""위험 표현 글은 서버가 저장하기 전에 막는 시험 (화면의 109 안내와 저장 동작을 맞춤, 건호 리뷰 12/2)."""

import pytest
from conftest import draft_version, signed_in_client
from test_analyze import FakeEmotionService, count_records
from test_voice import FakeSttService, post_voice

from app import main

RISK = "요즘 너무 힘들어서 살고 싶지 않다는 생각이 들어."


@pytest.fixture(autouse=True)
def isolated_env(monkeypatch, tmp_path):
    monkeypatch.setenv("MOODWAVE_DB_PATH", str(tmp_path / "risk_test.db"))
    monkeypatch.setattr(main, "emotion_service", FakeEmotionService())


def assert_risk(response):
    assert response.status_code == 422, response.text
    assert response.json()["detail"]["code"] == "risk_text"


def test_voice_with_risk_transcript_saves_nothing(monkeypatch):
    monkeypatch.setattr(main, "stt_service", FakeSttService(text=RISK))
    with signed_in_client(main.app) as client:
        assert_risk(post_voice(client))
        assert count_records() == 0


@pytest.mark.parametrize("path", ["/api/records/analyze", "/api/records"])
def test_text_with_risk_saves_nothing(path):
    with signed_in_client(main.app) as client:
        assert_risk(client.post(path, json={"text": RISK}))
        assert count_records() == 0


def test_emotion_result_with_risk_text_does_not_overwrite(monkeypatch):
    with signed_in_client(main.app) as client:
        record = client.post("/api/records", json={"text": "오늘 좀 지쳤어"}).json()
        result = {"record_id": record["record_id"], "draft_version": draft_version(client, record["record_id"]),
                  "text": RISK, "probs": {"좋음": 0.1, "무난함": 0.1, "가라앉음": 0.7, "예민함": 0.1},
                  "emotion": "가라앉음", "confidence": "높음"}
        assert_risk(client.post("/api/emotions", json=result))
        assert client.get(f"/api/records/{record['record_id']}/lp").json()["text"] == "오늘 좀 지쳤어"
