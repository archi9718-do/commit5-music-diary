"""모든 시험 공통 설정."""

from contextlib import contextmanager

import pytest
from fastapi.testclient import TestClient

from app import main

TEST_PASSWORD = "moodwave-test-password"


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def draft_version(client: TestClient, record_id: int, headers=None) -> int:
    response = client.get(f"/api/records/{record_id}/lp", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()["draft_version"]


def sign_in(client: TestClient, login_id: str) -> dict[str, str]:
    credentials = {"login_id": login_id, "password": TEST_PASSWORD}
    result = client.post("/api/auth/signup", json=credentials)
    if result.status_code == 409:
        result = client.post("/api/auth/login", json=credentials)
    assert result.status_code in (200, 201), result.text
    return bearer(result.json()["token"])


@contextmanager
def signed_in_client(app):
    with TestClient(app) as client:
        client.headers.update(sign_in(client, "testuser"))
        yield client


@pytest.fixture(autouse=True)
def no_real_stt(monkeypatch):
    """진짜 Whisper를 서버 시작마다 불러오면 시험마다 수 초가 걸려서 기본으로 꺼 둡니다.
    받아쓰기 시험(test_voice.py)은 가짜 함수를 다시 끼워 넣습니다."""
    monkeypatch.setattr(main, "stt_service", None)


@pytest.fixture(autouse=True)
def no_agent_warm_up(monkeypatch):
    """서버 시작마다 Claude API에 연결하지 않도록 꺼 둡니다 (키가 있는 컴퓨터에서도 시험은 네트워크를 안 씀)."""
    from app import reasons

    monkeypatch.setattr(reasons, "agent_warm_up", lambda: None)


@pytest.fixture(autouse=True)
def nearest_song_recommendation(monkeypatch):
    """추천 API는 가까운 곡 중 무작위로 고르지만, 시험은 곡 ID를 비교하므로 가장 가까운 곡을 고르게 합니다.
    무작위 선택 자체는 test_recommender.py가 시드를 고정해 시험합니다."""
    monkeypatch.setattr(main, "RECOMMEND_RNG", None)


@pytest.fixture(autouse=True)
def no_real_voice_emotion(monkeypatch):
    """진짜 목소리 인코더를 서버 시작마다 불러오지 않게 꺼 둡니다. 목소리 시험(test_voice.py)은 가짜를 끼워 넣습니다."""
    monkeypatch.setattr(main, "voice_service", None)


@pytest.fixture(autouse=True)
def no_lp_base_songs(monkeypatch):
    """감정별 LP 시험은 기본곡을 직접 넣으므로 서버 시작 때 대표곡 등록은 꺼 둡니다.
    대표곡 등록 자체는 test_lp_base_songs.py가 시험합니다."""
    monkeypatch.setattr(main, "register_base_songs", lambda: True)
