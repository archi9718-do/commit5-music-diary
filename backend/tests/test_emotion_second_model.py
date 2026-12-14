"""두 번째 감정 모델(KcELECTRA) 앙상블 시험. 진짜 모델 없이 가짜 모델로 돕니다 (torch 필요)."""
import sys
from pathlib import Path

import pytest

torch = pytest.importorskip("torch")
pytest.importorskip("transformers")

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

import ai.emotion.emotion_mapper as em

TEXT = "학교 갔다가 집에 왔다"  # 규칙(긍정·무난함 표현)이 걸리지 않는 글
ID = {"좋음": 50, "무난함": 56, "가라앉음": 10, "예민함": 0}  # 묶음마다 대표 번호 하나


class FakeInputs(dict):
    def to(self, device):
        return self


class FakeModel:
    """60가지 감정 중 정한 번호들에 확률을 주는 가짜 공개 모델."""

    def __init__(self, probs4):
        p = torch.full((60,), 1e-12)
        for name, v in probs4.items():
            p[ID[name]] = v
        self.logits = torch.log(p).unsqueeze(0)

    def __call__(self, **kwargs):
        return self


def use_base(monkeypatch, probs4):
    model = FakeModel(probs4)
    monkeypatch.setattr(em, "load_model", lambda: (lambda *a, **k: FakeInputs(), model, "cpu"))


def use_second(monkeypatch, result):
    """두 번째 모델을 켜고, 부른 횟수를 셉니다. result가 예외면 실행 실패."""
    calls = []

    def fake_kc_probs(text):
        calls.append(text)
        if isinstance(result, Exception):
            raise result
        return result

    monkeypatch.setattr(em, "_kc_model", object())
    monkeypatch.setattr(em, "kc_probs", fake_kc_probs)
    return calls


MID = {"좋음": 0.6, "무난함": 0.0, "가라앉음": 0.4, "예민함": 0.0}
SAD = {"좋음": 0.0, "무난함": 0.0, "가라앉음": 1.0, "예민함": 0.0}


def test_no_second_model_uses_base_only(monkeypatch):
    use_base(monkeypatch, MID)
    monkeypatch.setattr(em, "_kc_model", None)
    out = em.predict_emotion(TEXT)
    assert out["emotion"] == "좋음" and out["probs"]["좋음"] == 0.6 and out["confidence"] == "중간"


def test_mid_confidence_blends_with_second_model(monkeypatch):
    use_base(monkeypatch, MID)
    calls = use_second(monkeypatch, SAD)
    out = em.predict_emotion(TEXT)
    assert calls == [TEXT]
    assert out["emotion"] == "가라앉음" and out["probs"] == {"좋음": 0.3, "무난함": 0.0, "가라앉음": 0.7, "예민함": 0.0}


def test_high_confidence_skips_second_model(monkeypatch):
    use_base(monkeypatch, {"좋음": 0.9, "무난함": 0.0, "가라앉음": 0.1, "예민함": 0.0})
    calls = use_second(monkeypatch, SAD)
    out = em.predict_emotion(TEXT)
    assert calls == [] and out["emotion"] == "좋음" and out["confidence"] == "높음"


def test_second_model_runs_when_shown_confidence_is_not_high(monkeypatch):
    # 1위 0.6951은 반올림하면 0.70이지만, 합 1 보정 뒤 화면 값은 0.69(중간) → 앙상블 판단도 같은 값을 써야 함
    probs = {"좋음": 0.6951, "무난함": 0.0, "가라앉음": 0.156, "예민함": 0.1489}
    assert em.confidence_of(probs) == "중간"
    use_base(monkeypatch, probs)
    calls = use_second(monkeypatch, SAD)
    em.predict_emotion(TEXT)
    assert calls == [TEXT]


def test_withheld_skips_second_model(monkeypatch):
    # 공개 모델이 제외 감정(24번)에만 확률을 주면 판단 보류 → 두 번째 모델 혼자 감정을 정하지 않음
    model = FakeModel({"좋음": 0.0})
    p = torch.full((60,), 1e-12)
    p[24] = 1.0
    model.logits = torch.log(p).unsqueeze(0)
    monkeypatch.setattr(em, "load_model", lambda: (lambda *a, **k: FakeInputs(), model, "cpu"))
    calls = use_second(monkeypatch, SAD)
    out = em.predict_emotion(TEXT)
    assert calls == []
    assert out["probs"] == {name: 0.25 for name in em.EMOTIONS} and out["confidence"] == "낮음"


def test_second_model_failure_falls_back_to_base(monkeypatch, caplog):
    use_base(monkeypatch, MID)
    use_second(monkeypatch, RuntimeError("CUDA out of memory"))
    out = em.predict_emotion(TEXT)
    assert out["emotion"] == "좋음" and out["probs"]["좋음"] == 0.6 and out["confidence"] == "중간"
    assert "두 번째 감정 모델 실행 실패" in caplog.text


def test_missing_second_model_folder(monkeypatch, tmp_path):
    monkeypatch.setenv("MOODWAVE_KC_MODEL_DIR", str(tmp_path / "없음"))
    assert em.load_kc_model("cpu") == (None, None)


def test_broken_second_model_folder_turns_it_off(monkeypatch, tmp_path, caplog):
    (tmp_path / "config.json").write_text("{깨진 파일", encoding="utf-8")
    monkeypatch.setenv("MOODWAVE_KC_MODEL_DIR", str(tmp_path))
    assert em.load_kc_model("cpu") == (None, None)
    assert "두 번째 감정 모델 꺼짐" in caplog.text
