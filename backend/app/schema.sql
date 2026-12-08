-- MoodWave DB 스키마 v5 (SQLite)
-- 기준: 테이블 명세서 v5 (2026-11-13). 서버가 켜질 때 db.init_db()가 이 파일을 실행합니다.
-- 새 표는 IF NOT EXISTS로 만들고, 로그인·취향 관련 열은 db.init_db()에서 기존 DB에도 추가합니다.
-- 외래키 검사는 db.connect()에서 연결마다 켭니다(PRAGMA foreign_keys = ON).

-- ---------------------------------------------------------------------
-- 1. 회원 (tb_user)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tb_user (
  user_id               INTEGER PRIMARY KEY AUTOINCREMENT,              -- 회원 ID
  email                 TEXT    NOT NULL UNIQUE,                        -- 이메일 또는 로그인 아이디
  password_hash         TEXT    NOT NULL,                               -- 비밀번호 해시(원문 저장 금지)
  created_at            TEXT    NOT NULL DEFAULT CURRENT_TIMESTAMP,     -- 가입 일시
  record_consent_agreed INTEGER NOT NULL DEFAULT 0
                        CHECK (record_consent_agreed IN (0, 1)),        -- 녹음·기록 동의 0/1
  taste_answers         TEXT    CHECK (taste_answers IS NULL OR json_valid(taste_answers)),
  taste_taken_at        TEXT,
  taste_offered_at      TEXT,                                           -- 취향 검사를 권한 일시, 계정당 한 번 (없으면 NULL)
  pet                   TEXT    NOT NULL DEFAULT 'dog' CHECK (pet IN ('dog', 'cat', 'hamster')) -- 내역 달력 캐릭터
);

CREATE TABLE IF NOT EXISTS tb_session (
  token_hash TEXT PRIMARY KEY NOT NULL,
  user_id    INTEGER NOT NULL UNIQUE REFERENCES tb_user (user_id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- ---------------------------------------------------------------------
-- 2. 곡 (tb_song) — 지금 CSV 점수표와 컬럼 이름을 맞춤
--    원본 음원 파일은 넣지 않음(재배포 금지). 점수·메타데이터만 저장
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tb_song (
  song_id        TEXT    PRIMARY KEY,                                   -- 예: deam_2, pmemo_1
  dataset        TEXT    NOT NULL CHECK (dataset IN ('DEAM', 'PMEmo', 'CUSTOM')),
  original_id    TEXT    NOT NULL,                                      -- 데이터셋 원본 곡 번호
  title          TEXT,                                                  -- 곡 제목 (데이터셋 메타데이터)
  artist         TEXT,                                                  -- 아티스트 (데이터셋 메타데이터)
  valence        REAL    NOT NULL CHECK (valence BETWEEN 0 AND 1),      -- 밝기 0~1
  arousal        REAL    NOT NULL CHECK (arousal BETWEEN 0 AND 1),      -- 에너지 0~1
  valence_raw    REAL,                                                  -- 원본 척도 점수
  arousal_raw    REAL,
  raw_scale      TEXT,                                                  -- 예: 1-9
  label_type     TEXT,                                                  -- static 등
  ratings_count  INTEGER CHECK (ratings_count >= 0),                    -- 평가 인원 수
  audio_status   TEXT    NOT NULL DEFAULT 'not_checked'
                 CHECK (audio_status IN ('not_checked', 'playable', 'blocked')),
  is_public_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_public_demo IN (0, 1)), -- 공개 시연 재생 허용
  UNIQUE (dataset, original_id)
);
CREATE INDEX IF NOT EXISTS idx_song_va ON tb_song (valence, arousal);

-- 등록 음원의 출처와 모델 예측은 분리합니다. 밝기·에너지 점수는 tb_song에 저장합니다.
CREATE TABLE IF NOT EXISTS tb_registered_song_profile (
  song_id           TEXT PRIMARY KEY NOT NULL REFERENCES tb_song (song_id) ON DELETE CASCADE,
  audio_id          TEXT NOT NULL UNIQUE REFERENCES tb_audio (audio_id),
  source_folder     TEXT NOT NULL CHECK (length(source_folder) > 0),
  predicted_emotion TEXT NOT NULL CHECK (predicted_emotion IN ('happy', 'sad', 'tense', 'calm')),
  model             TEXT NOT NULL CHECK (length(model) > 0),
  audio_sha256      TEXT NOT NULL CHECK (length(audio_sha256) = 64),
  classified_at     TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ---------------------------------------------------------------------
-- 3. 꾸미기 품목 (tb_item) — 2차 개발 범위
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tb_item (
  item_id    INTEGER PRIMARY KEY AUTOINCREMENT,
  item_type  TEXT    NOT NULL,                                          -- SKIN / COVER 등
  price      INTEGER NOT NULL DEFAULT 0 CHECK (price >= 0),             -- 원 단위
  is_on_sale INTEGER NOT NULL DEFAULT 0 CHECK (is_on_sale IN (0, 1))
);

-- ---------------------------------------------------------------------
-- 4. 보유 꾸미기 (tb_user_item) — 2차 개발 범위
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tb_user_item (
  user_item_id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES tb_user (user_id) ON DELETE CASCADE,
  item_id      INTEGER NOT NULL REFERENCES tb_item (item_id),
  acquired_by  TEXT    NOT NULL CHECK (acquired_by IN ('PURCHASE', 'ATTENDANCE')),
  is_applied   INTEGER NOT NULL DEFAULT 0 CHECK (is_applied IN (0, 1)),
  acquired_at  TEXT    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, item_id)
);

-- ---------------------------------------------------------------------
-- 5. 하루 기록 (tb_record)
--    흐름: analyze 호출 시 행 생성(emotion_pred, confidence, probs)
--          → 사용자가 버튼으로 확인하면 emotion_final 채움 → 추천
--    같은 날 다시 기록하면 덮어쓰기: 이 행을 UPDATE하고
--          (감정·flow_ended_at은 새로, mood_after·mood_asked_at은 그대로 둠),
--          tb_record_song의 그날 추천곡 3줄은 지우고 새로 넣음
--    감상 후 질문 조건: emotion_final IN (가라앉음, 예민함) AND flow_ended_at IS NOT NULL
--          AND 서로 다른 곡 2곡 이상 is_completed = 1 AND mood_asked_at IS NULL
--    삭제는 실제 DELETE. 사진 파일은 서버가 저장소에서 따로 지워야 함
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tb_record (
  record_id        INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id          INTEGER NOT NULL REFERENCES tb_user (user_id) ON DELETE CASCADE,
  record_date      TEXT    NOT NULL CHECK (date(record_date) IS NOT NULL AND record_date = date(record_date)), -- 'YYYY-MM-DD'(한국시간), 1인 1일 1건
  record_text      TEXT,                                                -- 받아쓴 글/직접 쓴 글, 사진만이면 NULL
  emotion_pred     TEXT    CHECK (emotion_pred  IN ('좋음', '무난함', '가라앉음', '예민함')),
  emotion_probs    TEXT    CHECK (emotion_probs IS NULL OR json_valid(emotion_probs)), -- 4종 확률 JSON
  confidence_level TEXT    CHECK (confidence_level IN ('높음', '중간', '낮음')),
  emotion_final    TEXT    CHECK (emotion_final IN ('좋음', '무난함', '가라앉음', '예민함')), -- 사용자 확인 감정, 이 값으로만 추천
  photo_path       TEXT,                                                -- LP 표지 사진 경로(EXIF 제거 후)
  additional_note  TEXT,                                                -- 감상 후 한 줄 메모
  flow_ended_at    TEXT,                                                -- 3곡 흐름 종료 일시(마지막 곡 끝·건너뛰기·재생 실패), 진행 중이면 NULL
  mood_after       TEXT    CHECK (mood_after IN ('조금 나아졌어요', '그대로예요', '더 무거워졌어요', '무응답')), -- 감상 후 응답
  mood_asked_at    TEXT,                                                -- 감상 후 질문을 화면에 띄운 일시, 안 띄웠으면 NULL
  taste_side       TEXT    CHECK (taste_side IN ('위로','머무름','진정','발산','유지','증폭','잔잔','전환')), -- 추천에 쓴 쪽, 검사 안 했으면 NULL
  saved_at         TEXT,                                                -- 마지막으로 내역에 저장한 일시
  draft_version    INTEGER NOT NULL DEFAULT 1 CHECK (draft_version >= 1), -- 기록 내용·추천 목록을 갱신할 때 증가
  created_at       TEXT    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       TEXT    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, record_date),
  CHECK (mood_after IS NULL OR mood_asked_at IS NOT NULL)               -- 질문을 띄운 적 있어야 응답이 있을 수 있음
);
-- 참고: CHECK는 값이 NULL이면 통과하므로 "아직 안 정해짐"은 NULL로 둠

-- SQLite에는 MySQL의 ON UPDATE CURRENT_TIMESTAMP가 없어서 트리거로 대신함
CREATE TRIGGER IF NOT EXISTS trg_record_updated_at
AFTER UPDATE ON tb_record
FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at
BEGIN
  UPDATE tb_record SET updated_at = CURRENT_TIMESTAMP WHERE record_id = NEW.record_id;
END;

-- 재기록 중에도 계정 내역에 보여 줄 마지막 저장본.
CREATE TABLE IF NOT EXISTS tb_saved_record (
  record_id INTEGER PRIMARY KEY REFERENCES tb_record (record_id) ON DELETE CASCADE,
  content   TEXT NOT NULL CHECK (json_valid(content))
);

-- ---------------------------------------------------------------------
-- 6. 하루 추천곡 및 반응 (tb_record_song)
--    같은 기록으로 다시 추천하면 기존 3행을 지우고 새로 넣음(API 규칙)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tb_record_song (
  record_song_id  INTEGER PRIMARY KEY AUTOINCREMENT,
  record_id       INTEGER NOT NULL REFERENCES tb_record (record_id) ON DELETE CASCADE,
  song_id         TEXT    NOT NULL REFERENCES tb_song (song_id),
  recommend_order INTEGER NOT NULL CHECK (recommend_order BETWEEN 1 AND 3), -- 순서에 의미 있음
  step            TEXT    NOT NULL,                                     -- 맞추기 / 조금 밝게 / 더 밝게 / 에너지 낮추기 / 차분하고 조금 밝게 / 비슷한 분위기
  valence_at_rec  REAL    NOT NULL,                                     -- 추천 당시 밝기(추천 이유 근거값)
  arousal_at_rec  REAL    NOT NULL,                                     -- 추천 당시 에너지
  is_liked        INTEGER NOT NULL DEFAULT 0 CHECK (is_liked    IN (0, 1)),
  is_skipped      INTEGER NOT NULL DEFAULT 0 CHECK (is_skipped  IN (0, 1)),
  is_completed    INTEGER NOT NULL DEFAULT 0 CHECK (is_completed IN (0, 1)), -- 끝까지 재생됨(재생 실패·건너뛰기는 0). 감상 후 질문 조건에 사용
  is_engraved     INTEGER NOT NULL DEFAULT 0 CHECK (is_engraved IN (0, 1)), -- LP 새김 = 좋아요 누른 곡만
  created_at      TEXT    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (record_id, recommend_order),
  UNIQUE (record_id, song_id),
  CHECK (NOT (is_liked = 1 AND is_skipped = 1)),                         -- 좋아요와 건너뛰기는 동시에 1 불가
  CHECK (NOT (is_skipped = 1 AND is_completed = 1)),
  CHECK (is_engraved = 0 OR is_liked = 1)                               -- 좋아요 안 한 곡은 새길 수 없음
);
CREATE INDEX IF NOT EXISTS idx_record_song_song ON tb_record_song (song_id);

-- ---------------------------------------------------------------------
-- 7. 감정별 판 기본곡 (tb_lp_base_song) — v4 신규
--    감정 4종마다 기본 추천곡 10곡. 모든 회원이 같은 목록으로 시작하고,
--    회원이 새긴 곡이 자리 1번부터 하나씩 대신함 (판을 보여 줄 때 계산)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tb_lp_base_song (
  emotion TEXT    NOT NULL CHECK (emotion IN ('좋음', '무난함', '가라앉음', '예민함')),
  slot    INTEGER NOT NULL CHECK (slot BETWEEN 1 AND 10),               -- 판 위 자리 번호
  song_id TEXT    NOT NULL REFERENCES tb_song (song_id),
  PRIMARY KEY (emotion, slot),
  UNIQUE (emotion, song_id)                                             -- 같은 판에 같은 곡 두 번 금지
);

-- ---------------------------------------------------------------------
-- 8. 회원별 감정 LP 새김 이력. 각 자리의 마지막 새김이 현재 개인 곡입니다.
--    slot이 NULL이면 자리를 바꾸지 않은 새김입니다. 재시도 구분을 위해 남깁니다.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tb_user_lp_engraving (
  engraving_id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES tb_user (user_id) ON DELETE CASCADE,
  record_id    INTEGER REFERENCES tb_record (record_id) ON DELETE SET NULL,
  emotion      TEXT    NOT NULL CHECK (emotion IN ('좋음', '무난함', '가라앉음', '예민함')),
  slot         INTEGER CHECK (slot BETWEEN 1 AND 10),
  song_id      TEXT    NOT NULL REFERENCES tb_song (song_id),
  UNIQUE (record_id, emotion, song_id)
);
CREATE INDEX IF NOT EXISTS idx_user_lp_engraving_slots
    ON tb_user_lp_engraving (user_id, emotion, slot, engraving_id);

-- ---------------------------------------------------------------------
-- 9. 12/7 평가 설문. 계정당 1행이고 다시 내면 덮어씁니다.
--    분석은 tb_user.email(평가용 아이디 eval01~)로 묶습니다.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tb_survey (
  user_id       INTEGER PRIMARY KEY REFERENCES tb_user (user_id) ON DELETE CASCADE,
  record_method TEXT    NOT NULL CHECK (record_method IN ('글', '녹음', '둘 다')),
  emotion_match INTEGER NOT NULL CHECK (emotion_match BETWEEN 1 AND 5),  -- 앱이 고른 감정이 맞았나
  taste_fit     INTEGER CHECK (taste_fit BETWEEN 1 AND 5),               -- 유형 결과가 맞나, 검사 안 했으면 NULL
  direction_fit INTEGER NOT NULL CHECK (direction_fit BETWEEN 1 AND 5),  -- 추천 3곡 방향이 맞았나
  reason_fit    INTEGER NOT NULL CHECK (reason_fit BETWEEN 1 AND 5),     -- 추천 이유 문장이 곡과 맞았나
  mood_change   INTEGER CHECK (mood_change BETWEEN 1 AND 5),             -- 듣고 난 뒤 기분, 1 나빠짐 ~ 5 좋아짐
  comment       TEXT    CHECK (comment IS NULL OR length(comment) <= 500),
  submitted_at  TEXT    NOT NULL                                         -- UTC
);

CREATE TABLE IF NOT EXISTS tb_minihome_item (
  item_id    INTEGER PRIMARY KEY REFERENCES tb_item (item_id),
  name       TEXT NOT NULL CHECK (length(trim(name)) > 0),
  image_path TEXT NOT NULL CHECK (length(trim(image_path)) > 0)
);
-- 과거 방의 모습이 바뀌지 않도록 등록된 이미지 파일은 버전별로 보관합니다.
-- 슬롯 이름·이미지·품목은 화면 담당과 합의한 뒤 등록합니다.
CREATE TABLE IF NOT EXISTS tb_minihome_item_slot (
  item_id  INTEGER NOT NULL REFERENCES tb_minihome_item (item_id),
  slot_key TEXT NOT NULL CHECK (length(trim(slot_key)) > 0),
  PRIMARY KEY (item_id, slot_key)
);

CREATE TABLE IF NOT EXISTS tb_minihome_month_item (
  month        TEXT NOT NULL CHECK (
    month GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]'
    AND date(month || '-01') IS NOT NULL
  ),
  item_id      INTEGER NOT NULL REFERENCES tb_minihome_item (item_id),
  reward_order INTEGER NOT NULL CHECK (typeof(reward_order) = 'integer' AND reward_order >= 1),
  PRIMARY KEY (month, item_id),
  UNIQUE (month, reward_order)
);

CREATE TABLE IF NOT EXISTS tb_minihome_room (
  user_id        INTEGER NOT NULL REFERENCES tb_user (user_id) ON DELETE CASCADE,
  month          TEXT NOT NULL CHECK (
    month GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]'
    AND date(month || '-01') IS NOT NULL
  ),
  layout_version INTEGER NOT NULL DEFAULT 1
                 CHECK (typeof(layout_version) = 'integer' AND layout_version >= 1),
  scene_version  INTEGER NOT NULL DEFAULT 1
                 CHECK (typeof(scene_version) = 'integer' AND scene_version >= 1),
  created_at     TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, month)
);

CREATE TABLE IF NOT EXISTS tb_minihome_inventory (
  user_id     INTEGER NOT NULL REFERENCES tb_user (user_id) ON DELETE CASCADE,
  month       TEXT NOT NULL,
  item_id     INTEGER NOT NULL,
  acquired_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, month, item_id),
  FOREIGN KEY (month, item_id) REFERENCES tb_minihome_month_item (month, item_id)
);

-- 사용자·날짜의 유일 제약은 요청 재시도와 동시 요청의 중복 지급을 막습니다.
-- 최종 기록 저장·보유 추가·이력 추가는 다음 단계에서 같은 트랜잭션으로 처리합니다.
-- 기록 재작성·삭제 후에도 지급 사실이 남도록 record_id에 종속시키지 않습니다.
CREATE TABLE IF NOT EXISTS tb_minihome_reward (
  user_id     INTEGER NOT NULL REFERENCES tb_user (user_id) ON DELETE CASCADE,
  reward_date TEXT NOT NULL CHECK (
    date(reward_date, '+0 days') IS NOT NULL
    AND reward_date = date(reward_date, '+0 days')
  ),
  month       TEXT NOT NULL CHECK (month = substr(reward_date, 1, 7)),
  item_id     INTEGER NOT NULL,
  granted_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, reward_date),
  FOREIGN KEY (user_id, month, item_id)
    REFERENCES tb_minihome_inventory (user_id, month, item_id),
  UNIQUE (user_id, month, item_id)
);

CREATE TABLE IF NOT EXISTS tb_minihome_placement (
  user_id  INTEGER NOT NULL,
  month    TEXT NOT NULL,
  slot_key TEXT NOT NULL,
  item_id  INTEGER NOT NULL,
  item_version INTEGER NOT NULL DEFAULT 1
               CHECK (typeof(item_version) = 'integer' AND item_version >= 1),
  PRIMARY KEY (user_id, month, slot_key),
  FOREIGN KEY (user_id, month)
    REFERENCES tb_minihome_room (user_id, month) ON DELETE CASCADE,
  FOREIGN KEY (user_id, month, item_id)
    REFERENCES tb_minihome_inventory (user_id, month, item_id),
  FOREIGN KEY (item_id, slot_key)
    REFERENCES tb_minihome_item_slot (item_id, slot_key)
);
-- 버전 보존·중복 배치 제약은 minihome_versions.sql에서 정의합니다.
-- db.init_db()가 기존 테이블의 버전 열을 추가한 뒤 같은 트랜잭션에서 적용합니다.

-- 미니홈피 방 배치: 화면에서 아이템을 자유롭게 끌어 놓으므로 칸(slot) 대신 x·y 위치(방 크기 대비 %)를 저장합니다.
-- 사용자·달마다 한 방이며, 놓을 수 있는 아이템은 그 달에 받은 아이템(tb_minihome_inventory)뿐입니다.
CREATE TABLE IF NOT EXISTS tb_minihome_room_state (
  user_id            INTEGER NOT NULL REFERENCES tb_user (user_id) ON DELETE CASCADE,
  month              TEXT NOT NULL CHECK (
    month GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]'
    AND date(month || '-01') IS NOT NULL
  ),
  placement_complete INTEGER NOT NULL DEFAULT 0 CHECK (placement_complete IN (0, 1)),
  updated_at         TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, month)
);

CREATE TABLE IF NOT EXISTS tb_minihome_room_item (
  user_id    INTEGER NOT NULL,
  month      TEXT NOT NULL,
  item_id    INTEGER NOT NULL,
  x          REAL NOT NULL CHECK (x BETWEEN 0 AND 100),
  y          REAL NOT NULL CHECK (y BETWEEN 0 AND 100),
  flipped    INTEGER NOT NULL DEFAULT 0 CHECK (flipped IN (0, 1)), -- 바닥 아이템 좌우반전
  direction  INTEGER NOT NULL DEFAULT 0 CHECK (typeof(direction) = 'integer' AND direction BETWEEN 0 AND 3), -- 가구 방향(0 정면, 1 앞 측면, 2 뒤, 3 뒤 측면)
  layer      INTEGER NOT NULL DEFAULT 0 CHECK (typeof(layer) = 'integer' AND layer BETWEEN -1000 AND 1000), -- 사용자가 정한 앞뒤 순서(0 자동, 양수 맨 위 쪽, 음수 맨 아래 쪽)
  sort_order INTEGER NOT NULL CHECK (typeof(sort_order) = 'integer' AND sort_order >= 0), -- 나중에 놓은 아이템이 위에 보임
  PRIMARY KEY (user_id, month, item_id),
  FOREIGN KEY (user_id, month)
    REFERENCES tb_minihome_room_state (user_id, month) ON DELETE CASCADE,
  FOREIGN KEY (user_id, month, item_id)
    REFERENCES tb_minihome_inventory (user_id, month, item_id) ON DELETE CASCADE
);
