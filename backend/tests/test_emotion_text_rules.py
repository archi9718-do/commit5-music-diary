"""글 감정 규칙(ai/emotion/text_rules.py) 시험. 모델 없이 돕니다."""
import sys
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from ai.emotion.text_rules import blend, comfort_is_good, steady_first

PROBS = {"좋음": 0.09, "무난함": 0.11, "가라앉음": 0.56, "예민함": 0.24}


@pytest.mark.parametrize("text, expected", [
    ("오랜만에 가족이랑 저녁 먹어서 좋았다", True),
    ("강아지랑 산책해서 즐거웠다", True),
    ("오늘은 좋지 않았다", False),
    ("좋았는데 금방 피곤해졌다", False),   # 섞인 글은 그대로 둠
    ("오늘은 그냥 평범한 하루였다", False),
])
def test_comfort_is_good(text, expected):
    assert comfort_is_good(text) is expected


def test_steady_first_swaps_top_with_steady():
    out = steady_first("그냥 보통이었어", PROBS)
    assert out == {"좋음": 0.09, "무난함": 0.56, "가라앉음": 0.11, "예민함": 0.24}
    assert PROBS["가라앉음"] == 0.56  # 입력은 바꾸지 않음


@pytest.mark.parametrize("text", [
    "그냥 좀 힘들었어",      # 감정 단어(힘들)가 있음
    "그냥 좋았어",           # 긍정 표현이 있음
    "학교 갔다가 집에 왔다",  # 무난함 표현이 없음
])
def test_steady_first_keeps_probs(text):
    assert steady_first(text, PROBS) == PROBS


def test_steady_first_when_steady_already_top():
    probs = {"좋음": 0.1, "무난함": 0.6, "가라앉음": 0.2, "예민함": 0.1}
    assert steady_first("별일 없었어", probs) == probs


def test_blend_averages_then_applies_steady_rule():
    other = {"좋음": 0.1, "무난함": 0.2, "가라앉음": 0.3, "예민함": 0.4}
    out = blend("학교 갔다가 집에 왔다", PROBS, other)
    assert out == pytest.approx({"좋음": 0.095, "무난함": 0.155, "가라앉음": 0.43, "예민함": 0.32})
    steady = blend("그냥 보통이었어", PROBS, other)
    assert steady["무난함"] == pytest.approx(0.43)  # 평균 1위(가라앉음)와 무난함을 맞바꿈
