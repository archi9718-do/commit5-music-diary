# MoodWave API 연동 명세서 — 건호 ↔ 상현 ↔ 프론트엔드

- **작성 기준:** 2026-11-17 (PR #10 DB v5 및 합의된 확신도 0.7 기준 반영)
- **상태:** 2.1의 로그인 API는 서버 작업 브랜치 구현을 기준으로 한 화면 연동 초안입니다. 요청·응답 형식은 서버·화면 담당 협의 뒤 확정합니다. 배포 주소는 팀에서 확정합니다.
- 기본 추천은 모델로 분류한 등록 음원을 사용합니다. DEAM·PMEmo 점수표는 별도 시험 환경에서 선택할 수 있습니다.


## 1. 전체 흐름과 화면 호출 순서

### 1.1. 기본 흐름 (프론트엔드 기준)

```
[기록 화면] 글 입력
   │  POST /api/records/analyze  {"text": "..."}
   ▼
[감정 확인 화면] 응답의 confidence로 화면 모양 선택
   │  높음: 확인 버튼 1개 (emotion)       + "다른 감정이에요" → 4개 버튼
   │  중간: 버튼 2개 (probs 상위 2개)     + "다른 감정이에요" → 4개 버튼
   │  낮음: 버튼 4개 (좋음·무난함·가라앉음·예민함)
   │  사용자가 버튼을 눌러야 다음으로 넘어감
   │  POST /api/recommendations  {"record_id": ..., "draft_version": ..., "confirmed_emotion": "사용자가 누른 감정"}
   ▼
[추천 화면] songs 3곡을 받은 순서대로 표시 (step 순서에 의미 있음)
   │  GET /api/records/{record_id}/lp
   ▼
[오늘의 판 화면]
```

1. 프론트엔드가 **`POST /api/records/analyze`**를 한 번 호출합니다. 서버 안에서 `기록 생성 → 감정 분석 → 감정 결과 저장`이 끝나고, `record_id`와 감정 결과가 함께 돌아옵니다.
2. 프론트엔드는 `confidence`에 맞는 **감정 확인 화면**을 보여 줍니다. 예측값을 자동 확정하지 않습니다. 높음·중간 화면의 "다른 감정이에요"(4개 버튼으로 이동)는 AI가 틀렸을 때 사용자가 고칠 수 있게 하는 **제안**이며 팀 확인이 필요합니다.
3. 사용자가 누른 감정을 `confirmed_emotion`으로 **`POST /api/recommendations`**를 호출합니다. 기록 생성 응답에서 받은 `draft_version`도 보냅니다.
4. **`GET /api/records/{record_id}/lp`**로 기록과 3곡을 조회합니다.

### 1.2. 감정 분석을 쓸 수 없을 때 (대체 흐름)

`POST /api/records/analyze`가 **`503`**을 돌려주면:

1. **`POST /api/records`**로 글과 이전 오류의 `detail.expected_draft`를 `expected_draft`에 넣어 보냅니다. 이전 초안이 유지되면 `record_id`, `draft_version`을 받습니다. 그사이 초안이 바뀌었으면 `409 stale_draft`를 반환합니다.
2. 감정 확인 화면을 **버튼 4개(낮음과 같은 화면)**로 보여 줍니다.
3. 이후는 기본 흐름 3~4번과 같습니다.

`422`(빈 글, 2,000자 초과)는 대체 흐름으로 가지 않고 글을 다시 입력받습니다.

### 1.3. 개발·시험용 흐름

감정 결과를 서버 밖에서 만들어 넣을 때(상현의 `ai/emotion/send_to_server.py` 등)는 `POST /api/records` → **`POST /api/emotions`** 순서로 호출합니다. 프론트엔드는 이 흐름을 쓰지 않습니다.
연결 시험 스크립트를 실행하기 전에 로그인 응답의 토큰을 `MOODWAVE_AUTH_TOKEN` 환경 변수에 설정합니다.

**업무 구분**
- 상현: 감정 모델 추론, `probs`, `emotion`, `confidence` 산출, `POST /api/records/analyze`의 감정 분석 부분, 추천 이유 생성·에이전트 흐름(후속 통합)
- 건호: `record_id` 발급, 감정 결과 저장, 사용자 확정 감정으로 3곡 추천, DB 저장·조회
- 프론트엔드: 기록 입력, 감정 확인 화면, API 호출, LP 화면 표시

## 2. 서버 기본 정보

| 구분 | 값 | 비고 |
|---|---|---|
| 개발 서버 | `http://127.0.0.1:8000` | 서버를 실행하는 **본인 컴퓨터** 기준 |
| Swagger | `http://127.0.0.1:8000/docs` | API 직접 시험 |
| 헬스체크 | `GET /health` | `{"status":"ok","service":"moodwave-backend"}` |
| 데이터 저장 | SQLite | 기본 위치 `backend/moodwave.db`, GitHub 제외 |
| 콘텐츠 유형 | `application/json` | JSON 본문이 있는 POST·PATCH·PUT 기준 |
| 프론트 로컬 CORS | `http://localhost:5173`, `http://127.0.0.1:5173`, `http://localhost:3000` | 현재 코드 기준 |
| 세션 인증 | 요청 헤더 `Authorization: Bearer <token>` | 아래 2.1 |

**네트워크 주의:** `127.0.0.1`은 해당 PC 자기 자신입니다. 상현의 PC에서 건호의 PC에 직접 접속하려면 공용 서버/접근 가능한 주소 및 접근 정책을 별도 정해야 합니다.

### 2.1. 로그인과 내 계정 API (화면 연동 초안)

| Method | 경로 | 요청 본문 | 정상 응답 |
|---|---|---|---|
| POST | `/api/auth/signup` | `{"login_id":"eval01","password":"<비밀번호>"}` | **201** `{"token":"<token>","login_id":"eval01"}` |
| POST | `/api/auth/login` | 가입과 같은 형식 | **200** 가입과 같은 응답 |
| POST | `/api/auth/logout` | 없음 | **204** (본문 없음) |
| POST | `/api/auth/withdraw` | `{"password":"..."}` | **204** 회원 탈퇴(계정·모든 기록·LP·미니홈피·설문·세션 삭제). 비밀번호가 틀리면 **403**, 로그인처럼 5번 틀리면 **429** |
| GET | `/api/me` | 없음 | **200** `{"login_id":"eval01","taste_offered":false,"pet":"dog"}` |
| PUT | `/api/me/pet` | `{"pet":"cat"}` | **200** `{"pet":"cat"}` (내역 달력 캐릭터, 3.9.9) |
| POST | `/api/me/taste-offer` | 없음 | **200** `{"claimed":true}` (이 계정의 처음 요청만 `true`) |
| GET | `/api/me/records` | 선택 쿼리 `month=YYYY-MM` | **200** `{"records":[...]}` |
| DELETE | `/api/me/records/{record_id}` | 없음 | **204** 기록 삭제(글·감정·추천곡·반응·이 기록으로 LP에 새긴 곡). 미니홈피 보상은 남김. 다른 계정 기록은 **404** |
| GET | `/api/me/lps` | 필수 쿼리 `emotion=좋음` | **200** 감정별 현재 LP |
| GET | `/api/me/taste` | 없음 | **200** 취향 결과 또는 `null` |
| PUT | `/api/me/taste` | `{"answers":[...]}` | **200** 저장한 취향 결과 |
| GET | `/api/me/survey` | 없음 | **200** 저장한 평가 설문 또는 `null` |
| PUT | `/api/me/survey` | 설문 답 (3.9.8) | **200** 저장한 평가 설문 |

- 가입·로그인·헬스체크·음원 API에는 Bearer 토큰이 필요 없습니다. 음원은 기존 접근 설정을 따릅니다. 로그아웃, 내 계정, 기록·감정·추천과 기록별 API는 모두 Bearer 토큰을 사용합니다. 토큰 만료는 30일이며 같은 계정으로 다시 로그인하거나 로그아웃하면 기존 토큰이 무효가 됩니다.
- 토큰이 없거나 무효라면 **401**, 다른 계정 소유 또는 없는 기록은 **404**입니다. 가입 아이디 중복은 **409**, 아이디·비밀번호 형식 오류는 **422**입니다. 아이디는 영문 대·소문자·숫자 4~20자(대소문자 구분), 비밀번호는 8~64자입니다.
- 로그인 정보 불일치는 **401**과 `{"detail":"아이디나 비밀번호가 맞지 않아요"}`를 반환합니다. 같은 아이디로 5회 연속 실패하면 5분간 **429**와 초 단위의 `Retry-After`를 반환합니다.
- 내역은 한국 날짜 기준 최신순입니다. 각 항목은 `record_id`, `record_date`, `record_text`, `emotion_final`, `taste_side`, `mood_after`, `saved_at`(UTC), `songs`를 반환합니다. `songs`는 3.4의 곡·반응 형식입니다. 내역 상세에서는 `/lp?view=saved`를 호출합니다. 목록과 상세 모두 마지막 저장본을 표시합니다.
- 취향 답변은 화면 표시 순서를 원래 문항 번호 순으로 되돌린 `가`·`나` 12개입니다. 가라앉음, 예민함, 좋음, 무난함 순으로 3개씩 묶습니다. 응답은 `answers`, 감정별 추천 쪽 `sides`, 저장 시간 `taken_at`(UTC)입니다. 결과가 없으면 GET은 `null`을 반환합니다.
- 잘못된 기록 ID 형식은 **422**입니다. 소유권 검사는 FastAPI가 검증한 ID로 수행하고, 최근 14일 추천곡 제외는 로그인 계정 단위로 계산합니다.

## 3. 구현된 API

| 순서 | Method | 경로 | 정상 상태 코드 | 역할 | 주 사용처 |
|---|---|---|---|---|---|
| 1 | `POST` | `/api/records/analyze` | `201` | 기록 생성 + 감정 분석 + 저장 (3.5) | 프론트엔드 기본 흐름 |
| 2 | `POST` | `/api/records` | `201` | 기록 생성, ID 발급 | 대체 흐름·개발용 |
| 3 | `POST` | `/api/emotions` | `200` | 감정 분석 결과 저장 | 개발·시험용 |
| 4 | `POST` | `/api/recommendations` | `200` | 최종 감정 기반 3곡 추천·저장 | 프론트엔드 |
| 5 | `GET` | `/api/records/{record_id}/lp` | `200` | LP 기록·추천곡·반응 조회 | 프론트엔드 |
| 6 | `PATCH` | `/api/records/{record_id}/songs/{recommend_order}` | `200` | 좋아요·건너뛰기·완청 저장 (3.6.1) | 프론트엔드 |
| 7 | `POST` | `/api/records/{record_id}/engrave` | `200` | 좋아요 곡만 LP에 새기기 (3.6.2) | 프론트엔드 |
| 8 | `POST` | `/api/records/{record_id}/reasons` | `200` | 곡별 추천 이유 한 줄 (3.8) | 프론트엔드 |

**초안 변경 공통 규칙** · 감정 결과, 추천, 곡 반응, 감상 종료, 질문 표시, 기분 응답, 새김 요청에 양의 정수 `draft_version`을 보냅니다. 기록 생성·글 분석·녹음 분석 응답에서 최초 버전을 받고, 감정 결과 저장·재추천 등이 새 버전을 반환하면 그 응답에 해당하는 화면부터 새 버전을 사용합니다. 이전 버전의 변경 요청에는 `409`와 `{"detail":{"code":"stale_draft","message":"기록이 바뀌었어요. 현재 기록을 확인한 뒤 다시 시도해 주세요."}}`를 반환합니다. 초안과 저장본은 그대로 유지되며, 화면은 최신 버전으로 바꿔 같은 요청을 자동 재전송하지 않습니다.

### 3.1. 기록 생성 — `POST /api/records`

**요청 예시**
```json
{"text":"오늘 좀 지쳤어"}
```

**응답 예시 · 201**
```json
{"record_id":123,"draft_version":1,"text":"오늘 좀 지쳤어"}
```

- `text`: 문자열, 최대 2,000자. 기본값은 빈 문자열입니다.
- `expected_draft`는 글 분석 `503` 후 자동으로 다시 저장할 때 사용하는 선택 필드입니다. 오류 응답이 준 `record_date`, `record_id`, `draft_version`을 그대로 보냅니다. 당시 초안이 없었다면 두 ID·버전 값은 `null`입니다.
- 반환된 `record_id`는 이후 요청에 동일하게 사용합니다. 123은 예시이며 실제로는 서버가 발급합니다.
- 한국 날짜 기준 회원당 하루 1건입니다. 같은 날 재기록하면 **같은 ID**를 반환하고 초안의 글·예측 감정·확신도·확률을 새 값으로 바꿉니다. 초안의 확정 감정·추천곡·반응·`flow_ended_at`은 초기화하고 `mood_asked_at`, `mood_after`는 보존합니다. 새 초안이 새김을 마치기 전까지 마지막 저장본은 계정 내역에 남습니다. 이 규칙은 `POST /api/records/analyze`에도 적용됩니다.

### 3.2. 감정 인식 결과 — `POST /api/emotions`

**상현이 전달할 요청 JSON**
```json
{
  "record_id":123,
  "draft_version":1,
  "text":"오늘 좀 지쳤어",
  "probs":{"좋음":0.05,"무난함":0.10,"가라앉음":0.72,"예민함":0.13},
  "emotion":"가라앉음",
  "confidence":"높음"
}
```

**응답 예시 · 200**
```json
{"record_id":123,"draft_version":2,"predicted_emotion":"가라앉음","saved":true}
```

**필드 및 검증 규칙 (현재 `schemas.py`)**

| 필드 | 타입 | 조건 |
|---|---|---|
| `record_id` | 정수 | 0보다 크고, 이미 생성된 ID여야 함 |
| `draft_version` | 정수 | 기록 생성 응답 또는 보고 있는 초안에서 받은 현재 버전 |
| `text` | 문자열 | 최대 2,000자 |
| `probs` | 문자열 → 실수 객체 | `좋음`, `무난함`, `가라앉음`, `예민함` 네 키가 **정확히** 있어야 함 |
| `probs` 각 값 | 실수 | 0~1 |
| `probs` 합계 | 실수 | 1과의 차이가 **0.02 이하** |
| `emotion` | 문자열 | 위 네 감정 중 하나 |
| `confidence` | 문자열 | `높음` / `중간` / `낮음` |

이 응답의 `predicted_emotion`은 **AI 예측 결과**이며, 확정 감정은 아닙니다.

**확신도 산출 기준 (2026-11-16 팀 합의, `ai/emotion/emotion_mapper.py`)**

| 4종 감정 중 최대 확률 | `confidence` | 기본 확인 버튼 |
|---|---|---|
| `0.7 이상` | `높음` | 예측 감정 1개 |
| `0.4 이상, 0.7 미만` | `중간` | 확률 상위 2개 |
| `0.4 미만` | `낮음` | 감정 4개 |

3.2와 3.5의 `높음` 예시는 최대 확률을 `0.72`로 맞췄고 확률 합은 1입니다. `0.62`라면 `중간`입니다. 이 기준은 감정 모델의 산출 규칙이며, 현재 `POST /api/emotions`의 스키마 검증이 확률로 `confidence`를 다시 계산하거나 그 일치 여부를 검사하는 것은 아닙니다.


### 3.3. 3곡 추천 — `POST /api/recommendations`

**요청 JSON**
```json
{"record_id":123,"draft_version":1,"confirmed_emotion":"가라앉음"}
```

계정에 저장된 취향 대신 특정 방향을 쓰려면 선택 항목 `taste_side`를 더합니다.

```json
{"record_id":123,"draft_version":1,"confirmed_emotion":"가라앉음","taste_side":"머무름"}
```

**응답 예시 · 200**

다음은 등록 음원 추천 응답 예시입니다.

```json
{
  "draft_version": 2,
  "songs":[
    {"song_id":"custom_001","brightness":0.2,"energy":0.3,"step":"맞추기","audio_url":"/api/audio/custom_001?u=7&sig=…"},
    {"song_id":"custom_002","brightness":0.22,"energy":0.25,"step":"곁에 머물기","audio_url":"/api/audio/custom_002?u=7&sig=…"},
    {"song_id":"custom_003","brightness":0.28,"energy":0.22,"step":"잔잔하게 마무리","audio_url":"/api/audio/custom_003?u=7&sig=…"}
  ]
}
```

- `confirmed_emotion`: **사용자가 최종 확인한** `좋음` / `무난함` / `가라앉음` / `예민함`.
- `taste_side` (선택): 취향 유형 검사로 정한 그 감정의 쪽. 가라앉음 `위로`/`머무름`, 예민함 `진정`/`발산`, 좋음 `유지`/`증폭`, 무난함 `잔잔`/`전환` (앞쪽이 기본 쪽).
  - 생략하면 계정에 저장된 취향을 사용합니다. 검사 전이거나 요청 값이 `null`이면 기본 쪽으로 추천하고 `tb_record.taste_side`에 `NULL`을 저장합니다.
  - `confirmed_emotion`의 두 쪽이 아니면 **422** (예: 가라앉음 + 발산). 추천곡은 저장하지 않습니다.
  - 같은 날 다시 기록하면(`POST /api/records` 덮어쓰기) `taste_side`도 `NULL`로 비웁니다.
- `songs`: **정확히 3개**.
- `draft_version`: 이번 추천곡에 해당하는 초안 버전입니다. 초안 LP 조회와 새김에 같은 버전을 사용합니다.
- 추천 응답이나 직후의 LP 조회가 끊기면 화면에서 **현재 초안의 추천 이어보기**를 선택할 수 있습니다. 이때 `GET /api/records/{record_id}/lp`로 현재 초안을 읽고, 완성된 추천 3곡과 해당 버전을 확인해 보여 줍니다.
- 각 곡은 `song_id`, `brightness` (0~1), `energy` (0~1), `step`, `audio_url` (로그인 서명이 붙은 서버 상대 경로 또는 `null`)을 반환합니다.
- 기록 날짜(한국 시간) 기준으로 같은 사용자의 최근 14일과 오늘(같은 기록에서 다시 추천받기 전의 곡) 추천곡을 피합니다. 감정별 흐름을 지키는 새 곡 3개를 구성할 수 없을 때만 이전 추천곡을 필요한 최소 개수만큼 포함합니다.
- 단계마다 목표에 가장 가까운 5곡 중 하나를 무작위로 고릅니다. 같은 감정이어도 매번 같은 3곡이 나오지 않습니다. 이전 추천곡·다른 감정으로 분류된 곡은 새 곡·같은 감정의 곡이 있으면 고르지 않습니다.
- 같은 `record_id`로 다시 호출하면 이전 3곡 추천·반응은 **새 결과로 교체**되고 `flow_ended_at`이 초기화됩니다. `mood_asked_at`, `mood_after`는 보존합니다. 같은 날 다른 감정을 시험할 때는 같은 ID로 다시 추천합니다.
- 현재 점수 간 유클리드 거리로 후보를 선택하며, 목표 좌표는 **1차 구현값(검증된 최적값 아님)**입니다.
- 추천 단계:
  - `좋음`·`무난함`: `비슷한 분위기 1` → `비슷한 분위기 2` → `비슷한 분위기 3`
  - `가라앉음`: `맞추기` → `조금 밝게` → `더 밝게`
  - `예민함`: `맞추기` → `에너지 낮추기` → `차분하고 조금 밝게`
  - 다른 쪽 (`taste_side`): `머무름` `맞추기` → `곁에 머물기` → `잔잔하게 마무리` / `발산` `맞추기` → `쏟아내기` → `끝까지 쏟아내기` / `증폭` `맞추기` → `더 신나게` → `끌어올리기` / `전환` `맞추기` → `조금 밝게` → `활기차게`
- **예민함 무작위 추천 (PR #115)**: `confirmed_emotion`이 `예민함`이면 위 점수 흐름 대신 **`backend/app/random_songs.json`에 적은 분노·불안 곡 46곡**(`custom_151`~`custom_196`) 중 음원이 등록돼 있고 현재 접속에서 재생할 수 있는 곡에서 3곡을 무작위로 고릅니다. 음원 폴더 구조가 아니라 곡 ID로 고르므로, 음원이 하위 폴더 없이 한곳에 있는 PC·서버에서도 같게 동작합니다. 목록을 바꾸려면 이 파일을 고치고 서버를 다시 켭니다.
  - 최근 14일·오늘 추천곡은 새 곡이 모자랄 때만 다시 고릅니다.
  - 취향 쪽(`진정`/`발산`)과 상관없이 고르며, `step`은 `예민한 분위기 1` → `예민한 분위기 2` → `예민한 분위기 3`입니다. `taste_side`는 그대로 `tb_record`에 저장합니다.
  - 이 곡들은 모델 점수가 없어 `brightness`·`energy`가 모두 **0.5**(점수 아님)이고, `tb_song`에 음원 목록의 제목·가수와 `label_type = 'lp_base_unscored'`로 저장합니다.
  - 재생할 수 있는 목록 곡이 3곡 미만이거나 목록 파일이 잘못된 환경(음원을 등록하지 않은 PC 등)에서는 서버 로그에 경고를 남기고 위의 점수 추천으로 돌아갑니다.
  - 취향 검사 결과 화면의 예민함 줄은 쪽과 상관없이 "분노·불안 곡을 골고루 들어요"로 보입니다.

### 3.4. LP 기록·추천곡·반응 조회 — `GET /api/records/{record_id}/lp`

- 감상·추천 진행 중에는 `GET /api/records/123/lp` 또는 `?view=draft`를 사용합니다. 초안의 글·추천곡·반응과 `draft_version`을 반환합니다.
- 내역 상세와 새김 성공 직후에는 `GET /api/records/123/lp?view=saved`를 사용합니다. 마지막으로 새긴 글·추천곡·반응을 반환하며, 저장본이 아직 없으면 **404**입니다. 저장본 응답에는 `draft_version`이 없습니다.

**응답 예시 · 200**
```json
{
  "record_id": 123,
  "draft_version": 2,
  "text": "오늘 좀 지쳤어",
  "confirmed_emotion": "가라앉음",
  "mood_after": null,
  "songs": [
    {
      "song_id": "deam_1146",
      "brightness": 0.2,
      "energy": 0.3,
      "step": "맞추기",
      "recommend_order": 1,
      "title": null,
      "artist": null,
      "is_liked": true,
      "is_skipped": false,
      "is_completed": true,
      "is_engraved": false
    },
    {
      "song_id": "deam_1147",
      "brightness": 0.45,
      "energy": 0.325,
      "step": "조금 밝게",
      "recommend_order": 2,
      "title": null,
      "artist": null,
      "is_liked": false,
      "is_skipped": false,
      "is_completed": true,
      "is_engraved": false
    },
    {
      "song_id": "deam_1355",
      "brightness": 0.6625,
      "energy": 0.35,
      "step": "더 밝게",
      "recommend_order": 3,
      "title": null,
      "artist": null,
      "is_liked": false,
      "is_skipped": true,
      "is_completed": false,
      "is_engraved": false
    }
  ],
  "note": "LP 새김은 POST /api/records/{record_id}/engrave 로 합니다(좋아요 곡만)."
}
```

곡별 `recommend_order`는 1~3, 반응 필드는 JSON 불리언입니다. `title`, `artist`는 메타데이터 입력 전에는 `null`입니다. 추천 전에는 `confirmed_emotion=null`, `songs=[]`일 수 있으며, 기록이 없으면 `404`입니다.

좋아요·건너뛰기·완청 저장 및 좋아요 곡 LP 새김은 3.6을 참고합니다. LP 응답의 `mood_after`에는 서버에 저장된 감상 후 응답이 포함되며, 저장 전에는 `null`입니다.

### 3.5. 글 감정 분석 + 기록 생성 — `POST /api/records/analyze` (추가 경로, 상현)

화면이 이 경로를 **한 번만** 부르면 `기록 생성 → 감정 분석 → 감정 결과 저장`이 서버 안에서 끝납니다. 같은 날 재기록 시 3.1의 덮어쓰기 규칙이 적용됩니다.

**요청 JSON** (`POST /api/records`와 같음)
```json
{"text":"오늘 좀 지쳤어"}
```

**응답 예시 · 201** (`POST /api/emotions` 요청과 같은 감정 결과 양식)
```json
{
  "record_id":124,
  "draft_version":1,
  "text":"오늘 좀 지쳤어",
  "probs":{"좋음":0.02,"무난함":0.03,"가라앉음":0.23,"예민함":0.72},
  "emotion":"예민함",
  "confidence":"높음"
}
```

- `emotion`은 **AI 예측**입니다. 화면은 `confidence`에 따라 확인 버튼을 보여 주고(높음: 1개 / 중간: 상위 2개 / 낮음: 4개), 사용자가 고른 감정을 `POST /api/recommendations`의 `confirmed_emotion`으로 보냅니다.
- 저장 위치는 `/api/emotions`와 같습니다(DB v5 `tb_record`의 `emotion_pred`, `confidence_level`, `emotion_probs`).
- **실패 처리:** 감정 분석이 성공했을 때만 기록과 감정을 **한 번에** 저장합니다. 실패하면 아무것도 저장하지 않습니다.
- 분석 시작 시 확인한 초안과 저장 직전 초안을 비교합니다. 분석 중 다른 요청이 초안을 바꾸거나 한국 날짜가 바뀌면 `409 stale_draft`를 반환합니다. 녹음 분석에도 동일하게 적용합니다.

| 상태 코드 | 원인 | 화면 처리 제안 |
|---|---|---|
| `422` | 빈 글, 2,000자 초과 (모델이 없어도 먼저 검사) | 글 다시 입력 |
| `422` (`detail.code` = `"risk_text"`) | 위험 표현이 있는 글. 모델 실행·저장 전에 막고 아무것도 저장하지 않음 (`/api/records`, `/api/records/voice`, `/api/emotions`도 같음) | 109 안내 화면 |
| `409` | 분석 중 초안이나 기록 날짜 변경 | 현재 기록 확인 |
| `503` | 감정 모델·AI 패키지 없음, 모델 실행 오류 | `detail.expected_draft`를 함께 보내 글을 기록한 뒤 감정 직접 선택 |
| `500` | 모델 결과가 감정 결과 양식과 다름 | 서버 로그 확인 (저장 안 됨) |

**실행 조건**
- `ai/requirements.txt`를 모두 설치하려면 파이썬 **3.12 이상**이 필요합니다(`av` 조건). 실제로 확인한 버전은 3.14.7입니다(상현 GPU 컴퓨터).
- 감정 분석까지 쓰려면 `torch`·`transformers`가 설치된 가상환경에서 서버를 실행해야 합니다. 설치 방법은 `ai/requirements.txt` 맨 위 설명을 따릅니다.
- 모델 폴더는 환경 변수 `MOODWAVE_MODEL_DIR`로 지정합니다. 없으면 `C:\work\moodwave_data\models\klue-bert-base-sentiment`를 씁니다.
- 두 번째 모델(KcELECTRA 4종 미세조정) 폴더는 `MOODWAVE_KC_MODEL_DIR`로 지정합니다. 없으면 `C:\work\moodwave_data\models\kcelectra-moodwave4`를 씁니다. 폴더가 있으면 확신도가 "높음"이 아닐 때만 두 모델의 확률을 평균합니다. 폴더가 없거나 읽기·실행에 실패하면 공개 모델 하나로 동작합니다(결과 양식은 같음). 학습·평가 기록은 `docs/EMOTION_KCELECTRA.md`.
- 모델은 서버가 켜질 때 한 번만 불러옵니다(약 2초). 이후 글 한 줄 분석은 수 ms입니다(상현 GPU 컴퓨터 기준).
- 패키지나 모델이 없어도 서버와 감정 분석 이외의 API, pytest는 정상 동작합니다. 이때 서버 터미널에 `감정 분석 꺼짐: ...` 경고가 한 줄 나옵니다.

### 3.5.1. 녹음 감정 분석 + 기록 생성 — `POST /api/records/voice` (추가 경로, 상현)

녹음 파일을 보내면 `받아쓰기 → 글 감정 분석 → 목소리 감정과 결합 → 기록·감정 저장`이 서버 안에서 끝납니다. 목소리 분석이나 결합 결과 검증에 실패하면 글 감정 결과를 저장합니다. 응답, 저장 위치, 같은 날 덮어쓰기 규칙은 3.5와 **같습니다**(서버 안에서 같은 함수를 씀). `text`에는 받아쓴 글이 들어갑니다.

**요청:** 녹음 파일을 요청 본문에 **그대로**(raw body) 보냅니다. multipart(`FormData`)가 아닙니다.
```js
// MediaRecorder로 모은 Blob을 그대로 보냄
fetch(`${base}/api/records/voice`, {
  method: "POST",
  headers: {"Content-Type": blob.type, Authorization: `Bearer ${token}`},
  body: blob,
});
```
- 형식: webm(opus), wav, m4a 등 ffmpeg가 읽는 형식이면 됩니다. `Content-Type`은 참고용이고 서버가 내용으로 판단합니다.
- 크기: **3MB 이하** (10초 wav 48kHz 스테레오 약 1.9MB). 길이는 앞 **10초**만 받아씁니다.
- 녹음 원본은 메모리에서만 처리하고 **디스크에 쓰지 않습니다.** 응답 후 남지 않습니다(multipart 임시 파일도 없음).

**응답 · 201:** 3.5와 같은 감정 결과 양식.

| 상태 코드 | 원인 | 화면 처리 제안 |
|---|---|---|
| `400` | 빈 본문, 읽을 수 없는 녹음 파일 | 다시 녹음 |
| `413` | 3MB 초과 | 다시 녹음 (10초 제한 확인) |
| `422` | 말소리 없음(무음·고른 잡음), 받아쓴 글이 빔 | 다시 녹음 또는 글로 기록 |
| `422` (`detail.code` = `"risk_text"`) | 받아쓴 글에 위험 표현이 있음. 저장하지 않음 | 109 안내 화면 |
| `422` (`detail.code` = `"uncertain_transcript"`) | 인사말 한 마디만 받아씀. `detail.text`에 받아쓴 글, `detail.message`에 안내 문구 반환 | 받아쓴 글을 보여 줍니다. [이대로 기록하기]를 누르면 감정 직접 선택 화면으로 이동하고, 감정을 확정하면 `POST /api/records`와 `POST /api/recommendations`를 호출합니다. |
| `409` (`detail.code` = `"stale_draft"`) | 녹음 요청을 처리하는 동안 초안이나 기록 날짜가 바뀜 | 현재 기록 확인 |
| `503` | 받아쓰기나 글 감정 분석에 필요한 모델·패키지가 없거나 모델 실행 오류 | 글로 기록(3.5) 또는 `POST /api/records` 후 감정 버튼 4개 |
| `500` | 글 감정 모델 결과가 감정 결과 양식과 다름 | 서버 로그 확인 |

음성 요청이 실패하면 오늘의 기존 기록과 추천곡을 그대로 유지합니다.

**무음 처리**

1. 30ms 조각별 소리 크기의 큰 쪽과 조용한 쪽을 비교합니다. 비율이 3.0 미만이면 말소리 없음으로 처리합니다. 실제 크롬 무음은 2.8, 데이터셋 정상 발화 최솟값은 3.3이었습니다.
2. `구독과 좋아요 부탁드립니다` 또는 `시청해 주셔서 감사합니다`와 문장 전체가 같거나 `한글자막`으로 시작하면 빈 글로 처리하고 422를 반환합니다.
3. `고마워요`, `감사합니다`, `수고하셨습니다` 중 한 마디만 받아쓰면 `uncertain_transcript`를 반환합니다. 사용자가 내용을 확인하고 감정을 확정한 뒤에 기록합니다.

**실행 조건**
- 파이썬 **3.12 이상**(`av` 19.0.2 조건), `ai/requirements.txt`의 `av`. ffmpeg는 `av` 안에 들어 있어 따로 설치하지 않습니다.
- 모델: GPU면 `large-v3-turbo`, 없으면 `base`. 환경 변수 `MOODWAVE_STT_MODEL`로 바꿉니다. 모델 파일은 `C:\work\moodwave_data\hf_cache\hub`(환경 변수 `MOODWAVE_HF_CACHE`)에 받습니다.
- 서버가 켜질 때 받아쓰기 모델도 미리 불러옵니다(GPU 약 3~9초). 실패하면 이 경로만 503이고 서버 터미널에 `받아쓰기 꺼짐: ...`이 나옵니다.

**측정 (11/19)**
- 장비: Intel i7-12700, RAM 16GB, NVIDIA RTX 5060 Ti / Python 3.14.7, torch 2.15.0+cu132, transformers 5.22.2, av 19.0.2
- GPU `large-v3-turbo` fp16, 미리 불러온 뒤, 6.4초 webm 녹음 1개: 요청 → 응답 **0.25초** (본문 읽기 + 해독 + 받아쓰기 + 글 감정 + DB 저장. 네트워크 전송 제외, 같은 컴퓨터 안 시험 클라이언트)
- CPU `base` fp32: 받아쓰기만 평균 1.64초 (S3, 녹음 30개 평균 7.1초, 준비 실행 1회 뒤, 파일 해독·글 감정 제외)

### 3.6. 추천곡 반응·LP 새김 및 UI 연동 — DB v5 기준

PR #10으로 main에 통합된 `backend/app/main.py`, `backend/app/schemas.py`, `backend/app/schema.sql` 기준입니다.

#### 3.6.1. 추천곡 반응 저장 — `PATCH /api/records/{record_id}/songs/{recommend_order}`

**요청 예시** (1번 곡에 좋아요)

```json
{"draft_version":2,"is_liked":true}
```

**응답 예시 · 200**

```json
{"record_id":123,"recommend_order":1,"song_id":"deam_1146","is_liked":true,"is_skipped":false,"is_completed":false,"is_engraved":false}
```

- `record_id`는 양의 정수, `recommend_order`는 추천 순서 1~3입니다.
- `is_liked`, `is_skipped`, `is_completed` 중 하나 이상을 보냅니다. 보낸 필드만 바꾸고, 생략하거나 `null`인 필드는 기존 값을 유지합니다. 유효한 값이 하나도 없으면 `422`입니다. `false`는 값을 끄는 요청입니다.
- 좋아요와 건너뛰기, 건너뛰기와 완청은 동시에 참일 수 없습니다(`409`, 변경 없음). SQLite CHECK 제약도 같은 조합을 막습니다.
- 좋아요를 취소하면 `is_engraved`도 `false`가 됩니다. 좋아요를 켜는 것만으로 새겨지지는 않습니다. `is_engraved`는 이 PATCH의 수정 필드가 아니며 새기기 API로 설정합니다.

| 상태 | 원인 |
|---|---|
| `404` | 해당 기록·추천 순서의 곡이 없음 |
| `409` | 초안 버전 불일치 또는 기존 상태와 합친 결과에 좋아요+건너뛰기 또는 건너뛰기+완청이 동시에 참 |
| `422` | 잘못된 ID·순서·필드 타입 또는 유효한 반응 필드가 없음 |

#### 3.6.2. 좋아요 곡 LP 새김 — `POST /api/records/{record_id}/engrave`

화면이 보고 있는 초안의 `draft_version`을 요청 본문에 보냅니다. 예를 들어 `{"draft_version":2,"recommend_orders":[1,3]}`은 해당 추천 순서 중 좋아요한 곡만 새깁니다. `recommend_orders`를 생략하면 좋아요 곡을 모두 새기며, ‘기록만 저장하기’는 빈 배열을 보냅니다.

확정 감정이 있으면 새긴 곡을 해당 회원의 감정 LP에도 편입합니다. 기록 저장본과 LP 변경은 같은 트랜잭션에서 처리합니다. 현재 LP 조회와 교체 규칙은 3.9.7절을 따릅니다.

재기록하거나 감정 결과·추천 목록을 갱신하면 초안 버전이 바뀝니다. 새김 요청의 버전이 현재 초안과 다르면 **409**를 반환하고 저장본과 초안을 그대로 둡니다. 화면은 저장을 누르기 직전에 새 버전을 자동으로 가져오지 않고, 사용자가 검토한 초안의 버전을 보냅니다.

**응답 예시 · 200** (좋아요한 곡은 1번뿐인 상태)

```json
[
  {"record_id":123,"recommend_order":1,"song_id":"deam_1146","is_liked":true,"is_skipped":false,"is_completed":true,"is_engraved":true},
  {"record_id":123,"recommend_order":2,"song_id":"deam_1147","is_liked":false,"is_skipped":false,"is_completed":true,"is_engraved":false},
  {"record_id":123,"recommend_order":3,"song_id":"deam_1355","is_liked":false,"is_skipped":true,"is_completed":false,"is_engraved":false}
]
```

응답은 추천 순서로 정렬한 3.6.1 형식의 배열입니다. 기록은 있지만 추천 전이면 빈 배열 `[]`, 기록이 없으면 `404`, 양의 정수가 아닌 ID면 `422`입니다. 감상 종료·질문 표시·기분 저장은 자동 실행하지 않습니다.

#### 3.6.3. UI 연동 원칙

**MVP 완청 판정:** 플레이어의 `onEnded`에서 실제 재생 구간을 합산합니다. 허용 오차는 곡 길이의 3%, 최대 0.75초이며 큰 구간을 건너뛰면 완청으로 기록하지 않습니다.

| 경계 사례 | 프론트엔드 처리 | 저장 결과 |
|---|---|---|
| 이전에 건너뛴 곡을 다시 끝까지 재생 (`onEnded`) | 같은 PATCH 본문에 `{"is_skipped":false,"is_completed":true}`를 함께 전송합니다. `{"is_completed":true}`만 보내면 기존 건너뛰기 값이 남아 `409`입니다. | `is_skipped=false`, `is_completed=true` |
| 좋아요한 곡에서 건너뛰기 (2026-11-19 확정: 한쪽을 누르면 다른 쪽이 풀림) | 같은 PATCH 본문에 `{"is_liked":false,"is_skipped":true}`를 함께 전송합니다. `{"is_skipped":true}`만 보내면 기존 좋아요가 남아 `409`입니다. 이미 완청한 곡이면 아래 행이 우선이라 보내지 않습니다. | `is_liked=false`, `is_skipped=true`, `is_engraved=false` |
| 건너뛴 곡에서 좋아요 (2026-11-19 확정) | 같은 PATCH 본문에 `{"is_liked":true,"is_skipped":false}`를 함께 전송합니다. | `is_liked=true`, `is_skipped=false` |
| 이미 완청한 곡을 다시 재생하다가 건너뛰기 | 프론트는 해당 곡의 건너뛰기 PATCH를 전송하지 않습니다. 완청을 취소하는 PATCH도 보내지 않습니다. | 기존 `is_completed=true`, `is_skipped=false` 유지 |

**409 응답 처리** · 초안 버전 불일치(`detail.code = "stale_draft"`)는 현재 기록을 다시 확인하도록 안내합니다. 반응 조합 충돌일 때는 같은 버전의 LP를 다시 조회해 상태를 맞춥니다.


### 3.7. 감상 종료·감상 후 기분

DB v5의 `flow_ended_at`, `mood_asked_at`, `mood_after`를 사용합니다.

#### 3.7.1. 호출 순서와 공통 규칙

1. 기존 API로 기록·사용자 확정 감정·추천 3곡을 준비합니다.
2. 곡별 완청·건너뛰기는 DB v5 곡별 반응 PATCH로 저장하고 응답을 기다립니다. 완청 저장에 실패하면 **감상 마치기**에서 실패한 곡만 다시 저장합니다. 다시 실패하면 저장에 성공한 반응만으로 감상을 끝낼 수 있습니다.
3. 사용자가 곡 반응 화면에서 **감상 마치기**를 누르면 `POST /api/records/{record_id}/flow/end`를 호출합니다. 이 요청 자체는 곡별 반응을 변경하지 않습니다.
4. 응답의 `should_ask_mood`가 `true`이면 질문 표시 직전에 `POST /api/records/{record_id}/mood-question`을 호출합니다. 이 요청에서 표시를 허용받은 경우에만 질문을 띄웁니다.
5. 사용자가 답하거나 명시적으로 질문을 건너뛰면 `PATCH /api/records/{record_id}/mood-after`로 저장합니다. `GET /api/records/{record_id}/post-listening`으로 상태를 조회할 수 있고, LP를 열면 서버에 저장된 응답을 표시합니다. 같은 탭에서 응답 또는 LP 저장 화면을 새로고침하면, 서버에 응답이 저장된 기록의 LP 저장 단계를 복구합니다.

| Method | 경로 | 정상 상태 | 역할 |
|---|---|---|---|
| `GET` | `/api/records/{record_id}/post-listening` | `200` | 현재 종료·질문·응답 상태 조회, DB 변경 없음 |
| `POST` | `/api/records/{record_id}/flow/end` | `200` | 흐름 종료 기록, 질문 대상 여부 반환 |
| `POST` | `/api/records/{record_id}/mood-question` | `200` | 하루 한 번 질문 표시 권한 확보 및 시각 기록 |
| `PATCH` | `/api/records/{record_id}/mood-after` | `200` | 감상 후 응답 또는 명시적 무응답 저장 |

- `record_id`는 0보다 큰 정수이며 로그인 계정 소유의 기록만 접근할 수 있습니다.
- GET과 두 POST에는 요청 본문이 없습니다. PATCH에는 아래 JSON만 보냅니다.
- 시각은 클라이언트가 보내지 않고 서버가 정합니다. 응답은 UTC ISO 8601 문자열(`2026-11-17T03:00:00Z`), 미설정은 `null`입니다. 하루 구분은 기존 `record_date`의 한국 날짜를 따릅니다.
- 완료한 서로 다른 `song_id` 수를 `completed_song_count`로 계산합니다. 같은 곡의 반복 재생·PATCH 재시도는 중복으로 세지 않으며 좋아요·건너뛰기·재생 실패를 완청으로 추정하지 않습니다.
- 질문 대상은 **사용자 확정 감정이 `가라앉음` 또는 `예민함`이고, 흐름 종료 시각이 있으며, 현재 추천곡 중 2곡 이상 완청했고, 질문 표시 기록과 응답이 모두 없는 경우**입니다. AI 예측 감정으로 판정하지 않습니다.
- `should_ask_mood`는 위 조건의 계산 결과이며, 조회·종료 응답의 `true`만으로 질문을 표시하지 않습니다. 실제 표시 권한은 `mood-question`에서 원자적으로 확보합니다.

#### 3.7.2. 상태 조회와 흐름 종료

**GET 응답 예시 · 200** (흐름 종료 전, 완청 2곡)

```json
{
  "record_id": 123,
  "draft_version": 2,
  "flow_ended_at": null,
  "completed_song_count": 2,
  "should_ask_mood": false,
  "mood_asked_at": null,
  "mood_after": null
}
```

`POST /api/records/123/flow/end`의 요청 본문은 `{"draft_version":2}`입니다. 응답 필드는 상태 조회와 같습니다. 종료 후에는 `flow_ended_at`이 채워지고 질문 조건을 만족하면 `should_ask_mood`가 `true`입니다.

- 확정 감정과 추천 3곡이 준비되지 않았으면 종료 요청은 `409`입니다. 준비됐으면 완청 0~1곡인 경우에도 흐름은 종료하며 질문은 생략합니다.
- 처음 요청만 `flow_ended_at`을 기록합니다. 반복 요청은 최초 시각을 유지하고 현재 상태를 반환합니다. 질문 표시·응답·LP 새김을 자동 실행하지 않습니다.
- 조회 시 완청 수나 질문 대상 여부는 별도 저장값이 아니라 현재 추천곡 상태로 계산합니다. 종료 후 반응 수정으로 조건이 달라져도 이미 기록된 질문·응답은 취소하지 않습니다.
- 종료 요청은 화면에서 보낸 종료 이벤트를 신뢰하는 MVP입니다. 실제 재생시간 검증은 후속 범위입니다.

#### 3.7.3. 질문 표시 — `POST /api/records/{record_id}/mood-question`

요청 본문은 `{"draft_version":2}`입니다.

**응답 예시 · 200** (최초로 표시 권한을 얻은 요청)

```json
{
  "record_id": 123,
  "draft_version": 2,
  "show_question": true,
  "mood_asked_at": "2026-11-17T03:00:00Z",
  "mood_after": null
}
```

- 질문 대상 조건을 서버에서 다시 검사하고, 조건 확인과 `mood_asked_at` 최초 저장을 같은 트랜잭션으로 처리합니다. 동시 요청 중 하나만 `show_question=true`를 받습니다.
- 질문이 이미 기록돼 있으면 `200`, `show_question=false`와 기존 시각·응답을 반환합니다. 재시도는 시각을 바꾸거나 질문을 다시 열지 않습니다. 이 경우 현재 완청 수·감정이 바뀌었더라도 중복 요청으로 처리합니다.
- 아직 질문 기록이 없고 대상 조건을 만족하지 않으면 `409`이며 아무것도 저장하지 않습니다.
- 화면 문구는 **“음악을 듣고 난 지금 기분은 어떤가요?”**이고, 아래 세 응답과 별도의 “건너뛰기”를 제공합니다.
- `mood_asked_at`은 **서버의 최초 표시 허용 시각**입니다. 표시가 허용됐고 응답이 비어 있으면 화면 복구 또는 감상 마치기에서 기존 질문으로 돌아갈 수 있습니다. 표시 시각은 새로 기록되지 않습니다.

#### 3.7.4. 기분 저장 — `PATCH /api/records/{record_id}/mood-after`

**요청 예시**

```json
{"draft_version":2,"mood_after":"조금 나아졌어요"}
```

**응답 예시 · 200**

```json
{
  "record_id": 123,
  "draft_version": 2,
  "mood_asked_at": "2026-11-17T03:00:00Z",
  "mood_after": "조금 나아졌어요"
}
```

| 입력값 | 의미 |
|---|---|
| `조금 나아졌어요` | 사용자가 직접 선택한 응답 |
| `그대로예요` | 사용자가 직접 선택한 응답 |
| `더 무거워졌어요` | 사용자가 직접 선택한 응답 |
| `무응답` | 사용자가 명시적으로 “건너뛰기”를 선택함 |

- `mood_after`는 필수이며 위 네 문자열만 허용합니다. 빈 본문·누락·`null`·그 외 문자열은 `422`입니다. 시간·감정·임의의 추가 필드는 받지 않습니다(`422`).
- `mood_asked_at`이 없으면 `409`입니다. 서버가 질문을 자동 기록하거나 사용자 응답을 추정하지 않습니다.
- 최초 응답만 저장합니다. 같은 값 재전송은 `200`으로 기존 결과를 반환하고, 이미 저장된 값과 다른 값으로 변경하려 하면 `409`입니다. 이 확인과 저장도 하나의 트랜잭션으로 처리합니다.
- 질문을 닫거나 연결이 끊긴 경우에는 `mood_after=null`로 남습니다. 같은 탭의 복구 정보에는 미제출 선택지를 보관하며 서버가 이미 받은 응답은 다시 저장하지 않습니다.
- 같은 날 재기록·재추천 이후에도 표시 기록이 있고 응답이 `null`이면 기존 질문에 대한 응답을 받을 수 있습니다. 이때 현재 감정·완청 조건을 다시 요구하지 않습니다. 이미 답변했다면 기존 응답을 보존합니다.

#### 3.7.5. 예외·동일 날짜 재시작·검증 기준

| 상태 | 적용 범위와 원인 | 처리 |
|---|---|---|
| `404` | 네 API 공통: 기록이 없음 | 기록부터 다시 확인 |
| `422` | 네 API 공통: 잘못된 ID. PATCH: 허용하지 않는 본문 | 입력 수정, DB 변경 없음 |
| `409` | 종료: 감정·추천곡 미준비. 질문: 최초 표시 조건 미충족. 응답: 질문 전 저장·기존 응답 변경 | 상태를 다시 조회, DB 변경 없음 |

초안 버전이 달라진 경우 3절의 `stale_draft` 오류를 반환합니다. 다른 오류 본문은 `{"detail":"오류 설명"}` 형태이며 `422`는 FastAPI 검증 오류 배열입니다. 상태 재조회로 응답을 복구할 때는 같은 `draft_version`의 응답만 사용합니다.

같은 날 재기록·재추천 시 기존 코드대로 `flow_ended_at`을 초기화하고 질문·응답은 보존합니다. 다음 날에는 다른 `record_id`가 생성돼 질문 상태가 새로 시작됩니다. 질문 횟수는 회원·기록 날짜당 최대 한 번의 **표시 허용**이며, 세션당 한 번이 아닙니다.

**MVP 제한:** 같은 기록을 재추천해도 `record_id`는 같고 흐름 버전이 없습니다. 화면은 이전 재생을 중지하고 곡별 PATCH·종료 요청이 끝난 뒤에만 재기록·재추천해야 합니다. 여러 탭·지연된 이전 요청을 서버에서 완전히 구별하려면 별도 흐름 ID 또는 버전 검증이 필요하며 후속 과제입니다.

**검증 기준**

- 확정 감정 4종 × 완청 0·1·2·3곡 × 종료 전후의 질문 대상 경계 확인
- AI 예측과 확정 감정이 다를 때 확정 감정 기준 판정, 반복 완청은 중복 집계하지 않음
- 질문 대상이 아니어도 종료 가능, 추천 전 종료는 `409`, 종료 재시도 시 최초 시각 보존
- 조회만으로 DB가 바뀌지 않음, 질문 동시 요청·재시도 중 최초 하나만 표시 허용
- 질문 전 응답·다른 값 덮어쓰기 `409`, 같은 값 재시도 `200`, 잘못된 응답 `422`
- 명시적 건너뛰기만 `무응답` 저장, 단순 종료는 `null` 유지
- 동시 응답도 최초 하나만 저장, 실패한 요청은 DB 변경 없음
- 같은 날 재기록·재추천 후 질문·응답 보존, 다음 날 새 기록, 서버 재시작 후 상태 유지
- 기존 곡별 409·LP 새김·감정 분석 대체 흐름과 전체 pytest·Ruff 통과

### 3.8. 곡별 추천 이유 — `POST /api/records/{record_id}/reasons` (추가 경로, 상현)

추천을 받은 뒤 화면이 **기다리지 않고** 부릅니다. 추천 화면은 단계 이름(`step`)으로 먼저 보이고, 응답이 오면 이유 칸만 바꿉니다. 설계: `docs/superpowers/specs/2026-11-24-recommendation-reason-agent-design.md`

- 요청 본문 없음
- Claude API 에이전트가 도구 3개(오늘 감정, 추천 3곡의 순서·단계·밝기·에너지, 최근 7일의 날짜별 감정)로 사실을 확인한 뒤 곡마다 한 줄을 씁니다. **일기 원문과 `song_id`는 보내지 않습니다**
- 검사기(형식·금지 표현·사실 확인)를 통과하지 못하거나, 키가 없거나, 10초 안에 끝나지 않으면 템플릿 문장을 돌려줍니다 (`source: "template"`). 템플릿의 비교 표현이 실제 밝기·에너지와 맞지 않으면 그 줄만 비교 없는 문장으로 바꿉니다
- 예민함 무작위 추천(`예민한 분위기 1~3`)의 템플릿은 밝기·에너지 흐름을 말하지 않습니다: "지금의 날 선 기분과 닮은 곡으로 시작해요." → "비슷하게 센 분위기의 곡으로 이어가요." → "같은 결의 곡으로 오늘을 마무리해요."
- 이 곡들의 밝기·에너지(0.5)는 점수가 아닌 임시값이라 에이전트의 `get_songs`에는 `null`로 보내고, 밝기·에너지를 말하지 말라고 안내합니다. 검사기에는 저장된 값을 그대로 넘겨 비교 표현을 거릅니다.
- 기록 글에 위험 표현이 있으면 LLM을 부르지 않고 `risk: true`. 화면은 109 안내 화면으로 보냅니다
- 결과는 **DB에 저장하지 않습니다**. 같은 기록으로 다시 부르면 다시 만듭니다

```json
{
  "source": "agent",
  "risk": false,
  "reasons": [
    {"recommend_order": 1, "song_id": "deam_2", "text": "지금 마음처럼 낮고 잔잔한 곡으로 시작해요."},
    {"recommend_order": 2, "song_id": "deam_3", "text": "밝기를 조금 올려 천천히 이어가요."},
    {"recommend_order": 3, "song_id": "deam_4", "text": "한결 밝은 곡으로 오늘을 마무리해요."}
  ]
}
```

- `song_id`: 그사이 같은 기록으로 다시 추천받아 곡이 바뀌었으면 화면이 이 응답을 버릴 수 있게 넣었습니다
- `401`: 유효한 세션 없음 / `404`: 기록이 없거나 다른 계정의 기록 / `409`: 아직 추천 전 / `422`: 잘못된 `record_id`

### 3.9. 로그인·내 기록·내 취향 (PR #46 서버 기준)

이 절은 [PR #46의 서버 구현](https://github.com/archi9718-do/commit5-music-diary/pull/46)에 화면을 연동할 때 사용합니다. 로그인 서버와 화면을 함께 적용하기 전에는 2.1절의 참여자 코드 방식이 현재 `main`의 기준입니다. 화면 상태 및 토큰 관리 원칙은 [로그인 설계](docs/superpowers/specs/2026-11-27-login-design.md)의 5.2절을 따릅니다.

#### 3.9.1. 공통 규칙

- 인증이 필요한 경로인 `/api/auth/logout`, `/api/me*`, `/api/records*`, `/api/emotions`, `/api/recommendations`에 `Authorization: Bearer <token>`을 붙입니다.
- `/health`, `/api/auth/signup`, `/api/auth/login`에는 Bearer 토큰이 필요 없습니다.
- 등록 음원 목록 `GET /api/audio`는 Bearer 토큰이 필요합니다. 재생 `GET·HEAD /api/audio/{audio_id}`는 `<audio>`가 헤더를 보낼 수 없어서 토큰 대신 API가 준 `audio_url`의 서명(`u`, `sig`)으로 로그인을 확인합니다. 아래 [등록 음원 추천과 재생](#등록-음원-추천과-재생)을 봅니다.
- 토큰이 없거나 유효하지 않으면 **401** `{"detail": "로그인이 필요합니다."}`와 `WWW-Authenticate: Bearer`를 반환합니다. 토큰의 유효 기간은 30일입니다. 같은 계정으로 다시 로그인하면 기존 토큰이 무효가 됩니다. 화면에서 세션 만료를 확인하면 상태와 저장소를 비우고 로그인 화면으로 이동합니다.
- 존재하지 않거나 다른 계정의 `record_id`는 **404**입니다. ID 형식이 잘못되면 **422**입니다.
- 서버 오류 응답의 `detail`은 문자열 또는 `code`·`message`를 갖는 객체일 수 있습니다. FastAPI 필드 검증 오류의 `detail`은 배열입니다.
- CORS는 `Authorization`과 `PUT`을 허용하고 `Retry-After`를 브라우저에 노출합니다. `X-Participant`를 허용 헤더에서 제거하므로 화면에서도 해당 헤더 전송을 중단하고 서버와 화면을 함께 적용합니다.

#### 3.9.2. 가입·로그인·로그아웃

| Method | 경로 | 요청 | 정상 응답 |
|---|---|---|---|
| `POST` | `/api/auth/signup` | `{"login_id": "eval01", "password": "<비밀번호>"}` | **201** `{"token": "<token>", "login_id": "eval01"}` (가입하고 바로 로그인) |
| `POST` | `/api/auth/login` | 가입과 같은 형식 | **200** 가입과 같은 응답 |
| `POST` | `/api/auth/logout` | 본문 없음, 헤더에 유효한 토큰 | **204** (본문 없음) |
| `GET` | `/api/me` | 본문 없음 | **200** `{"login_id": "eval01"}` |

- `login_id`는 영문 대·소문자·숫자 4~20자(`^[A-Za-z0-9]{4,20}$`, 대소문자 구분), `password`는 8~64자입니다. 형식 오류는 **422**입니다.
- 가입 아이디가 이미 있으면 **409** `{"detail": "이미 사용 중인 아이디예요."}`를 반환합니다.
- 아이디가 없거나 비밀번호가 틀리면 **401** `{"detail": "아이디나 비밀번호가 맞지 않아요"}`를 반환합니다. 화면은 로그인 오류를 폼에서 표시합니다.
- 같은 아이디로 5번 연속 실패하면 5분 동안 **429** `{"detail": "로그인 시도가 너무 많아요. 잠시 후 다시 시도해 주세요."}`와 초 단위 `Retry-After`를 반환합니다. 로그인에 성공하면 실패 횟수를 초기화합니다.
- 로그아웃은 요청 토큰의 세션만 삭제하고 기록과 취향을 유지합니다. 토큰이 없거나 이미 무효면 **401**입니다. 화면은 **204**에서 JSON 파싱을 건너뛰고, 이미 **401**인 경우에도 로컬 로그인 상태를 정리합니다.
- 토큰은 화면 메모리와 그 탭의 `sessionStorage`에만 보관합니다(새로고침하면 유지, 페이지를 떠난 지 10분이 지나면 버리고 로그아웃). 응답의 `token` 값을 로그에 남기지 않습니다.

#### 3.9.3. 내 기록 목록 — `GET /api/me/records`

한국 날짜(`record_date`) 기준 최신순으로 마지막 저장본을 반환합니다. 같은 날 작성 중인 초안은 다시 새기기를 완료할 때까지 목록의 저장본에 반영되지 않습니다. `saved_at`은 UTC입니다.

- 월별 캘린더에서는 `GET /api/me/records?month=2026-12`처럼 조회할 월을 보냅니다. `record_date`가 해당 월의 1일부터 말일까지인 저장본을 반환합니다. `month`를 생략하면 전체 저장본을 반환합니다.
- `month`는 연도 `0001`~`9999`, 월 `01`~`12`인 `YYYY-MM` 형식입니다. 잘못된 월을 보내면 **422** `{"detail":{"code":"invalid_month","message":"유효한 연도와 월을 YYYY-MM 형식으로 입력해 주세요."}}`를 반환합니다.

```json
{
  "records": [
    {
      "record_id": 123,
      "record_date": "2026-11-30",
      "record_text": "오늘 좀 지쳤어",
      "emotion_final": "가라앉음",
      "taste_side": null,
      "mood_after": null,
      "saved_at": "2026-11-30T05:12:40Z",
      "songs": []
    }
  ]
}
```

- `songs`는 3.4절의 곡과 반응 형식을 따릅니다. 추천 없이 저장한 기록은 `[]`이고 추천을 받은 기록은 3곡입니다. 취향 유형이 적용되지 않은 기록의 `taste_side`는 `null`입니다.
- 조회 범위에 저장한 기록이 없으면 `{"records": []}`를 반환합니다. 페이지 나누기는 제공하지 않습니다.
- 내역 상세는 `GET /api/records/{record_id}/lp?view=saved`로 조회합니다. LP 상세의 필드 이름은 `text`, `confirmed_emotion`입니다. 저장본이 없으면 **404**, `view`를 생략하거나 `draft`를 보내면 현재 초안과 `draft_version`을 반환합니다.

#### 3.9.4. 내 취향 유형 — `GET`·`PUT /api/me/taste`

- `PUT`은 `answers`만 받습니다. `"가"` 또는 `"나"` 12개를 화면 표시 순서에서 `taste.js`의 원래 문항 번호 순서로 되돌려 보냅니다. 가라앉음·예민함·좋음·무난함 순서로 3개씩이며, 형식이 잘못되면 **422**입니다.
- 서버는 각 감정의 3문항 중 `"나"`가 2개 이상이면 다른 쪽, 그 외에는 기본 쪽을 저장 결과에 반영합니다.
- 검사 결과가 있으면 `GET`과 `PUT`의 **200** 응답은 다음과 같습니다.

```json
{
  "answers": ["가", "나", "가", "나", "나", "가", "가", "가", "나", "가", "나", "나"],
  "sides": {"가라앉음": "위로", "예민함": "발산", "좋음": "유지", "무난함": "전환"},
  "taken_at": "2026-11-30T05:10:02Z"
}
```

- 검사 전에는 `GET`이 **200**과 JSON `null`을 반환합니다. 화면의 `request()`가 이 값을 검사 전 상태로 처리하도록 연동합니다.
- 다시 검사하면 계정의 취향 결과를 덮어씁니다. 이미 저장된 기록의 `taste_side`는 유지됩니다. 유형 코드와 별명(`typeCode`, `NICKNAMES`)은 화면에서 `sides`로 계산합니다.

#### 3.9.5. 로그인 적용 후 초안 변경

- 기록 생성·글 분석·녹음 분석 응답에서 `draft_version`을 받습니다. 감정 저장·추천 응답에 새 버전이 오면 그 결과와 함께 화면 상태에 반영합니다. `GET /api/records/{record_id}/lp?view=draft`와 `GET /api/records/{record_id}/post-listening`에서도 버전을 확인할 수 있습니다.
- `POST /api/emotions`, `POST /api/recommendations`, `PATCH .../songs/{recommend_order}`, `POST .../flow/end`, `POST .../mood-question`, `PATCH .../mood-after`, `POST .../engrave`의 요청 본문에 양의 정수 `draft_version`을 보냅니다. `...`는 `/api/records/{record_id}`입니다.
- 초안이 바뀌었으면 변경 요청에 **409** `{"detail": {"code": "stale_draft", "message": "기록이 바뀌었어요. 현재 기록을 확인한 뒤 다시 시도해 주세요."}}`를 반환합니다. 화면은 현재 초안을 확인하도록 안내하고 기존 요청을 새 버전으로 자동 재전송하지 않습니다.
- 글 분석의 **503** `detail.code`가 `analysis_unavailable`이면 `POST /api/records`로 글과 `detail.expected_draft`를 `expected_draft`에 담아 보냅니다. 이 값은 `record_date`, `record_id`, `draft_version`을 포함하며, 초안이 없었으면 `record_id`와 `draft_version`은 둘 다 `null`입니다. 그사이 초안이 바뀌면 **409** `stale_draft`를 반환합니다.

#### 3.9.6. 화면 협의 사항

취향 검사 권유는 **계정당 한 번** 보입니다 (12/1 결정). 브라우저 키 `moodwave.mvp.taste.offered.v1`은 로그아웃 때 지워지므로 서버에 표시를 둡니다.

- `GET /api/me`의 `taste_offered`가 `true`이면 이미 권한 계정입니다. 화면은 권유를 띄우기 전에 `POST /api/me/taste-offer`를 부르고, 응답이 `{"claimed": true}`일 때만 띄웁니다. 처음 요청만 `true`이고 그 뒤(다른 탭 포함)는 `false`라 같은 계정의 두 탭이 동시에 물어도 한 번만 권합니다. 처음 시각은 바뀌지 않습니다.
- 가입 직후 안내에서 "나중에 할게요"를 고르면 표시를 남기지 않습니다. 처음 감정을 고를 때 한 번 더 권합니다.

#### 3.9.7. 내 감정별 LP — `GET /api/me/lps?emotion=좋음`

로그인 회원의 현재 LP를 슬롯 순서대로 반환합니다. `emotion`에는 `좋음`, `무난함`, `가라앉음`, `예민함` 중 하나를 보내야 하며, 생략하거나 다른 값을 보내면 **422**입니다.

```json
{
  "emotion": "좋음",
  "base_ready": false,
  "songs": [
    {"slot": 1, "song_id": "deam_1146", "title": null, "artist": null, "source": "engraved"}
  ]
}
```

- 각 곡에는 `audio_url`(로그인 서명이 붙은 재생 주소 또는 `null`)도 있습니다. 분류 결과가 없는 등록곡(예: 분노·불안 폴더 곡)도 등록된 MP3가 있으면 재생 주소를 줍니다.
- **기본곡(대표곡)** 은 `backend/app/lp_base_songs.json`에 감정마다 10곡(자리 1~10번 순서)으로 적어 두고, 서버가 켜질 때마다 그대로 `tb_lp_base_song`에 등록합니다. 목록을 바꾸려면 이 파일을 고치고 서버를 다시 켭니다. 회원이 새긴 곡은 그대로 남습니다.
  - 감정 폴더와 서비스 감정: 기쁨 → 좋음, 평온함 → 무난함, 슬픔 → 가라앉음, 분노·불안 → 예민함.
  - 곡 정보(`tb_song`)가 없는 곡은 목록의 제목·가수로 만들고, 밝기·에너지는 중간값 0.5와 `label_type = 'lp_base_unscored'` 표시로 넣습니다. 분류 결과가 없어 점수 추천 후보에는 들어가지 않으며(분노·불안 곡은 3.3절의 예민함 무작위 추천 후보), 나중에 분류표를 가져오면 실제 점수로 바뀝니다.
  - 예민함 대표곡(PR #115): Numb · Stressed Out · 교실 이데아 · bury a friend · 삐딱하게 · Believer · 일탈 · Seven Nation Army · Monster · Hysteria (모두 분노·불안 폴더 곡).
  - 등록이 실패하면(목록 파일 오류 등) 서버는 켜지고 경고만 남기며, 이전에 등록된 기본곡을 그대로 씁니다.
- 감정별 기본곡 10자리의 등록이 끝나면 `base_ready`가 `true`입니다. 등록 전에도 회원이 새긴 곡과 등록된 기본곡을 조회할 수 있습니다. 모두 비어 있으면 `songs`는 `[]`입니다.
- 각 곡의 `source`는 기본곡이면 `base`, 회원이 새긴 곡이면 `engraved`입니다. 메타데이터가 없으면 `title`, `artist`는 `null`입니다.
- 좋아요 곡 중 새기기에 선택한 곡을 추천 순서대로 편입합니다. 현재 LP에서 기본곡으로 보이는 곡을 고르면 같은 자리에서 개인 곡으로 바뀝니다. 같은 요청에서 고른 기본곡의 자리는 새 곡을 편입할 때 보호합니다.
- 새 곡은 선택된 기본곡의 자리를 보호하면서 개인 곡이 없는 가장 앞자리부터 넣습니다. 그 자리가 다 차면 이번 저장에서 고르지 않은 개인 곡 중 가장 오래전에 새긴 곡부터 교체합니다.
- 이미 개인 곡인 경우 편입을 건너뜁니다. 같은 기록·감정·곡의 처리는 한 번만 적용되므로 저장 요청을 재시도해도 슬롯이 추가로 바뀌지 않습니다.
- 새김 이후 같은 날의 초안을 다시 쓰거나 추천 반응을 바꾸더라도 이미 편입된 곡은 다음 교체까지 LP에 남습니다. 날짜별 저장본의 일일 추천 3곡은 기존 내역 API로 조회합니다.

#### 3.9.8. 12/7 평가 설문 — `GET`·`PUT /api/me/survey`

로그인한 계정마다 답 1벌을 저장합니다. 다시 제출하면 덮어쓰고 `submitted_at`(UTC)이 바뀝니다. 분석은 `tb_survey`를 `tb_user.email`(평가용 아이디 `eval01`~)과 묶어 봅니다. 문항 문구는 `docs/superpowers/specs/2026-11-23-music-taste-type-design.md` 11절을 따릅니다.

```json
{
  "record_method": "녹음",
  "emotion_match": 4,
  "taste_fit": 5,
  "direction_fit": 3,
  "reason_fit": 4,
  "mood_change": null,
  "comment": "녹음 결과가 빨리 나와서 좋았어요."
}
```

| 필드 | 값 | 필수 |
|---|---|---|
| `record_method` | `글`, `녹음`, `둘 다` | 예 |
| `emotion_match` | 앱이 고른 감정이 맞았나, 정수 1~5 | 예 |
| `taste_fit` | 유형 결과가 평소 나와 맞나, 정수 1~5. 취향 검사를 안 했으면 `null` 또는 생략 | 아니요 |
| `direction_fit` | 추천 3곡이 듣고 싶던 방향이었나, 정수 1~5 | 예 |
| `reason_fit` | 추천 이유 문장이 곡과 맞았나, 정수 1~5 | 예 |
| `mood_change` | 듣고 난 뒤 기분, 정수 1(나빠짐)~5(좋아짐) | 아니요 |
| `comment` | 자유 의견, 500자 이하 | 아니요 |

- 점수는 JSON 정수만 받습니다. `"3"`, `true`, `3.5`, 범위 밖 값, 모르는 필드, 필수 필드 누락은 **422**이고 저장하지 않습니다.
- `PUT`의 **200** 응답과 제출 뒤 `GET`의 응답은 요청 필드(생략한 선택 필드는 `null`)에 `"submitted_at": "2026-12-07T05:10:02Z"`를 더한 형식입니다. 제출 전 `GET`은 **200**과 JSON `null`입니다.

#### 3.9.9. 내역 달력 캐릭터 — `PUT /api/me/pet`
- 날짜별 기록 달력에 기록한 날마다 보이는 캐릭터입니다. `dog`(강아지)·`cat`(고양이)·`hamster`(햄스터) 중 하나이고, 계정(`tb_user.pet`)에 저장해 다른 기기에서 로그인해도 같습니다.
- 처음 가입한 계정과 이 기능 전에 가입한 계정은 `dog`로 시작합니다. 서버가 켜질 때 기존 DB에도 칸을 추가합니다.
- 조회는 `GET /api/me`의 `pet`으로 합니다. 바꿀 때는 `PUT /api/me/pet`에 `{"pet": "cat"}`을 보내고, 저장한 값을 그대로 돌려받습니다.
- 세 값 밖의 값, 빈 값, 다른 필드가 있으면 **422**, 로그인하지 않으면 **401**입니다. 응답은 `Cache-Control: no-store`입니다.
- 화면은 누른 캐릭터를 먼저 보여 주고 저장합니다. 저장에 실패하면 마지막으로 저장이 확인된 캐릭터로 되돌린 뒤 안내합니다. 여러 번 빠르게 누르면 마지막에 누른 것만 안내합니다(`frontend/src/pet.js`).
- 계정당 로그인 세션은 하나라서 다른 기기에서 로그인하면 이전 기기는 로그아웃됩니다. 새로 로그인한 기기는 `GET /api/me`로 저장된 캐릭터를 받습니다.

### 등록 음원 추천과 재생

- 기본 추천 범위 `CUSTOM`은 DB에 모델 분류가 저장돼 있고 현재 접속에서 재생할 수 있는 등록곡을 후보로 삼습니다. 추천에 필요한 3곡이 없으면 **503**을 반환합니다. 기존 점수표를 시험할 때는 `DEAM` 또는 `ALL`을 지정합니다.
- 최근 추천을 피하고 감정별 흐름을 맞추는 범위에서 첫 곡은 확정 감정과 같은 모델 예측을 우선합니다. 이후 각 단계의 밝기·에너지 목표에는 사용자의 취향 방향을 반영합니다.
- 예외로 `예민함`은 모델 분류 없이 `random_songs.json`의 분노·불안 곡에서 무작위로 고릅니다(3.3절).
- 추천, 감정 LP, 기록 목록, LP 상세의 각 곡에 `audio_url`을 반환합니다. 음원을 찾을 수 없거나 현재 접속에 재생이 허용되지 않으면 `null`입니다. 일기 저장본에는 곡 ID를 담고, 조회할 때 재생 경로를 계산합니다.
- **등록 음원은 로그인한 사용자만 듣습니다.** `audio_url`은 `/api/audio/{audio_id}?u=<사용자>&sig=<서명>` 형식이고, 서명은 요청한 사용자의 현재 세션으로 곡마다 만듭니다. 재생 요청에 서명이 없으면 **401**, 서명이 틀리거나 다른 곡·다른 사용자의 것이거나 세션이 로그아웃·만료·재로그인·탈퇴로 끝났으면 **403**입니다. 화면은 주소를 직접 만들지 않고 API가 준 `audio_url`을 그대로 씁니다.
- 서명된 주소는 그 세션이 살아 있는 동안 주소만으로 재생됩니다(브라우저 `<audio>`용). 주소를 남에게 넘기면 그 사이에는 들을 수 있으므로, 공유를 막으려면 로그아웃합니다.
- 음원 전용 시연 서버(`app.audio_demo`, 포트 8001)는 로그인 기능이 없는 공개 시연용이라, 공개 시연이 승인된 곡(`is_public_demo = 1`)만 로그인 없이 서명 없는 주소로 제공합니다.
- `backend`에서 `python -m app.import_audio <등록 CSV> --audio-dir <MP3 폴더>`로 음원을 먼저 등록한 뒤 `python -m app.import_song_scores <분류 CSV> --audio-dir <MP3 폴더>`를 실행합니다. 분류 CSV의 필드는 `song_id`, `source_folder`, `emotion`, `valence`, `arousal`, `model`, `audio_sha256`입니다. 등록한 MP3의 해시와 일치하는 결과만 가져옵니다.
- 곡 ID는 같은 MP3에 유지합니다. 경로만 바뀐 파일은 다시 등록할 수 있고, 다른 MP3에는 새 곡 ID를 사용합니다. 재등록, 최종 추천곡 확인, 재생 요청 때 파일의 SHA-256을 다시 계산합니다. 해시가 다른 곡은 추천에서 제외하고 재생 요청에 **404**를 반환합니다. 음원 목록은 파일 속성이 같으면 해시 캐시를 재사용합니다. 기존 DB에서 분류 이력이 있는 곡은 그 해시를 사용하고, 해시가 없는 기존 곡은 첫 재등록 때 기존 MP3를 확인합니다.
- 외부에서 추천부터 재생까지 평가하려면 일반 백엔드에 평가용 `MOODWAVE_DB_PATH`를 따로 설정하고, 재생이 승인된 음원 목록과 해당 점수표를 가져옵니다. 외부 요청에서 승인곡만으로 감정·취향별 세 곡을 고를 수 있는지와 세 `audio_url`이 재생되는지 확인합니다. 음원 전용 시연 서버는 목록과 재생을 제공합니다.

## 4. 대표 오류 처리

| 상태 코드 | 뜻/대표 원인 | 조치 |
|---|---|---|
| `401` | (3.9) 세션 토큰이 없거나 무효, 로그인 정보 불일치 | 세션 오류는 화면 상태 정리 후 다시 로그인, 로그인 정보 불일치는 폼에 표시 |
| `404` | 기록이 없거나 접근할 수 없음, 요청한 저장본이 없음 | 기록 ID와 저장 여부 확인 |
| `409` | (3.9) 가입 아이디 중복 또는 `stale_draft` | 다른 아이디를 쓰거나 현재 초안 확인 |
| `422` | 잘못된 JSON / 필드 누락 / 잘못된 감정 또는 확률 | 요청 JSON·타입·확률 합계 확인 |
| `429` | (3.9) 같은 아이디로 5번 연속 로그인 실패 | `Retry-After` 초 뒤에 로그인 재시도 |
| `503` | 추천 후보 부족, 점수표 오류, 글 분석 불가 | 등록 음원·점수표를 확인하거나 3.9.5의 분석 대체 흐름 사용 |
| `500` | 기타 서버 내부 문제 | 서버 터미널 로그 확인 |

## 5. 로컬 서버 실행

Windows PowerShell 기준입니다. **서버용 터미널과 작업용 터미널을 나눠** 씁니다(VS Code 터미널의 `+`). 모든 명령은 저장소 최상위 폴더(예: `C:\work\commit5-music-diary`)를 기준으로 합니다.

### 5.1. 공통 준비 — 추천 후보

- 기본값 `MOODWAVE_RECOMMEND_SCOPE=CUSTOM`에서는 [등록 음원과 분류 결과를 불러온 DB](#등록-음원-추천과-재생)를 사용합니다. 음원 경로는 `MOODWAVE_AUDIO_DIR`로 지정하며, 생략하면 저장소의 `data/music`을 사용합니다.
- 기존 데이터셋을 시험할 때는 `DEAM`(단독) 또는 `ALL`(DEAM과 PMEmo)과 `MOODWAVE_SCORES_CSV` 경로를 지정합니다. 인공 점수로는 `backend\tests\fixtures\sample_song_scores.csv`를 사용할 수 있습니다.

### 5.2. 방법 A — 서버만 실행 (감정 분석 없이)

AI 패키지 없이 서버를 실행할 수 있습니다. 자동 글 분석을 사용할 수 없으므로, 감정을 직접 선택하고 준비된 후보로 추천을 테스트합니다.

```powershell
cd backend
py -3 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt

$env:MOODWAVE_RECOMMEND_SCOPE="CUSTOM"

python -m uvicorn app.main:app --reload
```

- 서버 시작 로그에 `감정 분석 꺼짐: ...` 경고가 한 줄 나오는 것은 정상입니다.

### 5.3. 방법 B — 감정 분석까지 실행

파이썬 3.12 이상(확인한 버전 3.14.7)이 필요합니다. 서버 패키지와 AI 패키지를 **같은 가상환경**에 설치합니다.

**B-1. 이미 준비된 가상환경을 쓰는 경우 (상현 컴퓨터)**

`C:\work\moodwave_data\.venv`에 서버 패키지·AI 패키지·GPU용 torch가 모두 설치되어 있습니다.

```powershell
cd backend
$env:MOODWAVE_RECOMMEND_SCOPE="CUSTOM"
$env:MOODWAVE_MODEL_DIR="C:\work\moodwave_data\models\klue-bert-base-sentiment"
$env:MOODWAVE_HF_CACHE="C:\work\moodwave_data\hf_cache\hub"
C:\work\moodwave_data\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

**B-2. 새로 준비하는 경우**

방법 A의 가상환경을 켠 상태에서, `backend` 폴더에서 **아래 순서대로** 실행합니다.

```powershell
# 1) GPU가 있으면 GPU용 torch를 먼저 설치 (CUDA 버전에 맞는 주소 사용. 아래는 상현 컴퓨터 예시)
#    GPU가 없으면 이 줄은 건너뜀 → 2)에서 일반(CPU) torch가 설치됨
python -m pip install torch==2.15.0 --index-url https://download.pytorch.org/whl/cu132

# 2) AI 패키지 설치
python -m pip install -r ..\ai\requirements.txt

# 3) 감정 모델 경로를 지정한 뒤 내려받기 (처음 한 번, 인터넷 필요)
$env:MOODWAVE_MODEL_DIR="D:\moodwave_data\models\klue-bert-base-sentiment"
$env:MOODWAVE_HF_CACHE="D:\moodwave_data\hf_cache\hub"
python ..\ai\emotion\download_model.py

# 4) 추천 설정 후 서버 실행
$env:MOODWAVE_RECOMMEND_SCOPE="CUSTOM"
python -m uvicorn app.main:app --reload
```

- 1)과 2)의 순서가 바뀌면 GPU용 대신 일반 torch가 먼저 설치될 수 있습니다.
- `download_model.py`는 글 모델을 `MOODWAVE_MODEL_DIR`에 먼저 저장하고 HuBERT를 `MOODWAVE_HF_CACHE`에 받습니다. HuBERT 다운로드가 실패해도 저장된 글 모델을 사용할 수 있습니다.
- 서버도 다운로드에 사용한 경로를 읽습니다. 새 PowerShell 창에서 실행할 때 두 환경 변수를 다시 지정합니다.
- Whisper는 서버 시작 시 `MOODWAVE_HF_CACHE`에 받습니다. CPU 기본값은 `base`, CUDA 기본값은 `large-v3-turbo`입니다. 모델을 고정하려면 서버 시작 전에 `MOODWAVE_STT_MODEL`을 지정합니다.

**B-3. 정상 실행 확인**

| 서버 시작 로그 | 뜻 |
|---|---|
| `Application startup complete.` | 서버 시작 완료. 아래 모델별 경고를 확인하고 글 분석과 녹음 분석을 각각 실행 |
| `감정 분석 꺼짐: 감정 분석 패키지를 불러오지 못했습니다 (...torch...)` | torch 없는 가상환경으로 실행함 → 방법 B의 가상환경으로 다시 실행 |
| `감정 분석 꺼짐: 감정 모델을 불러오지 못했습니다 (FileNotFoundError ...)` | 모델 폴더 경로 확인 (`MOODWAVE_MODEL_DIR`) |
| `받아쓰기 꺼짐: ...` | `av` 설치 여부와 Whisper 모델 및 캐시 경로 확인 (`MOODWAVE_STT_MODEL`, `MOODWAVE_HF_CACHE`) |
| `목소리 감정 꺼짐: ...` | HuBERT 캐시 경로와 저장소의 음성 출력층 파일 확인. 받아쓰기와 글 모델이 준비되면 녹음은 받아쓴 글로 분석 |

어느 경우든 기존 기록·음악 추천·LP 조회 API는 계속 사용할 수 있습니다.

## 6. 통합 테스트 순서와 완료 기준

Swagger(`http://127.0.0.1:8000/docs`)에서 각 경로를 펼치고 `Try it out` → 입력 → `Execute` 순서로 시험합니다.

**6.1. 기본 흐름 (방법 B로 실행)**
1. `POST /api/records/analyze` `{"text":"오늘 좀 지쳤어"}` → `201`, 감정 결과와 `record_id`, `draft_version` 확인
2. `POST /api/recommendations`에 1번의 `record_id`, `draft_version`과 `"confirmed_emotion":"가라앉음"`을 전송 → `200`, 서로 다른 곡 **3개**와 새 `draft_version`
3. `GET /api/records/{record_id}/lp` → 같은 글·확정 감정·3곡
4. 서버 재시작 후 3번을 반복해 데이터 유지 확인

**6.2. 오류·대체 흐름**
1. `POST /api/records/analyze` `{"text":"   "}` → `422` (모델이 없어도 422)
2. 방법 A로 실행 후 `POST /api/records/analyze` → `503`, 이어서 `POST /api/records` → `201`이고 이후 6.1의 2~3번 정상

**6.3. 자동 시험**
```powershell
cd backend
python -m pytest -q
```
PR #10 통합 후 기존 테스트는 `25 passed`가 기준입니다(2026-11-17 확인). 3.7 구현 시 신규 테스트로 개수가 늘어납니다. `test_analyze.py`는 가짜 감정 함수를 쓰므로 모델이 없는 컴퓨터에서도 통과합니다.

**확인 결과 (2026-11-11)**
- 건호: 모델 없는 환경에서 서버 정상 실행과 `503` 확인, pytest `20 passed`, Ruff 통과, 실제 DEAM 점수표로 `기록 → 감정 저장 → 3곡 추천 → LP 조회` 성공
- 상현: 실제 감정 모델(GPU)로 6.1 흐름 성공(시험용 점수표 사용). 모델 불러오기 약 2초(서버 시작 때 한 번), 글 한 줄 분석 약 5ms

## 7. 팀 협의 사항

**정해진 것 (2026-11-11)**
- 감정 결과 전달 경로: 건호 서버가 상현의 `ai.emotion.service.analyze_text()`를 직접 호출 (`POST /api/records/analyze`). 감정 전용 서버는 따로 두지 않음
- 감정 분석 실패 시: 아무것도 저장하지 않고 `503`. 화면은 대체 흐름(1.2)
- 감정 확신도별 확인 화면: 높음 1개 / 중간 2개 / 낮음 4개 버튼. 기준값은 높음 0.7 / 중간 0.4 (2026-11-16, 짧은 구어체 80문장 검증으로 높음 0.6 → 0.7)

**정해진 것 (2026-11-18 멘토링 · 11/19 팀 답장)**
- 감정 범위: **4종 유지**(좋음·무난함·가라앉음·예민함). 멘토 조언("기본 감정까지만, 조합·세분화는 하지 않음")에 따라 감정 조합·세분화는 하지 않습니다. 결과 양식·API 변경 없음
- 음악 재생: 서버에 저장한 음원을 직접 재생합니다. 외부 재생 연동은 음원이 많아질 때 검토
- 감정 분류 평가: 정밀도·재현율·F1 (`ai/emotion/evaluate_f1.py`). 첫 모델 60~70% 수준도 가능하다는 전제
- 추천 적합도·기분 변화 평가: 반 친구 약 25명 사용자 평가. 결과가 나빠도 원인 분석과 "무엇을 발견해 어떻게 고쳤는지"를 발표에 포함
- 짧은 말투 오류: 목소리 감정(필수 기능)으로 보완을 우선하고, 시간이 부족하면 감정 사전 보완. 한 단어 대답("뭐야")은 분석이 어렵다는 한계로 명시
- 감상 후 응답 문구: DB `mood_after` 규격(`조금 나아졌어요` / `그대로예요` / `더 무거워졌어요` / 건너뛰기 = `무응답`)에 화면을 맞춤
- 감상 후 질문 조건: 확정 감정이 `가라앉음`·`예민함`이고 2곡 이상 완청한 경우만 (3.7과 같음)
- 좋아요·건너뛰기: 한쪽을 누르면 다른 쪽이 풀림 (3.6.3)
- 녹음 길이: 최대 10초 (받아쓰기 측정 범위 5~10초와 같음)
- 화면: 프로필 나누기 없음. 처음 들어가면 바로 쓰기. 사용자별 첫 화면 순서 맞춤 예시 2~3개(기록~추천은 순서 고정, "오늘의 판"은 앞에 둘 수 있음)
- 멘토 의견이 없어 팀 결정을 유지하는 것: 확신도 0.7, "다른 감정이에요" 버튼, 기능을 빼는 순서

**남은 것**
- 다음 멘토링에서 다시 물을 것: 추천 기준(지금의 DEAM 밝기·에너지 점수 vs 음악 예측 모델 학습), 모델 연동 방식(받아쓰기 + 목소리 감정 + 글 감정을 모두 연결하는 방식이 맞는지)
- 콘텐츠 확장(멘토 제안): 명상 소리·낭독처럼 한 분야 집중(캄 Calm 사례) 또는 운동·여행 등 유튜브 연동. 범위를 작게 유지하라는 조언과 함께 팀 결정 필요
- 저작권 질문 대비 답변 준비(멘토 예시: 문제를 알고 있고, 수익을 내면 계약이 필요하며, 이번은 교육용 프로젝트)
- 녹음 화면과 서버 업로드 연동은 완료했습니다. 실제 마이크의 무음·잡음 판정과 업로드를 포함한 응답 시간은 시연 환경에서 확인합니다.
- 받아쓰기 서버 컴퓨터: GPU면 `large-v3-turbo`(평균 0.20초), CPU만 있으면 `base`(평균 1.64초). 상현 PC(RTX 5060 Ti)의 서버 가상환경에서 CUDA 동작 확인(11/19). 시연 서버를 어느 PC로 할지 결정 필요
- 에이전트 호출 위치(추천 경로 뒤 또는 별도 경로)와 최근 7일 기록 조회 기능 (4주차 초)
- 감정별 판 기본곡·판 조회 및 주간 리캡
- 사용자 인증·개인정보 동의·녹음 동의 기록·배포 정책
- DEAM 원본 점수 1,802곡과 기존 기획 유효 1,744곡의 차이
- DEAM/PMEmo **음원**의 공개 재생/배포 권한 및 점수표 팀 공유 가능 범위

> 감정 추정은 의료 진단이 아닙니다. 사용자 기록에 없는 사건이나 감정을 만들어 저장하지 않습니다.
