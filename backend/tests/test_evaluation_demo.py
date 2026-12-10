from contextlib import closing

from conftest import sign_in
from fastapi.testclient import TestClient

from app.db import connect, init_db
from app.evaluation_demo import create_app
from app.main import app as api_app


def test_evaluation_serves_the_full_app_and_only_approved_audio(monkeypatch, tmp_path):
    monkeypatch.setenv("MOODWAVE_DB_PATH", str(tmp_path / "evaluation.db"))
    monkeypatch.setenv("MOODWAVE_AUDIO_DIR", str(tmp_path))
    init_db()
    with closing(connect()) as con, con:
        con.executemany(
            "INSERT INTO tb_audio (audio_id, title, artist, relative_path, is_public_demo) VALUES (?, ?, ?, ?, ?)",
            [("custom_001", "Approved", "Artist", "demo.mp3", 1),
             ("custom_002", "Private", "Artist", "private.mp3", 0)],
        )
    (tmp_path / "demo.mp3").write_bytes(b"approved audio")
    (tmp_path / "private.mp3").write_bytes(b"private audio")

    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "assets" / "app.js").write_text("// app", encoding="utf-8")
    (dist / "audio").mkdir()
    (dist / "audio" / "sample.wav").write_bytes(b"sample")
    (dist / "index.html").write_text("Full evaluation", encoding="utf-8")
    (dist / "icon.svg").write_text("<svg/>", encoding="utf-8")
    (dist / "images").mkdir()
    (dist / "images" / "lp.webp").write_bytes(b"webp")
    (dist / "favicon-32.png").write_bytes(b"png")
    (dist / "manifest.webmanifest").write_text('{"name": "MoodWave"}', encoding="utf-8")
    (dist / "server-config.json").write_text("private", encoding="utf-8")

    with TestClient(create_app(dist), base_url="http://127.0.0.1", client=("127.0.0.1", 5000)) as client:
        assert client.get("/").text == "Full evaluation"
        assert client.get("/assets/app.js").status_code == 200
        assert client.get("/audio/sample.wav").status_code == 200
        assert client.get("/images/lp.webp").content == b"webp"
        assert client.get("/favicon-32.png").content == b"png"
        manifest = client.get("/manifest.webmanifest")
        assert manifest.status_code == 200
        assert manifest.headers["content-type"] == "application/manifest+json"
        assert manifest.json() == {"name": "MoodWave"}
        assert client.get("/server-config.json").status_code == 404
        assert client.get("/openapi.json").status_code == 404
        assert client.get("/api/audio").status_code == 401
        assert client.get("/api/audio/custom_001").status_code == 401
        account = client.post("/api/auth/signup", json={"login_id": "external01", "password": "evaluation-test-password"})
        assert account.status_code == 201, account.text
        token = account.json()["token"]
        headers = {"Authorization": "Basic test", "X-MoodWave-Session": token}
        tracks = client.get("/api/audio", headers=headers).json()["tracks"]
        assert [track["audio_id"] for track in tracks] == ["custom_001"]
        # ngrok 기본 인증은 브라우저가 붙이고, 음원 로그인은 주소의 서명으로 확인
        signed = tracks[0]["audio_url"].replace("custom_001", "custom_002")
        assert client.get(signed).status_code == 403
        clip = client.get(tracks[0]["audio_url"], headers={"Range": "bytes=0-3", "Authorization": "Basic test"})
        assert clip.status_code == 206 and clip.content == b"appr"
        assert client.get("/api/me", headers=headers).json() == {"login_id": "external01", "taste_offered": False, "pet": "dog"}
        assert client.get("/api/me", headers={"Authorization": "Basic test"}).status_code == 401
        assert client.post("/api/auth/logout", headers=headers).status_code == 204
        assert client.get("/api/me", headers=headers).status_code == 401

    local = TestClient(api_app, base_url="http://127.0.0.1", client=("127.0.0.1", 5000))
    local.headers.update(sign_in(local, "local01"))
    assert len(local.get("/api/audio").json()["tracks"]) == 2
