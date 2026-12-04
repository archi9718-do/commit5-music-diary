"""로그인한 계정의 내역과 음악 취향."""

import json
import re
from calendar import monthrange
from contextlib import closing
from datetime import datetime, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query, Request, Response
from fastapi import Path as PathParam
from pydantic import BaseModel, ConfigDict, Field

from .audio import song_audio_urls
from .auth import CurrentSession
from .db import connect, utc_timestamp
from .emotion_lp import LP_SIZE, read_emotion_lp
from .owner import require_owner
from .schemas import SIDES, Emotion, MoodAfter, Song, TasteSide

router = APIRouter(prefix="/api/me", tags=["내 계정"])
TasteAnswer = Literal["가", "나"]
Pet = Literal["dog", "cat", "hamster"]  # 내역 달력 캐릭터
TASTE_QUESTIONS_PER_EMOTION = 3
TASTE_QUESTION_COUNT = len(SIDES) * TASTE_QUESTIONS_PER_EMOTION


class TasteUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    answers: list[TasteAnswer] = Field(min_length=TASTE_QUESTION_COUNT, max_length=TASTE_QUESTION_COUNT)


class PetUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    pet: Pet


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


class InvalidMonthDetail(BaseModel):
    code: Literal["invalid_month"]
    message: str


class InvalidMonthResponse(BaseModel):
    detail: InvalidMonthDetail


class EmotionLPSong(BaseModel):
    slot: int = Field(ge=1, le=LP_SIZE)
    song_id: str
    title: str | None
    artist: str | None
    source: Literal["base", "engraved"]
    audio_url: str | None = None


class EmotionLP(BaseModel):
    emotion: Emotion
    base_ready: bool
    songs: list[EmotionLPSong] = Field(max_length=LP_SIZE)


def _taste_result(answers: list[TasteAnswer], taken_at: str) -> TasteResult:
    sides = {}
    for index, (emotion, (default, alternate)) in enumerate(SIDES.items()):
        start = index * TASTE_QUESTIONS_PER_EMOTION
        choices = answers[start:start + TASTE_QUESTIONS_PER_EMOTION]
        sides[emotion] = alternate if choices.count("나") >= 2 else default
    return TasteResult(answers=answers, sides=sides, taken_at=taken_at)


@router.get("")
def get_account(session: CurrentSession, response: Response):
    with closing(connect()) as con:
        row = con.execute("SELECT taste_offered_at, pet FROM tb_user WHERE user_id = ?", (session.user_id,)).fetchone()
    response.headers["Cache-Control"] = "no-store"
    return {
        "login_id": session.login_id,
        "taste_offered": row is not None and row["taste_offered_at"] is not None,
        "pet": row["pet"] if row is not None else "dog",
    }


@router.put("/pet")
def save_pet(payload: PetUpdate, session: CurrentSession, response: Response) -> PetUpdate:
    """내역 달력 캐릭터를 계정에 저장합니다. 다른 기기에서 로그인해도 같은 캐릭터가 보입니다."""
    with closing(connect()) as con, con:
        con.execute("UPDATE tb_user SET pet = ? WHERE user_id = ?", (payload.pet, session.user_id))
    response.headers["Cache-Control"] = "no-store"
    return payload


@router.post("/taste-offer")
def claim_taste_offer(session: CurrentSession, response: Response) -> dict[str, bool]:
    """취향 검사 권유를 이 계정에서 처음 요청한 쪽만 claimed=true (두 탭이 동시에 물어도 한 번만 권함, #55 건호 리뷰)."""
    with closing(connect()) as con, con:
        claimed = con.execute(
            "UPDATE tb_user SET taste_offered_at = ? WHERE user_id = ? AND taste_offered_at IS NULL",
            (utc_timestamp(datetime.now(timezone.utc)), session.user_id),
        ).rowcount == 1
    response.headers["Cache-Control"] = "no-store"
    return {"claimed": claimed}


@router.get(
    "/records",
    response_model=RecordHistory,
    responses={422: {"model": InvalidMonthResponse, "description": "잘못된 조회 월"}},
)
def get_records(
    session: CurrentSession,
    request: Request,
    response: Response,
    month: Annotated[str | None, Query(description="조회할 한국 날짜 기준 월 (YYYY-MM, 예시 2026-12)")] = None,
):
    query = """SELECT r.record_id, r.record_date, r.saved_at, s.content
               FROM tb_record AS r JOIN tb_saved_record AS s ON s.record_id = r.record_id
               WHERE r.user_id = ? AND r.saved_at IS NOT NULL"""
    params: tuple[int | str, ...] = (session.user_id,)
    if month is not None:
        if re.fullmatch(r"(?!0000)[0-9]{4}-(0[1-9]|1[0-2])", month) is None:
            detail = InvalidMonthDetail(
                code="invalid_month",
                message="유효한 연도와 월을 YYYY-MM 형식으로 입력해 주세요.",
            )
            raise HTTPException(status_code=422, detail=detail.model_dump())
        year, month_number = map(int, month.split("-"))
        last_day = monthrange(year, month_number)[1]
        query += " AND r.record_date BETWEEN ? AND ?"
        params += (f"{month}-01", f"{month}-{last_day:02d}")

    with closing(connect()) as con:
        rows = con.execute(query + " ORDER BY r.record_date DESC", params).fetchall()
        records = [
            {"record_id": row["record_id"], "record_date": row["record_date"],
             "saved_at": row["saved_at"], **json.loads(row["content"])}
            for row in rows
        ]
        songs = [song for record in records for song in record["songs"]]
        urls = song_audio_urls(con, request, (song["song_id"] for song in songs), session)
    for song in songs:
        song["audio_url"] = urls.get(song["song_id"])
    response.headers["Cache-Control"] = "no-store"
    return {"records": records}


@router.delete("/records/{record_id}", status_code=204, response_class=Response)
def delete_record(record_id: Annotated[int, PathParam(gt=0)], session: CurrentSession):
    """기록 하나를 지웁니다: 글·감정·추천곡과 반응, 이 기록으로 감정 LP에 새긴 곡까지.

    미니홈피 보상은 기록과 따로 남기는 설계라 지우지 않습니다(받은 아이템은 그대로). 다른 계정의 기록은 404입니다.
    """
    with closing(connect()) as con, con:
        require_owner(con, record_id, session.user_id)
        # 새김 이력은 기록을 지우면 record_id만 비우게 되어 있어(ON DELETE SET NULL) 먼저 직접 지웁니다.
        con.execute("DELETE FROM tb_user_lp_engraving WHERE record_id = ?", (record_id,))
        con.execute("DELETE FROM tb_record WHERE record_id = ?", (record_id,))
    return Response(status_code=204)


@router.get("/lps", response_model=EmotionLP)
def get_emotion_lp(emotion: Emotion, session: CurrentSession, request: Request, response: Response):
    with closing(connect()) as con:
        con.execute("BEGIN")
        lp = read_emotion_lp(con, session.user_id, emotion)
        urls = song_audio_urls(con, request, (song["song_id"] for song in lp["songs"]), session)
    for song in lp["songs"]:
        song["audio_url"] = urls.get(song["song_id"])
    response.headers["Cache-Control"] = "no-store"
    return lp


def read_saved_taste(con, user_id: int) -> TasteResult | None:
    row = con.execute(
        "SELECT taste_answers, taste_taken_at FROM tb_user WHERE user_id = ?", (user_id,),
    ).fetchone()
    if row is None or row["taste_answers"] is None:
        return None
    return _taste_result(json.loads(row["taste_answers"]), row["taste_taken_at"])


@router.get("/taste")
def get_taste(session: CurrentSession, response: Response) -> TasteResult | None:
    with closing(connect()) as con:
        result = read_saved_taste(con, session.user_id)
    response.headers["Cache-Control"] = "no-store"
    return result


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
