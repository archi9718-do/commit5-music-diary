import json
import logging
import random
import sys
from contextlib import asynccontextmanager, closing
from pathlib import Path
from traceback import extract_tb
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi import Path as PathParam
from fastapi.middleware.cors import CORSMiddleware
from pydantic import ValidationError
from starlette.concurrency import run_in_threadpool

from . import reasons
from .account import read_saved_taste
from .account import router as account_router
from .audio import router as audio_router
from .audio import song_audio_urls
from .auth import CurrentSession, CurrentUser
from .auth import router as auth_router
from .db import (
    connect,
    ensure_song,
    init_db,
    read_lp_songs,
    read_today_draft,
    save_record_snapshot,
    save_today_record,
)
from .emotion_lp import apply_engraved_songs
from .lp_base_songs import UNSCORED, register_base_songs
from .minihome import ensure_catalog, grant_record_reward, register_catalog
from .minihome import router as minihome_router
from .owner import (
    owned_record,
    require_draft_version,
    require_owner,
    require_unchanged_today_draft,
)
from .post_listening import router as post_listening_router
from .reasons import router as reasons_router
from .recommender import (
    RANDOM_EMOTIONS,
    ScoreDataError,
    load_random_candidates,
    load_recommendation_candidates,
    recommend_random,
    recommend_three,
)
from .schemas import (
    MAX_RECORD_TEXT_LENGTH,
    DraftBaseline,
    DraftEmotionResult,
    EmotionResult,
    EngraveRequest,
    RecommendationRequest,
    RecommendationResponse,
    RecordCreate,
    RecordStart,
    SongFeedback,
    SongFeedbackUpdate,
)
from .survey import router as survey_router

logger = logging.getLogger("moodwave")

# --- 감정 인식(상현) 연결 -------------------------------------------------
# backend/ 폴더에서 서버를 켜도 저장소 최상위의 ai/ 폴더를 찾을 수 있게 경로를 추가합니다.
REPO_ROOT = Path(__file__).resolve().parents[2]  # main.py → app → backend → 저장소 최상위
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

try:
    # torch·transformers가 없는 컴퓨터에서는 여기서 실패합니다. 실패해도 서버는 켜집니다.
    from ai.emotion import service as emotion_service
# 의도한 넓은 예외 처리: torch·모델 패키지에서 어떤 오류가 나도 서버는 켜져야 합니다.
except Exception as exc:  # noqa: BLE001
    emotion_service = None
    _EMOTION_IMPORT_ERROR = f"{type(exc).__name__}: {exc}"
else:
    _EMOTION_IMPORT_ERROR = ""

try:
    # 받아쓰기(Whisper)도 같은 방식: av·torch가 없으면 서버는 켜지고 녹음 경로만 503
    from ai.stt import service as stt_service
# 의도한 넓은 예외 처리: av·torch·모델 패키지에서 어떤 오류가 나도 서버는 켜져야 합니다.
except Exception as exc:  # noqa: BLE001
    stt_service = None
    _STT_IMPORT_ERROR = f"{type(exc).__name__}: {exc}"
else:
    _STT_IMPORT_ERROR = ""

try:
    # 목소리 감정도 같은 방식: 패키지·모델이 없거나 꺼짐 판정이면 녹음은 글 감정만 씀
    from ai.voice_emotion import service as voice_service
# 의도한 넓은 예외 처리: torch·transformers·모델 패키지에서 어떤 오류가 나도 서버는 켜져야 합니다.
except Exception as exc:  # noqa: BLE001
    voice_service = None
    _VOICE_IMPORT_ERROR = f"{type(exc).__name__}: {exc}"
else:
    _VOICE_IMPORT_ERROR = ""

# 감정 분석·받아쓰기를 쓸 수 있는지 기록해 두는 상태값 (서버가 켜질 때 정해집니다)
EMOTION_STATUS = {"ready": False, "reason": "서버 시작 전"}
STT_STATUS = {"ready": False, "reason": "서버 시작 전"}
VOICE_STATUS = {"ready": False, "reason": "서버 시작 전"}


def _prepare(status: dict, service, import_error: str, label: str) -> None:
    """모델을 미리 불러옵니다. 실패해도 서버는 켜지고, 그 모델을 쓰는 경로만 503을 돌려줍니다."""
    status["ready"] = False
    if service is None:
        status["reason"] = f"{label} 패키지를 불러오지 못했습니다 ({import_error})"
        logger.warning("%s 꺼짐: %s", label, status["reason"])
        return
    try:
        service.warm_up()  # 모델을 한 번만 읽고 첫 예측을 미리 돌려 둡니다.
    # 의도한 넓은 예외 처리: 모델 폴더 없음, GPU 오류 등 어떤 오류든 서버는 켜고 해당 경로만 503
    except Exception as exc:  # noqa: BLE001
        status["reason"] = f"{label} 모델을 불러오지 못했습니다 ({type(exc).__name__}: {exc})"
        logger.warning("%s 꺼짐: %s", label, status["reason"])
        return
    status["ready"] = True
    status["reason"] = ""


def prepare_emotion_model() -> None:
    _prepare(EMOTION_STATUS, emotion_service, _EMOTION_IMPORT_ERROR, "감정 분석")


def prepare_stt_model() -> None:
    _prepare(STT_STATUS, stt_service, _STT_IMPORT_ERROR, "받아쓰기")


def prepare_voice_model() -> None:
    _prepare(VOICE_STATUS, voice_service, _VOICE_IMPORT_ERROR, "목소리 감정")
# -------------------------------------------------------------------------


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    # 미니홈피 아이템 등록이 실패해도(예: 등록된 이미지를 고침) 서버는 켜지고 보상만 멈춥니다.
    register_catalog()
    register_base_songs()  # 감정별 LP 기본곡(대표곡). 실패해도 서버는 켜집니다.
    prepare_emotion_model()  # 감정 모델은 서버가 켜질 때 한 번만 불러옵니다.
    prepare_stt_model()  # 받아쓰기 모델도 미리 불러와 첫 녹음이 느리지 않게 합니다.
    prepare_voice_model()  # 목소리 감정은 meta.json이 켜기 판정일 때만 켜집니다.
    reasons.agent_warm_up()  # 추천 이유 에이전트도 연결을 미리 맺어 첫 요청이 10초를 넘지 않게 합니다.
    yield


app = FastAPI(
    title="MoodWave Backend (MVP)",
    description="감정 결과 -> 점수 기반 3곡 추천 -> 그날의 판 저장용 개발 서버",
    version="0.1.0",
    lifespan=lifespan,
)
app.include_router(post_listening_router)
app.include_router(reasons_router)
app.include_router(audio_router)
app.include_router(auth_router)
app.include_router(account_router)
app.include_router(survey_router)
app.include_router(minihome_router)

# 로컬 React(Vite/CRA 등) 개발 서버만 허용한 설정입니다.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE"],
    allow_headers=["Content-Type", "Authorization"],
    expose_headers=["Retry-After"],
)


@app.get("/health", tags=["점검"])
def health():
    return {"status": "ok", "service": "moodwave-backend"}


def _reject_risk(text: str | None) -> None:
    """위험 표현 글은 저장하지 않습니다. 화면이 109 안내로 보내는 것과 실제 저장 동작을 맞춥니다."""
    if reasons.is_risk(text):  # reasons.py가 저장소 경로를 잡고 불러 둔 규칙 (화면 SIGNALS와 같은 목록)
        raise HTTPException(status_code=422, detail={
            "code": "risk_text", "message": "지금 도움을 받을 수 있는 곳을 먼저 안내할게요.",
        })


@app.post("/api/records", status_code=201, tags=["기록"])
def create_record(payload: RecordStart, user_id: CurrentUser):
    """먼저 기록 ID를 발급합니다. 이후 상현의 분석 JSON에 이 ID를 포함합니다.

    같은 날 다시 부르면 오늘의 초안을 덮어쓰고 같은 ID를 반환합니다.
    """
    _reject_risk(payload.text)
    with closing(connect()) as con, con:
        if payload.expected_draft is not None:
            con.execute("BEGIN IMMEDIATE")
            require_unchanged_today_draft(con, user_id, payload.expected_draft)
        record_id, draft_version = save_today_record(
            con, user_id, payload.text,
            record_date=payload.expected_draft.record_date if payload.expected_draft else None,
        )
    return {"record_id": record_id, "draft_version": draft_version, "text": payload.text}


@app.post("/api/records/analyze", status_code=201, response_model=DraftEmotionResult, tags=["감정 인식 연동"])
def analyze_record(payload: RecordCreate, user_id: CurrentUser):
    """글을 받아 감정을 분석하고, 성공했을 때만 기록과 감정 결과를 한 번에 저장합니다.

    - 분석에 실패하면 아무것도 저장하지 않습니다(반쪽짜리 기록 없음).
    - 응답은 POST /api/emotions의 요청과 같은 '감정 결과 양식'입니다.
    - 예측 감정은 확정 감정이 아닙니다. 추천은 사용자가 확인한 감정으로 합니다.
    """
    # 0) 입력 검사를 모델 상태보다 먼저: 모델이 없어도 빈 글은 422로 알려 줍니다.
    #    (2,000자 초과는 RecordCreate가 이미 422로 막습니다.)
    if not payload.text.strip():
        raise HTTPException(status_code=422, detail="감정을 분석할 글이 비어 있습니다.")
    expected = read_today_draft(user_id)
    try:
        return _analyze_and_save(payload.text, user_id, expected)
    except HTTPException as exc:
        if exc.status_code != 503:
            raise
        with closing(connect()) as con:
            require_unchanged_today_draft(con, user_id, expected)
        # 자동 분석 없이 이어갈 때도 최초 초안에 대한 검사 결과를 재사용합니다.
        raise HTTPException(status_code=503, detail={
            "code": "analysis_unavailable",
            "message": exc.detail,
            "expected_draft": expected.model_dump(),
        }) from exc


def _check_emotion_ready() -> None:
    if not EMOTION_STATUS["ready"] or emotion_service is None:
        raise HTTPException(
            status_code=503,
            detail="감정 분석을 지금 사용할 수 없습니다. POST /api/records로 기록 후 감정 버튼 4개로 진행하세요.",
        )


def _log_model_failure(label: str, exc: Exception) -> None:
    # 원문과 예외 메시지 대신 파일명·줄 번호만 기록해 실패 지점을 추적합니다.
    frames = extract_tb(exc.__traceback__)[-4:]
    locations = " <- ".join(f"{Path(frame.filename).name}:{frame.lineno}" for frame in reversed(frames))
    logger.warning("%s 실패: %s [%s]", label, type(exc).__name__, locations)


def _analyze_and_save(
    text: str, user_id: int, expected: DraftBaseline, audio: bytes | None = None,
) -> DraftEmotionResult:
    """글 감정을 검증하고, 녹음이면 검증된 결합 결과를 우선해 저장합니다."""
    _reject_risk(text)  # 글·받아쓴 글 모두 모델 실행·저장 전에
    _check_emotion_ready()

    # 1) 감정 분석 먼저 (아직 DB에 아무것도 쓰지 않음)
    try:
        result = emotion_service.analyze_text(text, record_id=None)
    except Exception as exc:  # 모델 실행 중 오류
        _log_model_failure("감정 분석", exc)
        raise HTTPException(status_code=503, detail="감정 분석 중 오류가 났습니다. 잠시 후 다시 시도하세요.") from exc

    # 2) 결과 양식 검사: /api/emotions와 같은 규칙(schemas.EmotionResult)으로 확인
    try:
        checked = EmotionResult(**{**result, "record_id": 1, "text": text})  # record_id는 저장 후 채움
    except (ValidationError, TypeError) as exc:
        # 검증 예외 본문에는 사용자의 일기나 모델 입력값이 포함될 수 있습니다.
        logger.error("감정 결과 양식 오류: %s", type(exc).__name__)
        raise HTTPException(status_code=500, detail="감정 결과 양식이 올바르지 않습니다.") from exc

    # 2-2) 유효한 결합 결과만 채택하고, 실패하면 검증해 둔 글 결과로 저장합니다.
    if audio is not None and VOICE_STATUS["ready"] and voice_service is not None:
        try:
            combined = voice_service.combine(result, audio)
            checked = EmotionResult(**{**combined, "record_id": 1, "text": text})
        except Exception as exc:  # noqa: BLE001
            _log_model_failure("목소리 감정", exc)

    # 3) 기록과 감정 결과를 한 번에 저장 (/api/emotions와 같은 칸에 저장)
    with closing(connect()) as con, con:
        con.execute("BEGIN IMMEDIATE")
        require_unchanged_today_draft(con, user_id, expected)
        record_id, draft_version = save_today_record(
            con, user_id, checked.text,
            emotion_pred=checked.emotion,
            confidence_level=checked.confidence,
            emotion_probs=checked.probs,
            record_date=expected.record_date,
        )

    return DraftEmotionResult.model_validate(
        checked.model_dump() | {"record_id": record_id, "draft_version": draft_version}
    )


MAX_AUDIO_BYTES = 3 * 1024 * 1024  # 10초 wav(48kHz 스테레오) 약 1.9MB + 여유
RECENT_SONG_DAYS = 14  # 이 기간에 추천한 곡은 새 곡이 모자랄 때만 다시 추천
RECOMMEND_RNG = random.Random()  # 가까운 곡 중 무작위 선택 (시험은 None으로 바꿔 가장 가까운 곡을 고름)


@app.post("/api/records/voice", status_code=201, response_model=DraftEmotionResult, tags=["감정 인식 연동"])
async def analyze_voice(request: Request, user_id: CurrentUser):
    """녹음 파일을 요청 본문 그대로(raw body) 받아 받아쓰기와 감정 분석을 거쳐 저장합니다.

    - 응답·저장·같은 날 덮어쓰기 규칙은 POST /api/records/analyze와 같습니다.
    - 녹음은 메모리에서만 처리하고 디스크에 쓰지 않습니다(multipart 임시 파일 없음).
    - 실패하면 아무것도 저장하지 않습니다.
    """
    # 0) 크기 제한: 조금씩 읽다가 넘으면 바로 끊음 (큰 파일을 끝까지 받지 않음)
    try:
        declared_size = int(request.headers.get("content-length", "0"))
        if declared_size < 0:
            raise ValueError
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="녹음 요청의 길이 정보가 올바르지 않습니다.") from exc
    if declared_size > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="녹음 파일은 3MB 이하여야 합니다.")
    expected = await run_in_threadpool(read_today_draft, user_id)
    audio = bytearray()
    async for chunk in request.stream():
        if len(audio) + len(chunk) > MAX_AUDIO_BYTES:
            raise HTTPException(status_code=413, detail="녹음 파일은 3MB 이하여야 합니다.")
        audio.extend(chunk)
    if not audio:
        raise HTTPException(status_code=400, detail="녹음 파일이 비어 있습니다.")

    # 모델 계산은 오래 걸리므로 별도 스레드에서 (서버의 다른 요청이 멈추지 않게)
    return await run_in_threadpool(_voice_to_result, bytes(audio), user_id, expected)


def _voice_to_result(audio: bytes, user_id: int, expected: DraftBaseline) -> DraftEmotionResult:
    if not STT_STATUS["ready"] or stt_service is None:
        raise HTTPException(
            status_code=503,
            detail="받아쓰기를 지금 사용할 수 없습니다. 글로 기록해 주세요.",
        )
    _check_emotion_ready()  # 받아쓰기 전에 확인해서 헛수고를 막음

    try:
        text = stt_service.transcribe(audio)
    except ValueError as exc:  # 읽을 수 없는 녹음 파일
        raise HTTPException(status_code=400, detail="녹음 파일을 읽지 못했습니다. 다시 녹음해 주세요.") from exc
    except Exception as exc:  # 모델 실행 중 오류
        _log_model_failure("받아쓰기", exc)
        raise HTTPException(status_code=503, detail="받아쓰기 중 오류가 났습니다. 잠시 후 다시 시도하세요.") from exc

    # STT의 무음 검사에서 반환한 빈 문자열은 감정 분석·저장 전에 거절합니다.
    if not text.strip():
        raise HTTPException(status_code=422, detail="말소리를 알아듣지 못했어요. 다시 녹음하거나 글로 적어 주세요.")
    if len(text) > MAX_RECORD_TEXT_LENGTH:
        raise HTTPException(status_code=422, detail=f"받아쓴 글은 {MAX_RECORD_TEXT_LENGTH}자 이하여야 합니다.")
    if stt_service.is_uncertain(text):
        # 인사말 한 마디: 잡음에서 지어낸 글일 수 있음 → 저장하지 않고 받아쓴 글만 돌려줌 (오늘 일기·추천곡을 덮어쓰지 않음)
        # 화면이 "이렇게 들었어요"를 보여 주고, 사용자가 고르면 POST /api/records + 감정 직접 선택으로 저장 (건호 리뷰 #28)
        raise HTTPException(status_code=422, detail={
            "code": "uncertain_transcript", "text": text,
            "message": "이렇게 들었어요. 맞으면 이대로 기록하고, 아니면 다시 녹음해 주세요.",
        })
    return _analyze_and_save(text, user_id, expected, audio)


@app.post("/api/emotions", tags=["감정 인식 연동"])
def save_emotion_result(payload: DraftEmotionResult, user_id: CurrentUser):
    """상현의 JSON을 받아 저장하되, 예측 감정을 확정 감정으로 취급하지 않습니다."""
    _reject_risk(payload.text)
    con = connect()
    try:
        with con:
            con.execute("BEGIN IMMEDIATE")
            require_owner(con, payload.record_id, user_id)
            require_draft_version(con, payload.record_id, payload.draft_version)
            updated = con.execute(
                """UPDATE tb_record
                   SET record_text = ?, emotion_pred = ?, confidence_level = ?, emotion_probs = ?,
                       draft_version = draft_version + 1
                   WHERE record_id = ? RETURNING draft_version""",
                (payload.text, payload.emotion, payload.confidence,
                 json.dumps(payload.probs, ensure_ascii=False), payload.record_id),
            ).fetchone()
    finally:
        con.close()
    return {"record_id": payload.record_id, "draft_version": updated["draft_version"],
            "predicted_emotion": payload.emotion, "saved": True}


@app.post("/api/recommendations", response_model=RecommendationResponse, tags=["3곡 추천"])
def create_recommendations(payload: RecommendationRequest, session: CurrentSession, request: Request):
    """확정 감정으로 3곡을 추천하고 결과를 DB에 저장합니다."""
    user_id = session.user_id
    try:
        with closing(connect()) as con, con:
            require_owner(con, payload.record_id, user_id)
            require_draft_version(con, payload.record_id, payload.draft_version)
            # 예민함은 random_songs.json의 곡을 무작위로 추천합니다. 들을 수 있는 곡이 3곡 미만이면 점수 추천.
            random_songs: list = []
            random_error = ""
            try:
                random_songs = load_random_candidates(con, payload.confirmed_emotion)
            except ScoreDataError as exc:
                random_error = f" ({exc})"
            random_audio = song_audio_urls(
                con, request, (song.song_id for song in random_songs), session, verify_digest=False,
            )
            random_songs = [song for song in random_songs if song.song_id in random_audio]
            use_random = len(random_songs) >= 3
            if not use_random and payload.confirmed_emotion in RANDOM_EMOTIONS:
                # 목록 파일 오류나 MP3가 없는 PC에서 조용히 점수 추천으로 바뀌면 원인을 찾기 어려워 남깁니다.
                logger.warning(
                    "%s 무작위 추천 후보(random_songs.json 중 재생 가능한 곡)가 %d곡이라 점수 추천으로 대신합니다%s. "
                    "목록 파일과 음원 등록(tb_audio)·음원 폴더(MOODWAVE_AUDIO_DIR)를 확인하세요.",
                    payload.confirmed_emotion, len(random_songs), random_error,
                )
            if use_random:
                candidates, available_audio, pick = random_songs, random_audio, recommend_random
            else:
                candidates = load_recommendation_candidates()
                available_audio = song_audio_urls(
                    con, request, (song.song_id for song in candidates if song.dataset == "CUSTOM"), session,
                    verify_digest=False,
                )
                candidates = [song for song in candidates if song.dataset != "CUSTOM" or song.song_id in available_audio]
                pick = recommend_three
            if len(candidates) < 3:
                raise ScoreDataError("이 접속 환경에서 추천할 수 있는 음원이 3개 미만입니다.")
            con.execute("BEGIN IMMEDIATE")
            require_draft_version(con, payload.record_id, payload.draft_version)
            side = payload.taste_side
            if "taste_side" not in payload.model_fields_set:
                saved_taste = read_saved_taste(con, user_id)
                if saved_taste is not None:
                    side = saved_taste.sides[payload.confirmed_emotion]
            # 최근 14일과 오늘(같은 기록에서 다시 추천받기 전의 곡) 추천곡은 새 곡이 모자랄 때만 다시 고릅니다.
            recent_songs = con.execute(
                """SELECT DISTINCT rs.song_id
                   FROM tb_record AS target
                   JOIN tb_record AS prior
                     ON prior.user_id = target.user_id
                    AND prior.record_date >= date(target.record_date, ?)
                    AND prior.record_date <= target.record_date
                   JOIN tb_record_song AS rs ON rs.record_id = prior.record_id
                   WHERE target.record_id = ?""",
                (f"-{RECENT_SONG_DAYS} days", payload.record_id),
            )
            recent_ids = {row["song_id"] for row in recent_songs}
            urls: dict[str, str] = {}
            while True:
                songs = pick(
                    payload.confirmed_emotion, recent_ids, side=side, candidates=candidates, rng=RECOMMEND_RNG,
                )
                selected_audio_ids = {song.song_id for song in songs if song.song_id in available_audio}
                # 추천곡만 새로 해시하고, 파일이 바뀌었으면 제외하고 다시 고릅니다.
                urls.update(song_audio_urls(con, request, selected_audio_ids - urls.keys(), session))
                changed = selected_audio_ids - urls.keys()
                if not changed:
                    break
                candidates = [song for song in candidates if song.song_id not in changed]
            # 새 추천 = 새 3곡 흐름 시작이므로 흐름 종료 일시도 비웁니다.
            updated = con.execute(
                """UPDATE tb_record
                   SET emotion_final = ?, taste_side = ?, flow_ended_at = NULL, draft_version = draft_version + 1
                   WHERE record_id = ? RETURNING draft_version""",
                (payload.confirmed_emotion, side, payload.record_id),
            ).fetchone()
            if updated is None:
                raise HTTPException(status_code=404, detail="record_id가 없습니다.")
            con.execute("DELETE FROM tb_record_song WHERE record_id = ?", (payload.record_id,))
            for song in songs:
                ensure_song(con, song.song_id, song.brightness, song.energy)
            if use_random:
                # 점수 없는 무작위 추천곡은 곡 정보가 비어 있으면 음원 목록의 제목·가수로 채웁니다.
                con.executemany(
                    """UPDATE tb_song SET
                         title = COALESCE(title, (SELECT title FROM tb_audio WHERE audio_id = :id)),
                         artist = COALESCE(artist, (SELECT artist FROM tb_audio WHERE audio_id = :id)),
                         label_type = COALESCE(label_type, :label)
                       WHERE song_id = :id""",
                    [{"id": song.song_id, "label": UNSCORED} for song in songs],
                )
            con.executemany(
                """INSERT INTO tb_record_song
                   (record_id, recommend_order, song_id, step, valence_at_rec, arousal_at_rec)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                [(payload.record_id, i, song.song_id, song.step, song.brightness, song.energy)
                 for i, song in enumerate(songs, start=1)],
            )
    except ScoreDataError as exc:
        # 서버 내부의 파일 경로를 사용자에게 노출하지 않습니다.
        raise HTTPException(status_code=503, detail="음악 점수 데이터가 준비되지 않았습니다. 서버 설정을 확인하세요.") from exc
    return {"songs": [song.model_copy(update={"audio_url": urls.get(song.song_id)}) for song in songs],
            "draft_version": updated["draft_version"]}


@app.get("/api/records/{record_id}/lp", tags=["오늘의 판"], dependencies=[Depends(owned_record)])
def get_today_lp(
    record_id: int, session: CurrentSession, request: Request, view: Literal["draft", "saved"] = "draft",
):
    """감상 진행 중에는 초안을, 내역 상세에서는 마지막 저장본을 조회합니다."""
    with closing(connect()) as con:
        if view == "saved":
            row = con.execute(
                "SELECT content FROM tb_saved_record WHERE record_id = ?", (record_id,),
            ).fetchone()
            if row is None:
                raise HTTPException(status_code=404, detail="저장한 기록을 찾을 수 없습니다.")
            record = json.loads(row["content"])
        else:
            # 초안의 글, 곡 목록, 버전을 같은 SQLite 스냅샷에서 읽습니다.
            con.execute("BEGIN")
            row = con.execute(
                """SELECT record_text, emotion_final, mood_after, draft_version
                   FROM tb_record WHERE record_id = ?""",
                (record_id,),
            ).fetchone()
            if row is None:
                raise HTTPException(status_code=404, detail="해당 기록을 찾을 수 없습니다.")
            record = {**dict(row), "songs": read_lp_songs(con, record_id)}
        songs = record["songs"]
        urls = song_audio_urls(con, request, (song["song_id"] for song in songs), session)
    for song in songs:
        song["audio_url"] = urls.get(song["song_id"])
    lp = {
        "record_id": record_id,
        "text": record["record_text"],
        "confirmed_emotion": record["emotion_final"],
        "mood_after": record["mood_after"],
        "songs": songs,
        "note": "LP 새김은 POST /api/records/{record_id}/engrave 로 합니다(좋아요 곡만).",
    }
    if view == "draft":
        lp["draft_version"] = record["draft_version"]
    return lp


def _feedback_row(con, record_id: int, recommend_order: int):
    return con.execute(
        """SELECT record_id, recommend_order, song_id, is_liked, is_skipped, is_completed, is_engraved
           FROM tb_record_song WHERE record_id = ? AND recommend_order = ?""",
        (record_id, recommend_order),
    ).fetchone()


@app.patch(
    "/api/records/{record_id}/songs/{recommend_order}",
    response_model=SongFeedback,
    dependencies=[Depends(owned_record)],
    tags=["추천곡 반응"],
)
def update_song_feedback(
    payload: SongFeedbackUpdate,
    record_id: int = PathParam(gt=0),
    recommend_order: int = PathParam(ge=1, le=3, description="추천 순서 1~3 (기존 position)"),
):
    """추천곡 1곡의 좋아요·건너뛰기·완청 여부를 저장합니다. 보낸 항목만 바꿉니다.

    - 좋아요를 취소하면 LP 새김도 함께 취소됩니다(LP에는 좋아요 곡만 새김).
    - 좋아요와 건너뛰기는 동시에 표시할 수 없습니다(409).
    - 건너뛴 곡을 완청으로, 완청한 곡을 건너뛰기로 동시에 표시할 수는 없습니다(409).
    """
    con = connect()
    try:
        with con:
            # 다른 PATCH가 현재 반응을 읽은 뒤 덮어쓰는 것을 막습니다.
            con.execute("BEGIN IMMEDIATE")
            require_draft_version(con, record_id, payload.draft_version)
            row = _feedback_row(con, record_id, recommend_order)
            if row is None:
                raise HTTPException(status_code=404, detail="해당 기록의 추천곡을 찾을 수 없습니다.")
            liked = row["is_liked"] if payload.is_liked is None else int(payload.is_liked)
            skipped = row["is_skipped"] if payload.is_skipped is None else int(payload.is_skipped)
            completed = row["is_completed"] if payload.is_completed is None else int(payload.is_completed)
            if liked and skipped:
                raise HTTPException(status_code=409, detail="좋아요한 곡은 건너뛰기로 기록할 수 없습니다. 좋아요를 먼저 취소하세요.")
            if skipped and completed:
                raise HTTPException(status_code=409, detail="건너뛴 곡은 완청으로 기록할 수 없습니다.")
            engraved = row["is_engraved"] if liked else 0
            con.execute(
                """UPDATE tb_record_song
                   SET is_liked = ?, is_skipped = ?, is_completed = ?, is_engraved = ?
                   WHERE record_id = ? AND recommend_order = ?""",
                (liked, skipped, completed, engraved, record_id, recommend_order),
            )
            updated = _feedback_row(con, record_id, recommend_order)
    finally:
        con.close()
    return SongFeedback(**dict(updated))


@app.post(
    "/api/records/{record_id}/engrave",
    response_model=list[SongFeedback],
    dependencies=[Depends(owned_record)],
    tags=["추천곡 반응"],
)
def engrave_liked_songs(payload: EngraveRequest, record_id: int = PathParam(gt=0)):
    """선택한 좋아요 곡을 새기고 계정 내역에 기록과 곡 목록을 저장합니다."""
    orders = set(payload.recommend_orders)
    con = connect()
    try:
        reward_ready = ensure_catalog(con)
        with con:
            con.execute("BEGIN IMMEDIATE")
            require_draft_version(con, record_id, payload.draft_version)
            con.execute(
                """UPDATE tb_record_song
                   SET is_engraved = is_liked AND
                       CASE recommend_order WHEN 1 THEN ? WHEN 2 THEN ? WHEN 3 THEN ? ELSE 0 END
                   WHERE record_id = ?""",
                (1 in orders, 2 in orders, 3 in orders, record_id),
            )
            rows = con.execute(
                """SELECT record_id, recommend_order, song_id, is_liked, is_skipped, is_completed, is_engraved
                   FROM tb_record_song WHERE record_id = ? ORDER BY recommend_order""",
                (record_id,),
            ).fetchall()
            apply_engraved_songs(con, record_id, [row["song_id"] for row in rows if row["is_engraved"]])
            save_record_snapshot(con, record_id)
            if reward_ready:
                grant_record_reward(con, record_id)
    finally:
        con.close()
    return [SongFeedback(**dict(row)) for row in rows]
