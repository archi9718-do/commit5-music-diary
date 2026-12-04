"""모델로 분류한 등록 음원의 저장·추천·재생 회귀 검증."""

import csv
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from hashlib import sha256
from os import utime
from pathlib import Path

import pytest
from conftest import draft_version, sign_in
from fastapi.testclient import TestClient

from app import db, main
from app.import_audio import import_audio
from app.import_song_scores import import_song_scores
from app.recommender import ScoreDataError, load_recommendation_candidates


def write_classified_audio(tmp_path, *, folder="기쁨"):
    roster = tmp_path / "audio.csv"
    predictions = tmp_path / "predictions.csv"
    with roster.open("w", encoding="utf-8", newline="") as audio_stream, predictions.open(
        "w", encoding="utf-8", newline="",
    ) as score_stream:
        audio = csv.writer(audio_stream)
        audio.writerow(("song_id", "title", "artist", "filename", "is_public_demo"))
        scores = csv.writer(score_stream)
        scores.writerow(("song_id", "source_folder", "emotion", "valence", "arousal", "model", "audio_sha256"))
        for index, (emotion, valence, arousal) in enumerate(
            (("happy", .9, .8), ("calm", .8, .49), ("happy", .86, .83), ("sad", .3, .35), ("happy", .84, .84)),
            1,
        ):
            song_id = f"custom_{index:03d}"
            content = f"test audio {index}".encode()
            filename = f"{song_id}.mp3"
            (tmp_path / filename).write_bytes(content)
            audio.writerow((song_id, song_id, "Artist", filename, int(index != 5)))
            scores.writerow((song_id, folder, emotion, valence, arousal, "model-v1", sha256(content).hexdigest()))
    assert import_audio(roster, tmp_path) == 5
    return predictions


def test_registered_audio_uses_saved_taste_and_keeps_playback_permissions(monkeypatch, tmp_path):
    monkeypatch.setenv("MOODWAVE_DB_PATH", str(tmp_path / "classified.db"))
    monkeypatch.setenv("MOODWAVE_AUDIO_DIR", str(tmp_path))
    monkeypatch.delenv("MOODWAVE_RECOMMEND_SCOPE", raising=False)
    monkeypatch.setenv("MOODWAVE_SCORES_CSV", str(tmp_path / "unused-legacy-scores.csv"))
    predictions = write_classified_audio(tmp_path)
    assert import_song_scores(predictions, tmp_path) == 5
    assert import_song_scores(predictions, tmp_path) == 5

    client = TestClient(main.app, base_url="http://127.0.0.1", client=("127.0.0.1", 10000))
    headers = sign_in(client, "eval01")
    assert client.put("/api/me/taste", headers=headers, json={"answers": ["나"] * 12}).status_code == 200
    record_id = client.post("/api/records", headers=headers, json={"text": "오늘 기록"}).json()["record_id"]
    response = client.post("/api/recommendations", headers=headers, json={
        "record_id": record_id, "draft_version": draft_version(client, record_id, headers),
        "confirmed_emotion": "좋음",
    })
    assert response.status_code == 200, response.text
    data = response.json()
    assert [song["step"] for song in data["songs"]] == ["맞추기", "더 신나게", "끌어올리기"]
    assert data["songs"][0]["song_id"] == "custom_001"
    assert "custom_005" in [song["song_id"] for song in data["songs"]]
    assert client.get(data["songs"][0]["audio_url"], headers={"Range": "bytes=0-3"}).status_code == 206

    assert client.post(f"/api/records/{record_id}/engrave", headers=headers, json={
        "draft_version": data["draft_version"], "recommend_orders": [],
    }).status_code == 200
    remote = TestClient(main.app, base_url="http://127.0.0.1", client=("192.0.2.1", 10000))
    record = remote.get("/api/me/records", headers=headers).json()["records"][0]
    assert record["taste_side"] == "증폭"
    assert {song["song_id"]: song["audio_url"] for song in record["songs"]}["custom_005"] is None
    assert remote.get(f"/api/records/{record_id}/lp?view=saved", headers=headers).json()["songs"] == record["songs"]
    response = remote.post("/api/recommendations", headers=headers, json={
        "record_id": record_id, "draft_version": data["draft_version"], "confirmed_emotion": "좋음",
        "taste_side": None,
    })
    assert response.status_code == 200
    assert "custom_005" not in [song["song_id"] for song in response.json()["songs"]]


def test_default_recommendations_do_not_fall_back_to_legacy_scores(monkeypatch, tmp_path):
    monkeypatch.setenv("MOODWAVE_DB_PATH", str(tmp_path / "empty.db"))
    monkeypatch.delenv("MOODWAVE_RECOMMEND_SCOPE", raising=False)
    legacy_scores = Path(__file__).parent / "fixtures" / "sample_song_scores.csv"
    monkeypatch.setenv("MOODWAVE_SCORES_CSV", str(legacy_scores))
    db.init_db()

    with pytest.raises(ScoreDataError, match="3개 미만"):
        load_recommendation_candidates()


def test_legacy_song_migration_keeps_an_existing_lp_reference(monkeypatch, tmp_path):
    monkeypatch.setenv("MOODWAVE_DB_PATH", str(tmp_path / "legacy.db"))
    schema = db.SCHEMA_PATH.read_text(encoding="utf-8").replace(", 'CUSTOM'", "")
    with closing(db.connect()) as con, con:
        con.executescript(schema)
        db.init_audio_catalog(con)
        db.ensure_song(con, "deam_1", 0.5, 0.5)
        con.execute("INSERT INTO tb_lp_base_song VALUES ('좋음', 1, 'deam_1')")
    with ThreadPoolExecutor(max_workers=2) as pool:
        startups = [pool.submit(db.init_db) for _ in range(2)]
        for startup in startups:
            startup.result()
    with closing(db.connect()) as con, con:
        assert con.execute("SELECT song_id FROM tb_lp_base_song").fetchone()[0] == "deam_1"
        db.ensure_song(con, "custom_001", 0.5, 0.5)
        assert con.execute("PRAGMA foreign_key_check").fetchall() == []


def test_changed_mp3_is_unavailable_after_catalog_migration(monkeypatch, tmp_path):
    monkeypatch.setenv("MOODWAVE_DB_PATH", str(tmp_path / "old-catalog.db"))
    monkeypatch.setenv("MOODWAVE_AUDIO_DIR", str(tmp_path))
    monkeypatch.setenv("MOODWAVE_RECOMMEND_SCOPE", "CUSTOM")
    predictions = write_classified_audio(tmp_path)
    assert import_song_scores(predictions, tmp_path) == 5
    with closing(db.connect()) as con, con:
        con.execute("ALTER TABLE tb_audio DROP COLUMN audio_sha256")
    db.init_db()

    client = TestClient(main.app, base_url="http://localhost", client=("127.0.0.1", 10000))
    headers = sign_in(client, "hashcheck")
    draft = client.post("/api/records", headers=headers, json={"text": "오늘 기록"}).json()
    req = {"record_id": draft["record_id"], "draft_version": draft["draft_version"], "confirmed_emotion": "좋음"}
    recommendation = client.post("/api/recommendations", headers=headers, json=req).json()
    assert recommendation["songs"][0]["song_id"] == "custom_001"
    url = recommendation["songs"][0]["audio_url"]
    assert client.get(url, headers={"Range": "bytes=0-3"}).status_code == 206
    lp_path = f"/api/records/{draft['record_id']}"
    assert client.post(f"{lp_path}/engrave", headers=headers, json={
        "draft_version": recommendation["draft_version"], "recommend_orders": [],
    }).status_code == 200

    replacement = b"a different song file"
    (tmp_path / "custom_001.mp3").write_bytes(replacement)
    assert client.get(url).status_code == 404
    assert "custom_001" not in {track["audio_id"] for track in client.get("/api/audio", headers=headers).json()["tracks"]}
    saved_lp = client.get(f"{lp_path}/lp?view=saved", headers=headers).json()
    assert saved_lp["songs"][0]["audio_url"] is None

    with predictions.open(encoding="utf-8", newline="") as stream:
        reader = csv.DictReader(stream)
        first = next(reader)
    first["audio_sha256"] = sha256(replacement).hexdigest()
    with predictions.open("w", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=reader.fieldnames)
        writer.writeheader()
        writer.writerow(first)
    with pytest.raises(ValueError, match="같은 MP3만 등록"):
        import_song_scores(predictions, tmp_path)

    req["draft_version"] = recommendation["draft_version"]
    next_recommendation = client.post("/api/recommendations", headers=headers, json=req)
    assert next_recommendation.status_code == 200
    assert "custom_001" not in {song["song_id"] for song in next_recommendation.json()["songs"]}


def test_same_metadata_replacement_is_rejected_outside_the_catalog(monkeypatch, tmp_path):
    monkeypatch.setenv("MOODWAVE_DB_PATH", str(tmp_path / "catalog.db"))
    monkeypatch.setenv("MOODWAVE_AUDIO_DIR", str(tmp_path))
    monkeypatch.setenv("MOODWAVE_RECOMMEND_SCOPE", "CUSTOM")
    predictions = write_classified_audio(tmp_path)
    assert import_song_scores(predictions, tmp_path) == 5

    client = TestClient(main.app, base_url="http://localhost", client=("127.0.0.1", 10000))
    headers = sign_in(client, "samehash")
    record = client.post("/api/records", headers=headers, json={"text": "오늘 기록"}).json()
    request = {
        "record_id": record["record_id"], "draft_version": record["draft_version"], "confirmed_emotion": "좋음",
    }
    recommendation = client.post("/api/recommendations", headers=headers, json=request)
    assert recommendation.status_code == 200, recommendation.text
    first_song = recommendation.json()["songs"][0]
    assert first_song["song_id"] == "custom_001"
    url = first_song["audio_url"]
    assert client.get(url, headers={"Range": "bytes=0-3"}).content == b"test"
    assert "custom_001" in {track["audio_id"] for track in client.get("/api/audio", headers=headers).json()["tracks"]}

    track_path = tmp_path / "custom_001.mp3"
    original_stat = track_path.stat()
    track_path.write_bytes(b"x" * original_stat.st_size)
    utime(track_path, ns=(original_stat.st_atime_ns, original_stat.st_mtime_ns))
    real_stat = Path.stat

    def stat_with_unchanged_file_identity(path, *args, **kwargs):
        # Windows와 같은 파일 속성 재사용을 다른 OS에서도 재현합니다.
        return original_stat if path == track_path else real_stat(path, *args, **kwargs)

    monkeypatch.setattr(Path, "stat", stat_with_unchanged_file_identity)
    assert "custom_001" in {track["audio_id"] for track in client.get("/api/audio", headers=headers).json()["tracks"]}
    assert client.get(url, headers={"Range": "bytes=0-3"}).status_code == 404
    assert client.head(url).status_code == 404
    with pytest.raises(ValueError, match="같은 MP3만 등록"):
        import_audio(tmp_path / "audio.csv", tmp_path)
    with pytest.raises(ValueError, match="현재 파일이 다릅니다"):
        import_song_scores(predictions, tmp_path)

    request["draft_version"] = recommendation.json()["draft_version"]
    updated = client.post("/api/recommendations", headers=headers, json=request)
    assert updated.status_code == 200, updated.text
    songs = updated.json()["songs"]
    assert len({song["song_id"] for song in songs}) == 3
    assert all(song["song_id"] != "custom_001" for song in songs)
    for song in songs:
        assert client.get(song["audio_url"], headers={"Range": "bytes=0-3"}).status_code == 206


def test_excluded_folder_and_mismatched_file_cannot_be_imported(monkeypatch, tmp_path):
    monkeypatch.setenv("MOODWAVE_DB_PATH", str(tmp_path / "invalid.db"))
    excluded = write_classified_audio(tmp_path, folder="분노, 불안")
    with pytest.raises(ValueError, match="제외 폴더"):
        import_song_scores(excluded, tmp_path)
    predictions = write_classified_audio(tmp_path)
    (tmp_path / "custom_005.mp3").write_bytes(b"changed audio")
    with pytest.raises(ValueError, match="현재 파일이 다릅니다"):
        import_song_scores(predictions, tmp_path)
    with closing(db.connect()) as con:
        assert con.execute("SELECT COUNT(*) FROM tb_song").fetchone()[0] == 0
        assert con.execute("SELECT COUNT(*) FROM tb_registered_song_profile").fetchone()[0] == 0
