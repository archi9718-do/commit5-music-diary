"""로그인한 계정의 내역과 음악 취향."""

import json
from contextlib import closing
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Response
from pydantic import BaseModel, ConfigDict, Field

from .auth import CurrentSession
from .db import connect, utc_timestamp
from .schemas import SIDES, Emotion, MoodAfter, Song, TasteSide

router = APIRouter(prefix="/api/me", tags=["내 계정"])
TasteAnswer = Literal["가", "나"]
TASTE_QUESTIONS_PER_EMOTION = 3
TASTE_QUESTION_COUNT = len(SIDES) * TASTE_QUESTIONS_PER_EMOTION


class TasteUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    answers: list[TasteAnswer] = Field(min_length=TASTE_QUESTION_COUNT, max_length=TASTE_QUESTION_COUNT)


class TasteResult(TasteUpdate):
    sides: dict[str, str]
    taken_at: str


class HistorySong(Song):
    recommend_order: int
    title: str | None
    artist: str | None
    is_liked: bool
    is_skipped: bool
    is_completed: bool
    is_engraved: bool


class SavedRecord(BaseModel):
    record_id: int
    record_date: str
    record_text: str | None
    emotion_final: Emotion | None
    taste_side: TasteSide | None
    mood_after: MoodAfter | None
    saved_at: str
    songs: list[HistorySong]


class RecordHistory(BaseModel):
    records: list[SavedRecord]


def _taste_result(answers: list[TasteAnswer], taken_at: str) -> TasteResult:
    sides = {}
    for index, (emotion, (default, alternate)) in enumerate(SIDES.items()):
        start = index * TASTE_QUESTIONS_PER_EMOTION
        choices = answers[start:start + TASTE_QUESTIONS_PER_EMOTION]
        sides[emotion] = alternate if choices.count("나") >= 2 else default
    return TasteResult(answers=answers, sides=sides, taken_at=taken_at)


@router.get("")
def get_account(session: CurrentSession, response: Response):
    response.headers["Cache-Control"] = "no-store"
    return {"login_id": session.login_id}


@router.get("/records", response_model=RecordHistory)
def get_records(session: CurrentSession, response: Response):
    with closing(connect()) as con:
        rows = con.execute(
            """SELECT r.record_id, r.record_date, r.saved_at, s.content
               FROM tb_record AS r JOIN tb_saved_record AS s ON s.record_id = r.record_id
               WHERE r.user_id = ? AND r.saved_at IS NOT NULL
               ORDER BY r.record_date DESC""",
            (session.user_id,),
        ).fetchall()
    response.headers["Cache-Control"] = "no-store"
    return {"records": [
        {"record_id": row["record_id"], "record_date": row["record_date"],
         "saved_at": row["saved_at"], **json.loads(row["content"])}
        for row in rows
    ]}


@router.get("/taste")
def get_taste(session: CurrentSession, response: Response) -> TasteResult | None:
    with closing(connect()) as con:
        row = con.execute(
            "SELECT taste_answers, taste_taken_at FROM tb_user WHERE user_id = ?", (session.user_id,),
        ).fetchone()
    response.headers["Cache-Control"] = "no-store"
    if row is None or row["taste_answers"] is None:
        return None
    return _taste_result(json.loads(row["taste_answers"]), row["taste_taken_at"])


@router.put("/taste")
def save_taste(payload: TasteUpdate, session: CurrentSession, response: Response) -> TasteResult:
    with closing(connect()) as con, con:
        con.execute("BEGIN IMMEDIATE")
        taken_at = utc_timestamp(datetime.now(timezone.utc))
        con.execute(
            "UPDATE tb_user SET taste_answers = ?, taste_taken_at = ? WHERE user_id = ?",
            (json.dumps(payload.answers, ensure_ascii=False), taken_at, session.user_id),
        )
    response.headers["Cache-Control"] = "no-store"
    return _taste_result(payload.answers, taken_at)
