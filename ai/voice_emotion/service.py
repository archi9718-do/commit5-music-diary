# service.py
# 서버가 부르는 목소리 감정 진입점: warm_up()과 combine(). 녹음 → 인코더 → 분류기 → 글 결과와 섞기.
# 켤지 말지는 evaluate.py가 쓴 meta.json의 enabled로 정합니다.
import json
import os
from pathlib import Path

import numpy as np
import torch
from ai.emotion.emotion_mapper import EMOTIONS
from ai.stt.service import decode_audio

from .features import ENCODERS, SR, embed, load_encoder
from .fuse import fuse
from .train import predict_head

_MODEL: dict = {}


# 서비스용 출력층(head.pt)과 meta.json은 저장소에 함께 둠 (다른 PC에서도 바로 켜지게, 12/2 상현 결정).
# train.py·evaluate.py는 MODEL_DIR(저장소 밖)에 쓰므로, 새로 학습해 바꿀 때는 두 파일을 이 폴더로 복사합니다.
REPO_MODEL_DIR = Path(__file__).resolve().parent / "model"


def get_model_dir() -> str:
    return os.environ.get("MOODWAVE_VOICE_MODEL_DIR", str(REPO_MODEL_DIR))


def warm_up() -> None:
    """인코더·분류기를 한 번만 읽고 1초 무음으로 미리 돌려 둡니다."""
    folder = Path(get_model_dir())
    for name in ("meta.json", "head.pt"):
        if not (folder / name).is_file():
            raise FileNotFoundError(f"목소리 감정 모델 파일이 없습니다: {folder / name}")
    meta = json.loads((folder / "meta.json").read_text(encoding="utf-8"))
    if not meta.get("enabled"):
        raise RuntimeError("목소리 감정 꺼짐 판정")
    if meta["encoder"] not in ENCODERS or list(meta["classes"]) != list(EMOTIONS):
        raise RuntimeError("meta.json의 인코더·감정 순서가 코드와 다릅니다")

    weight = float(meta["w"])
    if not 0.0 <= weight <= 1.0:
        raise ValueError("meta.json의 목소리 가중치 w는 0 이상 1 이하여야 합니다")

    extractor, model = load_encoder(meta["encoder"])
    head = torch.nn.Linear(model.config.hidden_size, len(EMOTIONS))
    head.load_state_dict(torch.load(folder / "head.pt"))
    head.eval()
    _MODEL.update(extractor=extractor, model=model, head=head, w=weight)
    _voice_probs(np.zeros(SR, dtype=np.float32))


def _voice_probs(audio_16k: np.ndarray) -> dict:
    x = embed(audio_16k, _MODEL["extractor"], _MODEL["model"])
    return dict(zip(EMOTIONS, map(float, predict_head(_MODEL["head"], x[None])[0])))


def combine(result: dict, audio_bytes: bytes) -> dict:
    """analyze_text 결과에 목소리 확률을 섞은 새 결과. warm_up 전이면 RuntimeError."""
    if not _MODEL:
        raise RuntimeError("목소리 감정 모델을 아직 불러오지 않았습니다")
    return fuse(result, _voice_probs(decode_audio(audio_bytes)), _MODEL["w"])
