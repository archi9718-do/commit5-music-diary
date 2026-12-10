from contextlib import closing
from urllib.parse import parse_qs, urlsplit

import pytest
from conftest import sign_in
from fastapi.testclient import TestClient

from app.audio import audio_url
from app.audio_demo import create_app
from app.auth import Session
from app.db import connect, init_db
from app.import_audio import import_audio
from app.main import app


@pytest.fixture
def catalog(monkeypatch, tmp_path):
    root = tmp_path / "music"
    root.mkdir()
    (root / "local.mp3").write_bytes(b"0123456789")
    (root / "demo.mp3").write_bytes(b"demo")
    (tmp_path / "outside.mp3").write_bytes(b"outside")
    monkeypatch.setenv("MOODWAVE_DB_PATH", str(tmp_path / "audio.db"))
    monkeypatch.setenv("MOODWAVE_AUDIO_DIR", str(root))
    init_db()
    with closing(connect()) as con, con:
        con.executemany(
            "INSERT INTO tb_audio (audio_id, title, artist, relative_path, is_public_demo) VALUES (?, ?, ?, ?, ?)",
            [
                ("custom_001", "Local", "Artist", "local.mp3", 0),
                ("custom_002", "Demo", "Artist", "demo.mp3", 1),
                ("custom_003", "Missing", "Artist", "missing.mp3", 1),
                ("custom_004", "Outside", "Artist", "../outside.mp3", 1),
                ("custom_005", "Absolute", "Artist", (root / "local.mp3").as_posix(), 1),
            ],
        )


def test_local_list_and_seek_response(catalog):
    client = TestClient(app, base_url="http://localhost", client=("127.0.0.1", 10000))
    client.headers.update(sign_in(client, "listener01"))
    tracks = client.get("/api/audio").json()["tracks"]
    assert [track["audio_id"] for track in tracks] == ["custom_001", "custom_002"]
    assert set(tracks[0]) == {"audio_id", "title", "artist", "audio_url"}
    url = tracks[0]["audio_url"]
    response = client.get(url, headers={"Range": "bytes=2-5"})
    assert response.status_code == 206
    assert response.headers["Content-Type"] == "audio/mpeg"
    assert response.headers["Content-Range"] == "bytes 2-5/10"
    assert response.content == b"2345"
    assert client.head(url).headers["Content-Length"] == "10"


def test_remote_can_only_stream_approved_existing_mp3_files(catalog):
    client = TestClient(app, base_url="http://localhost", client=("192.168.0.10", 10000))
    headers = sign_in(client, "listener01")
    tracks = client.get("/api/audio", headers=headers).json()["tracks"]
    assert [track["audio_id"] for track in tracks] == ["custom_002"]
    # 원격에서는 승인되지 않은 곡을 맞게 서명된 주소로 요청해도 없는 곡처럼 404
    query = dict(parse_qs(urlsplit(tracks[0]["audio_url"]).query))
    with closing(connect()) as con:
        token_hash = con.execute("SELECT token_hash FROM tb_session").fetchone()[0]
    for track in ("custom_001", "custom_003", "custom_004", "custom_005", "custom_999"):
        url = audio_url(track, Session(int(query["u"][0]), "listener01", token_hash))
        assert client.get(url).status_code == 404
    response = client.get(tracks[0]["audio_url"])
    assert response.status_code == 200
    assert response.content == b"demo"
    local_url = audio_url("custom_001", Session(int(query["u"][0]), "listener01", token_hash))
    assert TestClient(app, client=("127.0.0.1", 10000)).get(local_url).status_code == 404


def test_audio_needs_a_signed_in_listener(catalog):
    """등록 음원은 로그인한 사용자만: 목록은 로그인 필요, 재생은 그 사용자의 살아 있는 세션 서명이 필요."""
    client = TestClient(app, base_url="http://localhost", client=("127.0.0.1", 10000))
    assert client.get("/api/audio").status_code == 401
    assert client.get("/api/audio", headers={"Authorization": "Bearer wrong-token"}).status_code == 401
    assert client.get("/api/audio/custom_002").status_code == 401
    assert client.head("/api/audio/custom_002").status_code == 401

    owner = sign_in(client, "listener01")
    url = client.get("/api/audio", headers=owner).json()["tracks"][1]["audio_url"]
    path, query = url.split("?")
    assert path == "/api/audio/custom_002"
    params = dict(parse_qs(query))
    assert set(params) == {"u", "sig"}
    # 헤더 없이 주소만으로 재생(<audio src>와 같은 조건), 탐색용 Range도 됨
    assert client.get(url).content == b"demo"
    assert client.get(url, headers={"Range": "bytes=1-2"}).content == b"em"
    assert client.head(url).status_code == 200

    # 서명을 다른 곡에 옮기거나, 고치거나, 다른 사용자로 바꾸면 거부
    assert client.get(url.replace("custom_002", "custom_001")).status_code == 403
    assert client.get(f"{path}?u={params['u'][0]}&sig={'0' * 64}").status_code == 403
    other = sign_in(client, "listener02")
    other_id = client.get("/api/audio", headers=other).json()["tracks"][0]["audio_url"].split("u=")[1].split("&")[0]
    assert other_id != params["u"][0]
    assert client.get(f"{path}?u={other_id}&sig={params['sig'][0]}").status_code == 403
    assert client.get(f"{path}?u=abc&sig={params['sig'][0]}").status_code == 422

    # 로그아웃하면 예전 주소는 더 이상 재생되지 않고, 다시 로그인하면 새 주소를 받음
    assert client.post("/api/auth/logout", headers=owner).status_code == 204
    assert client.get(url).status_code == 403
    again = sign_in(client, "listener01")
    new_url = client.get("/api/audio", headers=again).json()["tracks"][1]["audio_url"]
    assert new_url != url
    assert client.get(url).status_code == 403
    assert client.get(new_url).status_code == 200

    # 세션이 만료돼도 거부
    with closing(connect()) as con, con:
        con.execute("UPDATE tb_session SET expires_at = '2000-01-01T00:00:00Z'")
    assert client.get(new_url).status_code == 403


def test_demo_server_only_offers_approved_audio_and_player(catalog, tmp_path):
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "assets" / "test.js").write_text("// js", encoding="utf-8")
    (dist / "index.html").write_text("Audio demo", encoding="utf-8")
    (dist / "server-config.json").write_text("private", encoding="utf-8")
    (dist / "images").mkdir()
    (dist / "images" / "lp.webp").write_bytes(b"webp")
    (dist / "apple-touch-icon.png").write_bytes(b"png")
    (dist / "manifest.webmanifest").write_text('{"name": "MoodWave"}', encoding="utf-8")
    client = TestClient(create_app(dist), base_url="http://localhost", client=("127.0.0.1", 10000))
    assert client.get("/").text == "Audio demo"
    # 로그인 기능이 없는 공개 시연 서버: 승인 음원은 로그인 없이 서명 없는 주소로 들음
    assert client.get("/api/audio").json()["tracks"][0]["audio_url"] == "/api/audio/custom_002"
    assert client.get("/api/audio/custom_002").content == b"demo"
    assert [track["audio_id"] for track in client.get("/api/audio").json()["tracks"]] == ["custom_002"]
    assert client.get("/api/audio/custom_001").status_code == 404
    assert client.get("/api/records/1/lp").status_code == 404
    assert client.get("/docs").status_code == 404
    assert client.get("/assets/test.js").status_code == 200
    assert client.get("/server-config.json").status_code == 404
    assert client.get("/images/lp.webp").content == b"webp"
    assert client.get("/apple-touch-icon.png").content == b"png"
    manifest = client.get("/manifest.webmanifest")
    assert manifest.status_code == 200
    assert manifest.headers["content-type"] == "application/manifest+json"
    assert manifest.json() == {"name": "MoodWave"}
    assert client.get("/images/../server-config.json").status_code == 404


def test_first_start_creates_only_audio_table(monkeypatch, tmp_path):
    monkeypatch.setenv("MOODWAVE_DB_PATH", str(tmp_path / "new.db"))
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text("Audio demo", encoding="utf-8")
    with TestClient(create_app(tmp_path)) as client:
        assert client.get("/api/audio").json() == {"tracks": []}
    with closing(connect()) as con:
        assert [row[0] for row in con.execute("SELECT name FROM sqlite_master WHERE type = 'table'")] == ["tb_audio"]


def test_import_updates_catalog_without_creating_diary_tables(monkeypatch, tmp_path):
    monkeypatch.setenv("MOODWAVE_DB_PATH", str(tmp_path / "new.db"))
    (tmp_path / "song.mp3").write_bytes(b"demo")
    manifest = tmp_path / "tracks.csv"
    header = "song_id,title,artist,filename,is_public_demo\n"
    manifest.write_text(header + "custom_001,Song,Artist,song.mp3,0\n", encoding="utf-8")
    assert import_audio(manifest, tmp_path) == 1
    (tmp_path / "song.mp3").rename(tmp_path / "moved.mp3")
    manifest.write_text(header + "custom_001,Song,Artist,moved.mp3,1\n", encoding="utf-8")
    assert import_audio(manifest, tmp_path) == 1
    with closing(connect()) as con:
        assert [row[0] for row in con.execute("SELECT name FROM sqlite_master WHERE type = 'table'")] == ["tb_audio"]
        assert [tuple(row) for row in con.execute("SELECT relative_path, is_public_demo FROM tb_audio")] == [
            ("moved.mp3", 1),
        ]


def test_import_rejects_reusing_an_audio_id_for_a_different_mp3(monkeypatch, tmp_path):
    monkeypatch.setenv("MOODWAVE_DB_PATH", str(tmp_path / "audio.db"))
    (tmp_path / "original.mp3").write_bytes(b"original")
    (tmp_path / "replacement.mp3").write_bytes(b"different song")
    (tmp_path / "new.mp3").write_bytes(b"new song")
    manifest = tmp_path / "tracks.csv"
    header = "song_id,title,artist,filename,is_public_demo\n"
    manifest.write_text(header + "custom_001,Original,Artist,original.mp3,0\n", encoding="utf-8")
    assert import_audio(manifest, tmp_path) == 1

    manifest.write_text(
        header + "custom_002,New,Artist,new.mp3,1\ncustom_001,Replacement,Artist,replacement.mp3,1\n",
        encoding="utf-8",
    )
    with pytest.raises(ValueError, match="같은 MP3만 등록"):
        import_audio(manifest, tmp_path)
    with closing(connect()) as con:
        assert [tuple(row) for row in con.execute(
            "SELECT audio_id, title, relative_path, is_public_demo FROM tb_audio",
        )] == [("custom_001", "Original", "original.mp3", 0)]

    manifest.write_text(header + "custom_002,Replacement,Artist,replacement.mp3,1\n", encoding="utf-8")
    assert import_audio(manifest, tmp_path) == 1
