# 글 감정 두 번째 모델 (KcELECTRA 4종) — 학습·평가·적용 기록

작성: 2026-12-14 (상현). 관련 PR #121.

## 1. 무엇인가

- 글 감정 분석(`ai/emotion/emotion_mapper.py`)은 공개 모델 `hun3359/klue-bert-base-sentiment`(60가지 감정)의 결과를 4종으로 묶어 씁니다.
- 그 결과의 확신도가 **"높음"이 아닐 때만** KcELECTRA 4종 미세조정 모델의 확률과 평균합니다. 평균한 뒤에는 무난함 규칙(`text_rules.steady_first`)을 다시 적용합니다.
- 공개 모델이 판단 보류(제외 감정에 확률이 몰려 4종이 모두 0.25)인 글은 평균하지 않습니다. 0.25 넷과 평균하면 KcELECTRA 혼자 감정을 정하게 되기 때문입니다.
- "높음" 판단은 결과 양식과 같은 함수(`confidence_of`: 반올림, 합 1 보정, 1위 값 ≥ 0.7)로 합니다. 그래서 이미 "높음"인 결과는 바뀌지 않습니다.
- 결과 양식과 확신도 기준값(0.7·0.4)은 바뀌지 않습니다.

## 2. 실패할 때 동작

| 상황 | 동작 |
|---|---|
| 모델 폴더가 없음 | 공개 모델 하나로 동작 (경고 없음) |
| 폴더는 있지만 읽기 실패, 또는 감정 이름이 4종과 다름 | 공개 모델 하나로 동작, 서버 로그에 `두 번째 감정 모델 꺼짐 ...` |
| 글 하나를 분석하다 실패 (메모리 부족 등) | 그 글은 공개 모델 결과로 응답, 로그에 `두 번째 감정 모델 실행 실패 ...` |

시험: `backend/tests/test_emotion_second_model.py`. 위 세 경우와 "높음이면 건너뜀", "반올림 경계"를 확인합니다. torch가 필요해서 CI에서는 건너뛰고, 모델 PC에서 돌립니다.

## 3. 모델 버전

| 항목 | 값 |
|---|---|
| 바탕 모델 | `beomi/KcELECTRA-base-v2022` (2026-12-13 Colab에서 Hugging Face 최신본을 받음, revision은 기록하지 못함) |
| 학습 환경 | Google Colab T4 GPU, transformers 5.24.1 (`config.json` 기준) |
| 모델 폴더 | `C:\work\moodwave_data\models\kcelectra-moodwave4` (환경 변수 `MOODWAVE_KC_MODEL_DIR`) |
| `model.safetensors` SHA-256 | `60e4b94898a2e897966e69af45f6e28912335e20d942a3cc75370590ba24c0f0` |
| 학습 `train.csv` SHA-256 | `0868f18f2ac649c0b19aab541e4d2dbe18f15a4d179e412f8ef657cfd5a7b7ca` |
| 검증 `val.csv` SHA-256 | `3619a03d8f628afea2f8721d6932118b3e08abc1ed021963ae875cece39b7d6d` |

모델(511 MB)과 데이터는 재배포 금지 원본을 포함하므로 저장소에 넣지 않습니다.

## 4. 학습 데이터와 설정

**데이터** (`ai/emotion/make_kcelectra_data.py`)
- AI Hub "감정 분류를 위한 대화 음성" 4차·5차의 발화문 중, 5명 중 3명 이상이 같은 감정을 고른 문장 (`ai/voice_emotion/data.py`와 같은 다수결·라벨 대응)
- Codex로 만든 일기 문장 1000개 중, 블라인드로 다시 라벨을 붙여 두 라벨이 같은 879문장
- 빼는 문장:
  - 평가 문장(일기 97, holdout 1600)
  - holdout 원본(5차년도_2차)의 모든 문장
  - 같은 문장인데 라벨이 엇갈리는 문장
- 검증 세트: 무작위 10% (seed 42)

| 묶음 | 좋음 | 무난함 | 가라앉음 | 예민함 | 합계 |
|---|---|---|---|---|---|
| train | 262 | 1,248 | 9,594 | 4,655 | 15,759 |
| val | 25 | 141 | 1,073 | 511 | 1,750 |

**설정** (`ai/emotion/train_kcelectra_colab.py`)
- epochs 3, learning rate 3e-5, batch 32, 최대 128토큰, seed 42
- AdamW(weight decay 0.01), 앞 10% warmup 뒤 선형 감소, fp16
- 감정별 문장 수의 역수로 손실에 가중치를 줌
- 검증 macro F1이 가장 높은 epoch를 저장 (0.796)

## 5. 다시 만들기

1. 데이터 묶음을 만듭니다. 저장소 최상위에서 실행합니다.
   `backend\.venv\Scripts\python.exe -X utf8 ai\emotion\make_kcelectra_data.py`
   결과는 `C:\work\moodwave_data\colab-kcelectra\moodwave-colab-data.zip`이고, 위 SHA-256과 같은 CSV가 나옵니다. zip 안에는 학습 스크립트와 평가 파일 두 개(`diary.csv`, `holdout.csv`)도 들어 있습니다.
2. Colab을 준비합니다. 새 노트를 열고 런타임 유형을 **T4 GPU**로 바꿉니다. 왼쪽 파일 창에 zip을 올립니다.
3. 셀에서 실행합니다.
   `!unzip -o moodwave-colab-data.zip && python train_kcelectra_colab.py`
4. `kcelectra-moodwave4.zip`을 받아 모델 폴더에 풉니다. 받은 `results.txt`는 규칙 없이 잰 점수입니다.

## 6. 평가 실행 방법

서버와 같은 함수(`predict_emotion`)로 채점합니다. 모델 폴더가 있으면 자동으로 앙상블이 켜집니다.

```powershell
$env:ANTHROPIC_API_KEY=""   # 실수로 유료 API를 부르지 않게
backend\.venv\Scripts\python.exe -X utf8 ai\emotion\evaluate_f1.py --data C:\work\moodwave_data\eval\diary-small-v1-2026-12-12.csv --out C:\work\moodwave_data\results\diary_kc_ensemble_20261214
backend\.venv\Scripts\python.exe -X utf8 ai\emotion\evaluate_f1.py --data C:\work\moodwave_data\eval\aihub-holdout-1600.csv --out C:\work\moodwave_data\results\holdout_kc_ensemble_20261214
```

앙상블 없이 재려면 `$env:MOODWAVE_KC_MODEL_DIR="C:\없음"`을 먼저 설정합니다.

## 7. 결과 요약 (2026-12-14)

| 방식 | 일기 97문장 macro F1 | AI Hub holdout 1600문장 macro F1 |
|---|---|---|
| 공개 모델 + 규칙 (#120) | 0.824 | 0.441 |
| **공개 모델 + 규칙 + "높음" 아닐 때 평균 (이 방식)** | **0.928** | **0.501** |
| KcELECTRA만 (규칙 없이, Colab) | 0.851 | 0.419 |
| 항상 평균 | 0.918 | 0.489 |
| 평균, 두 모델 모두 int8 | 0.781 | 0.388 |

- KcELECTRA만 쓰면 "높음"을 지나치게 많이 냅니다. holdout에서 78%를 "높음"으로 내는데, 그중 46%만 맞습니다. 그래서 단독으로는 쓰지 않습니다.
- int8로 줄이면 정확도가 지금보다 떨어집니다. 그래서 fp32로 씁니다.
- 일기 세트는 작습니다(97문장). 학습에 일기 말투 문장이 들어가 일기 점수는 부풀려졌을 수 있습니다. holdout 점수가 더 믿을 만합니다.

## 8. 확신도 "높음" 검토

| | 바꾸기 전 | 이 방식 |
|---|---|---|
| 일기: "높음" 비율 / 정답률 | 56% / 98.1% | 80% / 96.2% |
| holdout: "높음" 비율 / 정답률 | 50% / 60.3% | 62% / 59.8% |

- 원래 "높음"이던 문장은 그대로입니다(일기 54문장, holdout 808문장).
- 늘어난 "높음"은 평균한 결과가 0.7 이상이 된 문장입니다. 그 정답률은 일기 92%(24문장), holdout 58%(190문장)입니다. 원래 "높음"의 정답률(98%, 60%)과 비슷합니다.
- 따라서 "높음" 오분류가 늘어난 것은 **"높음" 문장 수가 늘었기 때문**입니다. 정답률이 떨어진 것은 아닙니다.
- holdout에서 새로 "높음"이 됐는데 틀린 경우는 대부분 가라앉음으로 몰렸습니다. 예민함→가라앉음 26, 무난함→가라앉음 25, 좋음→가라앉음 10입니다. 학습 데이터의 61%가 가라앉음이라서 생긴 쏠림으로 봅니다.
- 평균한 결과에만 높은 기준을 따로 둔 경우도 재 봤습니다.

| 평균한 결과의 "높음" 기준 | 일기 "높음" 비율 / 정답률 | holdout "높음" 비율 / 정답률 |
|---|---|---|
| 0.70 (지금과 같음) | 80% / 96.2% | 62% / 59.8% |
| 0.75 | 72% / 97.1% | 57% / 60.3% |
| 0.80 | 64% / 98.4% | 53% / 60.7% |

평균한 값은 0.85를 넘을 수 없습니다. 평균하는 경우는 공개 모델 값이 0.7 미만일 때뿐이라 (0.7+1)/2 = 0.85가 상한입니다.

**결론**: 기준값 0.7을 하나로 유지합니다. 0.80으로 올려도 정답률은 1%p 안팎만 좋아지고, "높음"으로 한 번에 확인할 수 있는 기록이 줄어듭니다. 또 기준이 둘이 되면 "확신도 판단과 앙상블 판단을 같게" 한다는 원칙이 깨집니다. 기준값은 발표 뒤 평가 세트를 200문장으로 늘린 뒤 다시 정합니다.

## 9. 서버 반영 (2026-12-14, Lightsail 4 GB)

처음에는 발표 뒤에 반영할 계획이었지만, 서버에서 먼저 재 보니 괜찮아서 12/14에 반영했습니다. 서버 코드는 `main` `e60ddd0`입니다.

**PC 측정** (12/13, 이 PC CPU, 스레드 2)
- 메모리: 약 +490 MB 늘어납니다.
- 시간: 문장당 평균 +30~40ms입니다.

**반영 전 서버 측정** (서비스와 별도 프로세스, 규칙만 → KcELECTRA 켬)
- 정확도: 일기 97문장 0.824 → 0.928, AI Hub 1600문장 0.441 → 0.501 (PC와 같음)
- 메모리: 약 +350~410 MB (반영 뒤 서버 남은 메모리 약 2.5 GB, 스왑 0)
- 글 하나: 평균 약 100ms → 약 150ms, 느린 5%는 약 230ms
- 동시 4개: 처리량 초당 11.0 → 7.5문장, 느린 5% 476ms → 857ms
- 동시 8개: 느린 5% 955ms → 1.8초

**반영 뒤 실제 API 확인** (임시 계정으로 기록한 뒤 앱의 탈퇴로 지움)
- 글 12문장(`POST /api/records/analyze`): 서버 응답 12개가 PC에서 미리 계산한 앙상블 값과 확률·감정·확신도까지 모두 같았습니다. KLUE-BERT만 쓴 값과 같은 4문장은 이미 "높음"이라 두 번째 모델을 건너뛴 문장입니다.
- 음성 4개(`POST /api/records/voice`, AI Hub 녹음): 감정 4개 모두 정답. 응답 4.5~6.1초(PC에서 SSH 터널로 녹음 파일을 올린 시간 포함).
- 서버 로그에 경고·오류와 `두 번째 감정 모델 꺼짐`이 없었습니다.
- 아직 재지 않은 것: 실제 HTTP 동시 요청 시간, 음성 기록에서 앙상블 값만 따로 맞춰 보기.

**반영한 순서**
1. 모델 폴더를 `~/moodwave_data/models/kcelectra-moodwave4`로 복사합니다. 복사한 뒤 SHA-256을 3절 값과 비교합니다.
2. `~/moodwave.env`에 `MOODWAVE_KC_MODEL_DIR=/home/ubuntu/moodwave_data/models/kcelectra-moodwave4`를 추가합니다.
3. `systemctl restart moodwave`로 재시작합니다.
4. 서버 로그에 `두 번째 감정 모델 꺼짐`이 없는지 확인합니다.

되돌릴 때는 환경 변수 줄을 지우거나 폴더 이름을 바꾸고 재시작합니다. 코드는 그대로 둬도 됩니다.
