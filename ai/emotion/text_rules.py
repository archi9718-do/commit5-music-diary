# text_rules.py
# 모델 확률을 4종 감정으로 묶을 때 글을 보고 고치는 규칙 2개. 표준 라이브러리만 씁니다(CI에서 torch 없이 시험).
# 12/12 측정: 일기체 평가 97문장 매크로 F1 0.748 → 0.824, 공개 대화 1600문장 0.422 → 0.441 (PR 설명에 자세히).
import re

# 긍정 표현이 있고 부정 표현이 없으면 "편안한"(53번)을 좋음으로 셉니다. 예: "친구 만나서 좋았다"
POSITIVE = re.compile(r"좋[다아았은음네고]|행복|신나|신났|즐거|즐겁|기뻐|기쁘|최고")
NEGATED = re.compile(r"안 ?좋|좋지 ?(않|못|도)|못 ?좋|없었|별로|말았|는데|지만")

# 무난함 표현이 있고 감정 단어가 없으면 무난함을 1위로 올립니다. 예: "그냥 보통이었어"
STEADY = re.compile(r"그냥|보통|평범|별일 ?없|그럭저럭|무난")

# 감정 단어: frontend/src/domain.js WORDS의 good·low·tender와 같은 목록
EMOTION_WORDS = (
    "기뻐", "기뻤", "기쁘", "행복", "즐거", "신나", "뿌듯", "기대돼", "좋았", "좋아", "설레",
    "슬프", "슬펐", "슬퍼", "우울", "속상", "외롭", "무거", "힘들", "지쳐", "지쳤", "가라앉", "울적", "눈물", "서운",
    "예민", "짜증", "화나", "화가", "초조", "답답", "불안", "긴장", "걱정", "화났", "스트레스", "조급",
)


def comfort_is_good(text: str) -> bool:
    """이 글에서 "편안한"을 좋음으로 셀지 정합니다."""
    return bool(POSITIVE.search(text)) and not NEGATED.search(text)


def steady_first(text: str, probs: dict) -> dict:
    """무난함 표현만 있는 글이면 무난함과 1위의 확률을 맞바꾼 새 dict. 1위 확률(확신도)은 그대로입니다."""
    if not STEADY.search(text) or POSITIVE.search(text) or any(w in text for w in EMOTION_WORDS):
        return probs
    top = max(probs, key=probs.get)
    out = dict(probs)
    out[top], out["무난함"] = probs["무난함"], probs[top]
    return out


def blend(text: str, probs: dict, other: dict) -> dict:
    """두 모델의 4종 확률을 평균한 뒤 무난함 규칙을 다시 적용합니다."""
    return steady_first(text, {k: (probs[k] + other[k]) / 2 for k in probs})
