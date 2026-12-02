"""HuBERT를 받지 못해도 내려받은 글 감정 모델을 사용할 수 있어야 합니다."""

import runpy
from pathlib import Path
from types import SimpleNamespace

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]


def test_text_model_is_saved_before_hubert_download(monkeypatch, tmp_path):
    pytest.importorskip("torch")
    transformers = pytest.importorskip("transformers")
    huggingface_hub = pytest.importorskip("huggingface_hub")
    from ai.voice_emotion.features import ENCODERS, ENCODER_REVISIONS

    model_dir = tmp_path / "text"
    cache_dir = tmp_path / "hub"
    monkeypatch.setenv("MOODWAVE_MODEL_DIR", str(model_dir))
    monkeypatch.setenv("MOODWAVE_HF_CACHE", str(cache_dir))
    monkeypatch.setenv("HF_HOME", str(tmp_path))

    def save_file(directory, name):
        directory = Path(directory)
        directory.mkdir(exist_ok=True)
        (directory / name).touch()

    def text_tokenizer(*args, **kwargs):
        return SimpleNamespace(save_pretrained=lambda directory: save_file(directory, "tokenizer.json"))

    def text_model(*args, **kwargs):
        return SimpleNamespace(save_pretrained=lambda directory: save_file(directory, "model.safetensors"))

    def download_hubert(repo, *, revision, cache_dir, allow_patterns):
        assert repo == ENCODERS["hubert"]
        assert revision == ENCODER_REVISIONS["hubert"]
        assert cache_dir == str(tmp_path / "hub")
        assert "pytorch_model.bin" in allow_patterns
        raise TimeoutError("HuBERT download failed")

    monkeypatch.setattr(transformers.AutoTokenizer, "from_pretrained", text_tokenizer)
    monkeypatch.setattr(transformers.AutoModelForSequenceClassification, "from_pretrained", text_model)
    monkeypatch.setattr(huggingface_hub, "snapshot_download", download_hubert)

    with pytest.raises(TimeoutError, match="HuBERT download failed"):
        runpy.run_path(str(REPO_ROOT / "ai" / "emotion" / "download_model.py"), run_name="__main__")

    assert (model_dir / "tokenizer.json").is_file()
    assert (model_dir / "model.safetensors").is_file()
