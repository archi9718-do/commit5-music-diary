# download_model.py
# 서비스에 필요한 공개 모델을 내려받습니다. 다른 PC에서도 같은 버전을 받도록 버전을 고정했습니다.
# - 글 감정 모델(klue-bert)은 MOODWAVE_MODEL_DIR 폴더에 저장 (서버의 emotion_mapper.get_model_dir와 같은 변수·기본값)
# - 목소리 감정 인코더(HuBERT)는 MOODWAVE_HF_CACHE 캐시에 받아 둠 (서버는 캐시에서만 읽음, local_files_only)
# 저장소 최상위에서: python ai/emotion/download_model.py
import os
from pathlib import Path

SAVE_DIR = os.environ.get("MOODWAVE_MODEL_DIR", r"C:\work\moodwave_data\models\klue-bert-base-sentiment")
HUB_CACHE = os.environ.get("MOODWAVE_HF_CACHE", r"C:\work\moodwave_data\hf_cache\hub")  # ai/stt, ai/voice_emotion과 같은 변수
os.environ.setdefault("HF_HOME", str(Path(HUB_CACHE).parent))  # transformers를 부르기 전에 정해야 함

import torch
from huggingface_hub import snapshot_download
from transformers import AutoModelForSequenceClassification, AutoTokenizer

MODEL_NAME = "hun3359/klue-bert-base-sentiment"                     # 허깅페이스 모델 이름
REVISION = "0b739e34cc946346b75f514dd1d0e9d5c5981fa9"               # 11/19에 받아 서비스에 쓰는 버전
VOICE_ENCODER, VOICE_REVISION = "facebook/hubert-base-ls960", "dba3bb02fda4248b6e082697eee756de8fe8aa8a"

# 1) 내려받기: 처음 실행할 때만 인터넷에서 받고, 이후에는 저장된 것을 씀
tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME, revision=REVISION, cache_dir=HUB_CACHE)
model = AutoModelForSequenceClassification.from_pretrained(MODEL_NAME, revision=REVISION, cache_dir=HUB_CACHE)
snapshot_download(VOICE_ENCODER, revision=VOICE_REVISION, cache_dir=HUB_CACHE,
                  allow_patterns=["*.json", "pytorch_model.bin"])  # 텐서플로 가중치(약 378MB)는 받지 않음
print(f"목소리 감정 인코더 받음: {VOICE_ENCODER} → {HUB_CACHE}")

# 2) 정해 둔 폴더에 그대로 저장 (나중에 인터넷 없이도 이 폴더에서 불러올 수 있음)
tokenizer.save_pretrained(SAVE_DIR)
model.save_pretrained(SAVE_DIR)
print(f"저장 완료: {SAVE_DIR}")

# 3) 감정 종류 확인: 이 모델이 고를 수 있는 감정 목록
labels = model.config.id2label
print(f"감정 종류 개수: {len(labels)}")
for i in range(len(labels)):
    print(i, labels[i])

# 4) 예시 문장으로 시험
device = "cuda" if torch.cuda.is_available() else "cpu"             # GPU가 있으면 GPU 사용
model.to(device).eval()                                             # eval(): 학습이 아닌 사용 모드

sentences = ["오늘 좀 지쳤어", "그냥 그래 ㅋㅋ", "친구랑 놀아서 너무 신났어", "내일 발표라 너무 걱정돼"]
for text in sentences:
    inputs = tokenizer(text, return_tensors="pt").to(device)
    with torch.no_grad():                                           # 사용만 하므로 학습 계산은 끔
        probs = torch.softmax(model(**inputs).logits, dim=-1)[0]    # 감정별 확률(합이 1)
    top = torch.topk(probs, 3)                                      # 확률이 높은 3개만 뽑기
    result = ", ".join(f"{labels[i.item()]} {p.item():.2f}" for p, i in zip(top.values, top.indices))
    print(f"[{text}] → {result}")
