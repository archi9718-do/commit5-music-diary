"""v5 DB(tb_record, tb_record_song) 기준 추천곡 반응·LP 새김·하루 1건 덮어쓰기 시험."""

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Barrier, BrokenBarrierError, local

import pytest
from conftest import draft_version, signed_in_client
from fastapi.testclient import TestClient

from app import main
from app.db import connect

FIXTURE = Path(__file__).parent / "fixtures" / "sample_song_scores.csv"


@pytest.fixture(autouse=True)
def isolated_env(monkeypatch, tmp_path):
    """시험마다 새 DB 파일과 시험용 점수표를 씁니다."""
    monkeypatch.setenv("MOODWAVE_DB_PATH", str(tmp_path / "feedback_test.db"))
    monkeypatch.setenv("MOODWAVE_SCORES_CSV", str(FIXTURE))
    monkeypatch.setenv("MOODWAVE_RECOMMEND_SCOPE", "DEAM")


def make_record_with_songs(client: TestClient, emotion: str = "가라앉음") -> int:
    record = client.post("/api/records", json={"text": "오늘 좀 지쳤어"}).json()
    record_id = record["record_id"]
    res = client.post("/api/recommendations", json={
        "record_id": record_id, "draft_version": record["draft_version"], "confirmed_emotion": emotion,
    })
    assert res.status_code == 200
    return record_id


def feedback(client: TestClient, record_id: int, order: int, *, version=None, **body):
    if version is None:
        version = draft_version(client, record_id)
    return client.patch(f"/api/records/{record_id}/songs/{order}", json={"draft_version": version, **body})


def test_concurrent_partial_feedback_keeps_both_updates(monkeypatch):
    original = main._feedback_row
    first_reads = Barrier(2)
    worker = local()

    def delayed_first_read(con, record_id, order):
        row = original(con, record_id, order)
        if not getattr(worker, "read", False):
            worker.read = True
            try:
                first_reads.wait(timeout=0.2)
            except BrokenBarrierError:
                # SQLite가 첫 번째 쓰기를 직렬화하면 두 번째 조회는 그 뒤에 실행됩니다.
                pass
        return row

    with signed_in_client(main.app) as client, ThreadPoolExecutor(max_workers=2) as pool:
        record_id = make_record_with_songs(client)
        monkeypatch.setattr(main, "_feedback_row", delayed_first_read)
        like = pool.submit(feedback, client, record_id, 1, is_liked=True)
        complete = pool.submit(feedback, client, record_id, 1, is_completed=True)
        assert [like.result().status_code, complete.result().status_code] == [200, 200]
        song = client.get(f"/api/records/{record_id}/lp").json()["songs"][0]
        assert song["is_liked"] and song["is_completed"]


def test_like_skip_complete_and_engrave_only_liked_songs():
    with signed_in_client(main.app) as client:
        record_id = make_record_with_songs(client)

        # 1번 곡: 좋아요 / 2번 곡: 끝까지 들음 / 3번 곡: 건너뜀
        res = feedback(client, record_id, 1, is_liked=True)
        assert res.status_code == 200
        assert res.json()["is_liked"] is True
        res = feedback(client, record_id, 1, is_completed=True)
        assert res.json()["is_completed"] is True
        assert res.json()["is_liked"] is True  # 보내지 않은 좋아요 값은 그대로 유지
        assert feedback(client, record_id, 2, is_completed=True).status_code == 200
        assert feedback(client, record_id, 3, is_skipped=True).status_code == 200

        lp = client.get(f"/api/records/{record_id}/lp").json()
        assert [s["recommend_order"] for s in lp["songs"]] == [1, 2, 3]
        assert [s["is_completed"] for s in lp["songs"]] == [True, True, False]
        assert [s["is_skipped"] for s in lp["songs"]] == [False, False, True]
        assert {"song_id", "brightness", "energy", "step", "title", "artist"} <= set(lp["songs"][0])

        # LP 새김: 좋아요 곡(1번)만, 여러 번 불러도 같은 결과
        for _ in range(2):
            engraved = client.post(f"/api/records/{record_id}/engrave", json={"draft_version": lp["draft_version"]})
            assert engraved.status_code == 200
            assert [s["is_engraved"] for s in engraved.json()] == [True, False, False]

        # 좋아요 취소 → 새김도 취소
        res = feedback(client, record_id, 1, is_liked=False)
        assert res.json()["is_engraved"] is False


@pytest.mark.parametrize("emotion", ["좋음", "예민함"])
@pytest.mark.parametrize("orders", [[], [1]])
def test_direct_recommendation_to_lp_keeps_feedback(emotion, orders):
    with signed_in_client(main.app) as client:
        record_id = make_record_with_songs(client, emotion)
        path = f"/api/records/{record_id}"
        version = {"draft_version": draft_version(client, record_id)}
        for order in (1, 2):
            assert feedback(client, record_id, order, is_completed=True).status_code == 200
        for order in (1, 3):
            assert feedback(client, record_id, order, is_liked=True).status_code == 200

        ended = client.post(f"{path}/flow/end", json=version)
        assert ended.status_code == 200
        assert ended.json()["flow_ended_at"] is not None
        assert ended.json()["mood_asked_at"] is None
        # 반응 페이지·새 기분 질문 없이 좋아요 선택을 바로 새깁니다.
        result = client.post(f"{path}/engrave", json={**version, "recommend_orders": orders})
        assert result.status_code == 200
        saved = client.get(f"{path}/lp?view=saved").json()["songs"]
        assert [song["is_liked"] for song in saved] == [True, False, True]
        assert [song["is_completed"] for song in saved] == [True, True, False]
        assert [song["is_engraved"] for song in saved] == [bool(orders), False, False]
        history = client.get("/api/me/records").json()["records"]
        assert len(history) == 1 and history[0]["record_id"] == record_id


def test_engrave_selection_and_record_only():
    with signed_in_client(main.app) as client:
        record_id = make_record_with_songs(client)
        for order in (1, 2):
            assert feedback(client, record_id, order, is_liked=True).status_code == 200
        path = f"/api/records/{record_id}"
        version = client.get(f"{path}/lp").json()["draft_version"]
        picked = client.post(f"{path}/engrave", json={"draft_version": version, "recommend_orders": [2, 3]})
        assert picked.status_code == 200
        assert [song["is_engraved"] for song in picked.json()] == [False, True, False]

        saved = client.post(f"{path}/engrave", json={"draft_version": version, "recommend_orders": []})
        assert saved.status_code == 200
        songs = client.get(f"{path}/lp").json()["songs"]
        assert [song["is_engraved"] for song in songs] == [False, False, False]
        assert [song["is_liked"] for song in songs] == [True, True, False]


def test_feedback_errors():
    with signed_in_client(main.app) as client:
        record_id = make_record_with_songs(client)
        assert feedback(client, 9999, 1, version=1, is_liked=True).status_code == 404
        assert feedback(client, record_id, 4, is_liked=True).status_code == 422  # 순서는 1~3
        assert feedback(client, record_id, 1).status_code == 422  # 아무 항목도 안 보냄
        assert client.post("/api/records/9999/engrave", json={"draft_version": 1}).status_code == 404

        # 좋아요와 건너뛰기는 동시에 표시할 수 없음 (어느 순서로 눌러도, 한 번에 보내도)
        assert feedback(client, record_id, 1, is_liked=True).status_code == 200
        assert feedback(client, record_id, 1, is_skipped=True).status_code == 409
        assert feedback(client, record_id, 3, is_liked=True, is_skipped=True).status_code == 409
        assert feedback(client, record_id, 1, is_liked=False).status_code == 200
        res = feedback(client, record_id, 1, is_skipped=True)  # 좋아요 취소 후에는 건너뛰기 가능
        assert res.status_code == 200
        assert (res.json()["is_liked"], res.json()["is_skipped"]) == (False, True)
        assert feedback(client, record_id, 1, is_liked=True).status_code == 409  # 반대 순서도 막음

        # 건너뛴 곡을 완청으로 표시할 수 없음
        assert feedback(client, record_id, 2, is_skipped=True).status_code == 200
        assert feedback(client, record_id, 2, is_completed=True).status_code == 409
        assert feedback(client, record_id, 3, is_skipped=True, is_completed=True).status_code == 409


def test_same_day_record_is_overwritten_but_question_state_is_kept():
    with signed_in_client(main.app) as client:
        record_id = make_record_with_songs(client)
        assert feedback(client, record_id, 1, is_liked=True).status_code == 200

        # 감상 후 질문을 이미 띄우고 답했다고 가정
        con = connect()
        with con:
            con.execute(
                """UPDATE tb_record SET mood_asked_at = CURRENT_TIMESTAMP, mood_after = '그대로예요'
                   WHERE record_id = ?""", (record_id,))
        con.close()

        # 같은 날 다시 기록 → 같은 ID, 추천곡과 반응은 지워지고 질문 상태는 유지
        again = client.post("/api/records", json={"text": "다시 써 볼게"}).json()["record_id"]
        assert again == record_id
        lp = client.get(f"/api/records/{record_id}/lp").json()
        assert lp["text"] == "다시 써 볼게"
        assert lp["confirmed_emotion"] is None
        assert lp["songs"] == []

        con = connect()
        row = con.execute(
            "SELECT mood_after, mood_asked_at FROM tb_record WHERE record_id = ?", (record_id,)
        ).fetchone()
        count = con.execute("SELECT COUNT(*) FROM tb_record").fetchone()[0]
        con.close()
        assert row["mood_after"] == "그대로예요"
        assert row["mood_asked_at"] is not None
        assert count == 1


def test_recommended_songs_are_registered_in_tb_song():
    with signed_in_client(main.app) as client:
        record_id = make_record_with_songs(client, emotion="예민함")
        con = connect()
        rows = con.execute(
            """SELECT s.dataset, s.original_id FROM tb_record_song rs
               JOIN tb_song s ON s.song_id = rs.song_id WHERE rs.record_id = ?""", (record_id,)
        ).fetchall()
        con.close()
        assert len(rows) == 3
        assert all(r["dataset"] == "DEAM" and r["original_id"] for r in rows)


def test_db_rejects_liked_and_skipped_together():
    """API를 거치지 않고 DB에 직접 넣어도 좋아요+건너뛰기는 막힙니다(CHECK 제약)."""
    import sqlite3

    with signed_in_client(main.app) as client:
        record_id = make_record_with_songs(client)
        con = connect()
        with pytest.raises(sqlite3.IntegrityError), con:
            con.execute(
                "UPDATE tb_record_song SET is_liked = 1, is_skipped = 1 WHERE record_id = ? AND recommend_order = 1",
                (record_id,),
            )
        con.close()
