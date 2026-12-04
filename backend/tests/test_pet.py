"""내역 달력 캐릭터: 계정에 저장해 다른 기기(다른 로그인)에서도 같은 캐릭터가 보여야 합니다."""

import sqlite3
from contextlib import closing

import pytest
import test_login
from conftest import TEST_PASSWORD, bearer, sign_in

from app import db

# 로그인 시험의 임시 DB 클라이언트(픽스처)를 함께 씁니다.
client = test_login.client


def pet_of(client, headers):
    response = client.get("/api/me", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()["pet"]


def test_pet_starts_as_dog_and_follows_the_account_to_another_device(client):
    owner = sign_in(client, "eval01")
    other = sign_in(client, "eval02")
    assert pet_of(client, owner) == "dog"

    saved = client.put("/api/me/pet", headers=owner, json={"pet": "hamster"})
    assert saved.status_code == 200
    assert saved.json() == {"pet": "hamster"}
    assert saved.headers["Cache-Control"] == "no-store"
    assert pet_of(client, owner) == "hamster"

    # 다른 기기에서 다시 로그인해도 같은 캐릭터
    login = client.post("/api/auth/login", json={"login_id": "eval01", "password": TEST_PASSWORD})
    assert pet_of(client, bearer(login.json()["token"])) == "hamster"
    # 다른 계정은 그대로
    assert pet_of(client, other) == "dog"


def test_pet_rejects_unknown_values_and_needs_login(client):
    owner = sign_in(client, "eval01")
    assert client.put("/api/me/pet", json={"pet": "cat"}).status_code == 401
    for body in ({"pet": "rabbit"}, {"pet": ""}, {}, {"pet": "cat", "extra": 1}):
        assert client.put("/api/me/pet", headers=owner, json=body).status_code == 422
    assert pet_of(client, owner) == "dog"
    # DB도 정해진 값만 받음
    with closing(db.connect()) as con, pytest.raises(sqlite3.IntegrityError):
        con.execute("UPDATE tb_user SET pet = 'rabbit'")

