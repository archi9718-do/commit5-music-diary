"""미니홈피 시험: 기록 보상 지급, 사용자별 방 배치 저장, 아이템 등록 실패 시 동작."""

from pathlib import Path

import test_login
from conftest import sign_in
from fastapi.testclient import TestClient
from test_login import engrave, recommend_for_lp

from app import auth, db, main, minihome

# 로그인 시험의 임시 DB 클라이언트(픽스처)와 기록·LP 저장 도우미를 함께 씁니다.
client = test_login.client


def test_minihome_rewards_only_once_per_finalized_record_day(client, monkeypatch):
    excluded_keys = {
        "snowman", "cherry-tree", "surf-set", "beach-chair", "pinwheel", "maple-leaves",
        "snow-lantern", "ski-set", "picnic-basket", "lemonade-cart",
        "washing-machine", "laundry-basket", "upright-vacuum", "sewing-machine", "clawfoot-tub",
        "vanity-sink", "towel-rack", "bath-scale", "soap-pump",
        "espresso-machine", "electric-kettle", "bread-toaster", "stand-mixer", "mini-fridge", "kitchen-hutch",
        "pet-bed",
    }
    available_counts = []

    def choose_indoor(choices):
        assert excluded_keys.isdisjoint(minihome.ITEM_KEYS[item_id] for item_id in choices)
        assert minihome.ITEM_IDS["calico-cat"] in choices
        available_counts.append(len(choices))
        return choices[0]

    monkeypatch.setattr(minihome.REWARD_RNG, "choice", choose_indoor)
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
    assert first[0]["name"]  # 보상 안내에 쓰는 한글 이름
    assert "user_id" not in client.get(url, headers=owner).json()  # 내부 사용자 번호는 보내지 않음
    assert engrave(client, owner, record_id, version, [1]).status_code == 200
    assert rewards(owner) == first
    assert rewards(other) == []

    monkeypatch.setattr(db, "today_kst", lambda: "2026-12-02")
    record_id, version = recommend_for_lp(client, monkeypatch, owner, "좋음", songs)
    assert engrave(client, owner, record_id, version, [1]).status_code == 200
    second = rewards(owner)
    assert [reward["date"] for reward in second] == ["2026-12-02", "2026-12-01"]
    assert len({reward["itemId"] for reward in second}) == 2
    assert available_counts == [120, 119]

    # 방 기록 목록: 저장한 기록이 있는 달과 기록 수만, 내 것만 돌려줌
    months = "/api/me/minihome/record-months"
    assert client.get(months).status_code == 401
    assert client.get(months, headers=owner).json() == {"months": [{"month": "2026-12", "count": 2}]}
    assert client.get(months, headers=other).json() == {"months": []}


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
    # 좌우반전은 참·거짓만 받고, 기본값(반전 안 함)은 응답에서 뺍니다. 크기·회전은 더 이상 받지 않습니다.
    for value in (1, "true", None):
        placement = {**room["placements"][0], "flipped": value}
        assert client.put(url, headers=owner, json={**room, "placements": [placement]}).status_code == 422
    for removed in ({"rotation": 0}, {"size": 100}):
        placement = {**room["placements"][0], **removed}
        assert client.put(url, headers=owner, json={**room, "placements": [placement]}).status_code == 422
    flipped = {**room, "placements": [{**room["placements"][0], "flipped": True}]}
    assert client.put(url, headers=owner, json=flipped).json() == {"month": "2026-12", **flipped}
    assert client.get("/api/me/minihome", headers=owner).json()["rooms"] == [{"month": "2026-12", **flipped}]
    unflipped = {**room, "placements": [{**room["placements"][0], "flipped": False}]}
    assert client.put(url, headers=owner, json=unflipped).json() == saved.json()
    # 가구 방향(정수 0~3)과 앞뒤 순서(정수 -1000~1000)는 저장·다시 불러오기 후에도 그대로이고, 기본값(0)은 응답에서 뺍니다.
    for key, bad in (("direction", -1), ("direction", 4), ("direction", 1.5), ("direction", "1"),
                     ("layer", 1001), ("layer", -1001), ("layer", 2.5), ("layer", "3")):
        placement = {**room["placements"][0], key: bad}
        assert client.put(url, headers=owner, json={**room, "placements": [placement]}).status_code == 422
    styled = {**room, "placements": [{**room["placements"][0], "flipped": True, "direction": 2, "layer": -3}]}
    assert client.put(url, headers=owner, json=styled).json() == {"month": "2026-12", **styled}
    assert client.get("/api/me/minihome", headers=owner).json()["rooms"] == [{"month": "2026-12", **styled}]
    defaults = {**room, "placements": [{**room["placements"][0], "direction": 0, "layer": 0}]}
    assert client.put(url, headers=owner, json=defaults).json() == saved.json()
    assert client.put(url, headers=owner, json=room).json() == saved.json()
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
