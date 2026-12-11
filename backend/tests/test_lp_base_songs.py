"""감정별 LP 대표곡(기본곡) 등록: 목록 파일 그대로 4감정 10곡씩, 새긴 곡은 그대로, 점수 없는 곡은 추천에 안 씀."""

import json
import random
from contextlib import closing
from hashlib import sha256

import pytest
import test_login
from ai.agent.rules import TEMPLATES
from ai.agent.service import _song_for_claude
from conftest import sign_in
from fastapi.testclient import TestClient
from test_login import emotion_lp, engrave, recommend_for_lp

from app import db, lp_base_songs, main, recommender
from app.lp_base_songs import (
    CATALOG,
    EMOTIONS,
    UNSCORED,
    load_base_songs,
    register_base_songs,
)

# 로그인 시험의 임시 DB 클라이언트(픽스처)를 함께 씁니다.
client = test_login.client


def test_catalog_has_ten_distinct_songs_for_each_emotion():
    songs = load_base_songs()
    assert list(songs) == list(EMOTIONS)
    ids = [item["song_id"] for items in songs.values() for item in items]
    assert len(ids) == 40 == len(set(ids))
    assert all(song_id.startswith("custom_") for song_id in ids)


@pytest.mark.parametrize("change", [
    lambda data: data.pop("예민함"),
    lambda data: data["좋음"].pop(),
    lambda data: data["좋음"].__setitem__(1, dict(data["좋음"][0])),
    lambda data: data["무난함"][0].__setitem__("title", ""),
    lambda data: data["가라앉음"].__setitem__(0, "custom_001"),
])
def test_broken_catalog_is_rejected_and_keeps_the_current_lp(client, tmp_path, change):
    assert register_base_songs()
    data = json.loads(CATALOG.read_text(encoding="utf-8"))
    change(data)
    broken = tmp_path / "broken.json"
    broken.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    assert register_base_songs(broken) is False  # 서버는 켜지고 경고만
    with closing(db.connect()) as con:
        assert con.execute("SELECT count(*) FROM tb_lp_base_song").fetchone()[0] == 40


def test_base_songs_fill_every_emotion_lp_play_and_yield_to_engraved_songs(client, monkeypatch, tmp_path):
    music = tmp_path / "music"
    music.mkdir()
    (music / "numb.mp3").write_bytes(b"numb audio")
    monkeypatch.setenv("MOODWAVE_AUDIO_DIR", str(music))
    with closing(db.connect()) as con, con:
        # 분노·불안 폴더 곡처럼 분류 결과 없이 음원만 등록된 곡
        con.execute(
            """INSERT INTO tb_audio (audio_id, title, artist, relative_path, is_public_demo, audio_sha256)
               VALUES ('custom_175', 'Numb', 'Linkin Park', 'numb.mp3', 1, ?)""",
            (sha256(b"numb audio").hexdigest(),),
        )
        # 분류표로 이미 곡 정보가 있는 곡은 그 제목을 그대로 씀
        db.ensure_song(con, "custom_114", 0.9, 0.8)
        con.execute("UPDATE tb_song SET title = '분류표 제목' WHERE song_id = 'custom_114'")

    assert register_base_songs()
    assert register_base_songs()  # 서버를 다시 켜도 같은 결과
    owner = sign_in(client, "eval01")
    catalog = load_base_songs()
    for emotion in EMOTIONS:
        lp = emotion_lp(client, owner, emotion)
        assert lp["base_ready"] is True
        assert [song["slot"] for song in lp["songs"]] == list(range(1, 11))
        assert [song["song_id"] for song in lp["songs"]] == [item["song_id"] for item in catalog[emotion]]
        assert {song["source"] for song in lp["songs"]} == {"base"}
    good = emotion_lp(client, owner, "좋음")["songs"]
    assert good[0]["title"] == "분류표 제목"
    assert good[1]["title"] == "붉은 노을" and good[1]["artist"] == "BIGBANG"

    # 분류 결과가 없는 등록곡도 서명 주소로 재생, 음원이 없는 곡은 재생 주소 없음
    tense = emotion_lp(client, owner, "예민함")["songs"]
    assert tense[0]["audio_url"].startswith("/api/audio/custom_175?u=")
    assert client.get(tense[0]["audio_url"]).content == b"numb audio"
    assert all(song["audio_url"] is None for song in tense[1:])

    with closing(db.connect()) as con:
        labels = dict(con.execute("SELECT song_id, label_type FROM tb_song WHERE song_id IN ('custom_175', 'custom_114')"))
    assert labels == {"custom_175": UNSCORED, "custom_114": None}
    # 점수 없이 넣은 곡은 추천 후보(분류 결과가 있는 곡)에 들어가지 않음
    monkeypatch.setenv("MOODWAVE_RECOMMEND_SCOPE", "CUSTOM")
    with pytest.raises(recommender.ScoreDataError):
        recommender.load_recommendation_candidates()
    monkeypatch.setenv("MOODWAVE_RECOMMEND_SCOPE", "DEAM")

    # 회원이 새긴 곡은 1번 자리부터 대표곡을 대신하고, 다시 등록해도 남음
    record_id, version = recommend_for_lp(client, monkeypatch, owner, "예민함", ["deam_200", "deam_201", "deam_202"])
    assert engrave(client, owner, record_id, version, [1]).status_code == 200
    assert register_base_songs()
    songs = emotion_lp(client, owner, "예민함")["songs"]
    assert (songs[0]["song_id"], songs[0]["source"]) == ("deam_200", "engraved")
    assert [song["song_id"] for song in songs[1:]] == [item["song_id"] for item in catalog["예민함"][1:]]
    other = sign_in(client, "eval02")
    assert emotion_lp(client, other, "예민함")["songs"][0]["song_id"] == "custom_175"  # 다른 회원은 대표곡 그대로


def test_server_start_registers_base_songs(monkeypatch, tmp_path):
    """서버가 켜질 때(lifespan) 대표곡을 등록하는지. 다른 시험은 이 등록을 꺼 두므로 여기서 다시 켭니다."""
    monkeypatch.setattr(main, "register_base_songs", lp_base_songs.register_base_songs)
    monkeypatch.setenv("MOODWAVE_DB_PATH", str(tmp_path / "start.db"))
    with TestClient(main.app), closing(db.connect()) as con:
        rows = con.execute("SELECT emotion, count(*) FROM tb_lp_base_song GROUP BY emotion").fetchall()
    assert {row[0]: row[1] for row in rows} == dict.fromkeys(EMOTIONS, 10)


def test_tense_recommends_random_listed_songs_and_engraves_them(client, monkeypatch, tmp_path):
    """예민함은 random_songs.json 곡 중 무작위 3곡. 곡 정보를 채우고, 새기면 예민함 LP에 들어감.

    시연 PC처럼 음원이 하위 폴더 없이 한곳에 있어도 곡 ID로 고릅니다. 목록에 없는 곡(custom_114)은 고르지 않습니다.
    """
    music = tmp_path / "music"
    music.mkdir()
    with closing(db.connect()) as con, con:
        for number in (*range(151, 156), 114):
            data = f"song {number}".encode()
            (music / f"{number}.mp3").write_bytes(data)
            con.execute(
                """INSERT INTO tb_audio (audio_id, title, artist, relative_path, is_public_demo, audio_sha256)
                   VALUES (?, ?, '가수', ?, 1, ?)""",
                (f"custom_{number}", f"곡 {number}", f"{number}.mp3", sha256(data).hexdigest()),
            )
    monkeypatch.setenv("MOODWAVE_AUDIO_DIR", str(music))
    monkeypatch.setattr(main, "RECOMMEND_RNG", random.Random(1))
    owner = sign_in(client, "eval01")

    record_id = test_login.start_record(client, owner, "예민한 날")
    response = client.post("/api/recommendations", headers=owner, json={
        "record_id": record_id,
        "draft_version": test_login.draft_version(client, record_id, owner),
        "confirmed_emotion": "예민함",
    })
    assert response.status_code == 200
    songs = response.json()["songs"]
    ids = [song["song_id"] for song in songs]
    assert len(set(ids)) == 3 and all(song_id in {f"custom_{n}" for n in range(151, 156)} for song_id in ids)
    assert all(song["audio_url"] for song in songs)
    # 취향 쪽(진정·발산)의 흐름 이름 대신 무작위 추천 이름, 이유도 그 이름의 문장
    assert [song["step"] for song in songs] == list(recommender.RANDOM_STEPS)
    reasons = client.post(f"/api/records/{record_id}/reasons", headers=owner)
    assert reasons.status_code == 200
    assert [reason["text"] for reason in reasons.json()["reasons"]] == [
        TEMPLATES[("예민함", step)] for step in recommender.RANDOM_STEPS
    ]
    # 에이전트에는 점수 없는 곡이라고 알리고(scored=False), Claude에게 보내는 밝기·에너지는 null
    sent = []
    monkeypatch.setattr(main.reasons, "agent_ready", lambda: True)
    monkeypatch.setattr(main.reasons, "write_reasons", lambda facts: sent.append(facts) or {"texts": None})
    assert client.post(f"/api/records/{record_id}/reasons", headers=owner).status_code == 200
    assert [song["scored"] for song in sent[0]["songs"]] == [False] * 3
    assert {(song["brightness"], song["energy"]) for song in map(_song_for_claude, sent[0]["songs"])} == {(None, None)}
    with closing(db.connect()) as con:
        rows = con.execute(
            f"SELECT song_id, title, label_type FROM tb_song WHERE song_id IN ({', '.join('?' * 3)})", ids,
        ).fetchall()
    assert {row["title"] for row in rows} == {f"곡 {song_id[-3:]}" for song_id in ids}
    assert {row["label_type"] for row in rows} == {UNSCORED}

    version = response.json()["draft_version"]
    for order in (1, 2, 3):
        assert client.patch(f"/api/records/{record_id}/songs/{order}", headers=owner, json={
            "draft_version": version, "is_liked": True,
        }).status_code == 200
    assert engrave(client, owner, record_id, version, [1, 2, 3]).status_code == 200
    engraved = [song for song in emotion_lp(client, owner, "예민함")["songs"] if song["source"] == "engraved"]
    assert sorted(song["song_id"] for song in engraved) == sorted(ids)


def test_random_folder_pick_avoids_recent_songs_until_needed():
    candidates = [recommender.ScoredSong(f"custom_{n}", "CUSTOM", 0.5, 0.5, "tense") for n in range(151, 155)]
    recent = {"custom_151", "custom_152"}
    picked = [song.song_id for song in recommender.recommend_random("예민함", recent, candidates=candidates)]
    assert len(set(picked)) == 3
    assert {"custom_153", "custom_154"} <= set(picked)
    with pytest.raises(recommender.ScoreDataError):
        recommender.recommend_random("예민함", candidates=candidates[:2])


def test_tense_without_folder_songs_falls_back_to_scores_with_a_warning(client, monkeypatch, caplog):
    owner = sign_in(client, "eval01")
    with caplog.at_level("WARNING", logger="moodwave"):
        record_id, _ = recommend_for_lp(client, monkeypatch, owner, "예민함", ["deam_200", "deam_201", "deam_202"])
    assert record_id
    assert any("점수 추천으로 대신합니다" in message for message in caplog.messages)


def test_random_song_list_covers_the_tense_folder_and_its_lp():
    ids = recommender.load_random_song_ids("예민함")
    assert ids == [f"custom_{number}" for number in range(151, 197)]  # 분노·불안 폴더 46곡
    assert {item["song_id"] for item in load_base_songs()["예민함"]} <= set(ids)  # 대표곡도 같은 분위기


def test_broken_random_song_list_falls_back_to_scores_with_a_warning(client, monkeypatch, tmp_path, caplog):
    broken = tmp_path / "random_songs.json"
    broken.write_text('{"예민함": "목록 아님"}', encoding="utf-8")
    monkeypatch.setattr(recommender, "RANDOM_SONGS", broken)
    owner = sign_in(client, "eval01")
    with caplog.at_level("WARNING", logger="moodwave"):
        recommend_for_lp(client, monkeypatch, owner, "예민함", ["deam_200", "deam_201", "deam_202"])
    assert any("random_songs.json에서 예민함 곡 목록을 읽지 못했습니다" in message for message in caplog.messages)
