"""취향 검사 권유를 계정당 한 번만 보이게 하는 표시 시험."""

from pathlib import Path

import pytest
from conftest import sign_in
from fastapi.testclient import TestClient

from app import auth, main


@pytest.fixture
def client(monkeypatch, tmp_path):
    monkeypatch.setattr(auth, "_attempts", auth.OrderedDict())
    monkeypatch.setattr(auth, "_blocked_logins", auth.OrderedDict())
    monkeypatch.setenv("MOODWAVE_DB_PATH", str(tmp_path / "offer.db"))
    monkeypatch.setenv("MOODWAVE_SCORES_CSV", str(Path(__file__).parent / "fixtures" / "sample_song_scores.csv"))
    with TestClient(main.app) as test_client:
        yield test_client


def test_offer_flag_is_saved_once_per_account(client):
    first, second = sign_in(client, "eval01"), sign_in(client, "eval02")
    assert client.get("/api/me", headers=first).json()["taste_offered"] is False
    for _ in range(2):  # 다시 보내도 그대로 (재시도 안전)
        response = client.post("/api/me/taste-offer", headers=first)
        assert response.status_code == 204 and response.content == b""
    assert client.get("/api/me", headers=first).json()["taste_offered"] is True
    assert client.get("/api/me", headers=second).json()["taste_offered"] is False
    # 다시 로그인해도 남음 (로그아웃 때 지워지는 브라우저 표시와 다름)
    assert client.get("/api/me", headers=sign_in(client, "eval01")).json()["taste_offered"] is True


def test_offer_flag_needs_login(client):
    assert client.post("/api/me/taste-offer").status_code == 401
