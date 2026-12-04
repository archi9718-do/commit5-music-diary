"""이중 라벨 실험의 순수 함수 시험 (모델·데이터 없이)."""

import sys
from collections import Counter
from pathlib import Path

import pytest

# numpy도 AI 패키지와 함께 설치되므로, 없으면 import 오류 대신 건너뜀(서버 기본 패키지만 있는 CI)
np = pytest.importorskip("numpy")

pytest.importorskip("torch")

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from ai.voice_emotion.dual_label import (
    dual_targets,
    predict_labels,
    score,
    tune_thresholds,
)


def test_dual_targets_count_two_or_more_votes():
    counts = [Counter({"좋음": 3, "무난함": 2}), Counter({"가라앉음": 5}), Counter({"예민함": 3, "좋음": 1})]
    assert dual_targets(counts).tolist() == [[1, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]
    assert dual_targets(counts, min_votes=1).tolist()[2] == [1, 0, 0, 1]


def test_predict_labels_always_keeps_top_one():
    probs = np.array([[0.6, 0.3, 0.05, 0.05], [0.2, 0.25, 0.3, 0.25]])
    labels = predict_labels(probs, [0.5, 0.25, 0.9, 0.9])
    assert labels.tolist() == [[True, True, False, False], [False, True, True, False]]


def test_tune_thresholds_picks_best_f1_per_emotion():
    probs = np.array([[0.9, 0.1], [0.8, 0.6], [0.2, 0.7], [0.1, 0.2]])
    targets = np.array([[1, 0], [1, 1], [0, 1], [0, 0]])
    th = tune_thresholds(probs, targets)
    assert 0.2 < th[0] <= 0.8 and 0.2 < th[1] <= 0.6


def test_score_reports_dual_hits_and_top1():
    probs = np.array([[0.6, 0.4, 0, 0], [0.1, 0.2, 0.7, 0]])
    labels = np.array([[True, True, False, False], [False, False, True, False]])
    targets = np.array([[1, 1, 0, 0], [0, 0, 1, 1]])
    r = score(probs, labels, targets, majority=np.array([0, 2]))
    assert r["정답2개_둘다_찾음"] == 0.5
    assert r["더_보여준_감정_맞음"] == 1.0
    assert r["정확히_일치"] == 0.5
    assert r["보여준_감정_수_평균"] == 1.5


def test_no_extra_emotion_only_kept_when_top():
    probs = np.array([[0.5, 0.45, 0.05, 0.0], [0.1, 0.6, 0.3, 0.0]])
    labels = predict_labels(probs, [0.3, 0.3, 0.25, 0.9], no_extra=1)
    assert labels.tolist() == [[True, False, False, False], [False, True, True, False]]
