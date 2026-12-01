# dual_label.py
# 이중 라벨: 평가자 5명 중 2명 이상이 고른 4종 감정을 모두 정답으로 봅니다 (12/1 상현 결정).
# 비교 기준 = 지금 모델(글 klue-bert 4종 묶음 확률, 목소리 head.pt, 합침 w)의 확률 + 감정별 기준값.
# 새 방법 = 글·목소리 특징 위에 감정마다 "있다/없다"를 따로 내는 출력층(시그모이드, BCE).
# 기준값·합침 비율·학습 멈춤은 검증 세트로만 정하고, 성적은 평가 세트로 냅니다. 서비스 모델은 바꾸지 않습니다.
# 저장소 최상위에서 python -m ai.voice_emotion.dual_label 로 실행합니다. 결과는 저장소 밖 RESULT_PATH.
import csv
import json
from collections import Counter
from pathlib import Path

import numpy as np
import torch
from ai.emotion.emotion_mapper import EMOTIONS, GROUPS

from .data import LABEL_MAP, RAW_DIR, VOTE_COLUMNS
from .features import FEATURE_DIR
from .train import MODEL_DIR, load_split_features, predict_head

MIN_VOTES = 2
THRESHOLDS = np.round(np.arange(0.05, 0.96, 0.05), 2)
WEIGHTS = np.round(np.arange(0.0, 1.01, 0.1), 1)
TEXT_FEATURES = FEATURE_DIR / "klue_text.npz"
OUT_DIR = Path(r"C:\work\moodwave_data\models\dual-label")
RESULT_PATH = Path(r"C:\work\moodwave_data\results\dual_label.json")
PATIENCE, MAX_EPOCHS = 10, 300


def load_vote_counts(csv_path: Path = RAW_DIR / "5차년도_2차.csv") -> dict[str, Counter]:
    """wav_id → 4종 감정별 표 수. 혐오·공포·놀람 표는 셈하지 않음."""
    out = {}
    with open(csv_path, encoding="cp949", newline="") as f:
        for r in csv.DictReader(f):
            out[r["wav_id"]] = Counter(LABEL_MAP[v.strip().lower()] for v in (r[c] for c in VOTE_COLUMNS)
                                       if v and v.strip().lower() in LABEL_MAP)
    return out


def dual_targets(counts: list[Counter], min_votes: int = MIN_VOTES) -> np.ndarray:
    """(N, 4) 0/1. EMOTIONS 순서로 min_votes표 이상 받은 감정이 1."""
    return np.array([[int(c[e] >= min_votes) for e in EMOTIONS] for c in counts], dtype=np.float32)


def predict_labels(probs: np.ndarray, thresholds, no_extra: int | None = None) -> np.ndarray:
    """기준값 이상인 감정을 모두 고름. 하나도 없으면 1위 감정 하나 (늘 1개 이상).
    no_extra 번호의 감정은 1위일 때만 고름 (두 번째 감정으로 덧붙이지 않음)."""
    top = probs.argmax(1)
    labels = probs >= np.asarray(thresholds)
    if no_extra is not None:
        labels[:, no_extra] = top == no_extra
    labels[np.arange(len(probs)), top] = True
    return labels


def _f1(pred: np.ndarray, gold: np.ndarray) -> float:
    tp = float((pred & gold).sum())
    denom = float(pred.sum() + gold.sum())
    return 2 * tp / denom if denom else 0.0


def tune_thresholds(probs: np.ndarray, targets: np.ndarray) -> list[float]:
    """감정마다 검증 F1이 가장 높은 기준값 (같으면 높은 값: 덜 보여 줌)."""
    gold = targets.astype(bool)
    out = []
    for k in range(probs.shape[1]):
        scores = [(_f1(probs[:, k] >= t, gold[:, k]), t) for t in THRESHOLDS]
        out.append(float(max(scores)[1]))
    return out


def score(probs: np.ndarray, labels: np.ndarray, targets: np.ndarray, majority: np.ndarray) -> dict:
    """labels·targets (N, 4) bool/0-1, majority (N,) 다수결 감정 번호."""
    gold = targets.astype(bool)
    per = [_f1(labels[:, k], gold[:, k]) for k in range(gold.shape[1])]
    top = probs.argmax(1)
    top1 = [_f1(top == k, majority == k) for k in range(gold.shape[1])]
    dual = gold.sum(1) > 1
    extra = labels.copy()
    extra[np.arange(len(top)), top] = False  # 1위 말고 더 보여 준 감정
    return {
        "이중라벨_macro_f1": round(float(np.mean(per)), 4),
        "감정별_f1": dict(zip(EMOTIONS, (round(x, 4) for x in per))),
        "정확히_일치": round(float((labels == gold).all(1).mean()), 4),
        "1위_macro_f1": round(float(np.mean(top1)), 4),
        "보여준_감정_수_평균": round(float(labels.sum(1).mean()), 3),
        "정답2개_둘다_찾음": round(float(((labels[dual] & gold[dual]).sum(1) == 2).mean()), 4) if dual.any() else None,
        "더_보여준_감정_맞음": round(float((extra & gold).sum() / extra.sum()), 4) if extra.sum() else None,
        "더_보여준_비율": round(float(extra.any(1).mean()), 4),
    }


def bootstrap_lower(labels_a, labels_b, targets, n: int = 1000, seed: int = 42) -> float:
    """b − a 이중 라벨 macro-F1 차이의 부트스트랩 95% 아래쪽."""
    gold = targets.astype(bool)
    rng = np.random.default_rng(seed)
    macro = lambda lab, g: np.mean([_f1(lab[:, k], g[:, k]) for k in range(g.shape[1])])
    diffs = []
    for _ in range(n):
        i = rng.integers(0, len(gold), len(gold))
        diffs.append(macro(labels_b[i], gold[i]) - macro(labels_a[i], gold[i]))
    return float(np.percentile(diffs, 2.5))


def train_multilabel(X_train, y_train, X_val, y_val, seed: int = 42) -> torch.nn.Linear:
    """감정마다 시그모이드 BCE (적은 감정에 pos_weight). 검증 손실이 PATIENCE 에폭 동안 안 줄면 멈춤."""
    torch.manual_seed(seed)
    X, y = torch.as_tensor(np.asarray(X_train, np.float32)), torch.as_tensor(y_train)
    Xv, yv = torch.as_tensor(np.asarray(X_val, np.float32)), torch.as_tensor(y_val)
    pos = y.sum(0).clamp(min=1)
    loss_fn = torch.nn.BCEWithLogitsLoss(pos_weight=(len(y) - pos) / pos)
    head = torch.nn.Linear(X.shape[1], len(EMOTIONS))
    opt = torch.optim.Adam(head.parameters(), lr=1e-3)
    gen = torch.Generator().manual_seed(seed)
    best, best_state, stale = float("inf"), None, 0
    for _ in range(MAX_EPOCHS):
        for idx in torch.randperm(len(y), generator=gen).split(64):
            opt.zero_grad()
            loss_fn(head(X[idx]), y[idx]).backward()
            opt.step()
        with torch.no_grad():
            val = loss_fn(head(Xv), yv).item()
        if val < best:
            best, best_state, stale = val, {k: v.clone() for k, v in head.state_dict().items()}, 0
        else:
            stale += 1
            if stale >= PATIENCE:
                break
    head.load_state_dict(best_state)
    return head


def sigmoid_head(head: torch.nn.Linear, X) -> np.ndarray:
    with torch.no_grad():
        return torch.sigmoid(head(torch.as_tensor(np.asarray(X, np.float32)))).numpy()


def text_features(texts: list[str], batch: int = 64) -> tuple[np.ndarray, np.ndarray]:
    """klue-bert의 [CLS] 특징 (N, 768)과 지금 서비스와 같은 4종 묶음 확률 (N, 4)."""
    from ai.emotion.emotion_mapper import load_model

    tokenizer, model, device = load_model()
    feats, probs = [], []
    for start in range(0, len(texts), batch):
        inputs = tokenizer(texts[start:start + batch], return_tensors="pt", truncation=True, max_length=128,
                           padding=True).to(device)
        with torch.no_grad():
            out = model(**inputs, output_hidden_states=True)
        p60 = torch.softmax(out.logits, -1).cpu()
        sums = torch.stack([p60[:, ids].sum(1) for ids in GROUPS.values()], 1)  # GROUPS는 EMOTIONS 순서
        probs.append((sums / sums.sum(1, keepdim=True).clamp(min=1e-6)).numpy())
        feats.append(out.hidden_states[-1][:, 0].cpu().numpy())
        print(f"  글 특징 {min(start + batch, len(texts))}/{len(texts)}", flush=True)
    return np.concatenate(feats), np.concatenate(probs)


def load_text_features(rows: list[dict]) -> tuple[np.ndarray, np.ndarray]:
    """wav_path 기준으로 저장해 두고 다시 씀 (글 모델 실행은 CPU에서 몇 분 걸림)."""
    paths = [r["wav_path"] for r in rows]
    if TEXT_FEATURES.exists():
        data = np.load(TEXT_FEATURES)
        index = {p: i for i, p in enumerate(data["wav_path"])}
        if all(p in index for p in paths):
            idx = [index[p] for p in paths]
            return data["X"][idx], data["probs"][idx]
    X, probs = text_features([r["text"] for r in rows])
    np.savez(TEXT_FEATURES, wav_path=np.array(paths), X=X, probs=probs)
    return X, probs


def main() -> None:
    assert list(GROUPS) == list(EMOTIONS)
    d = load_split_features(json.loads((Path(MODEL_DIR) / "train.json").read_text(encoding="utf-8"))["encoder"])
    votes = load_vote_counts()
    sets = {}
    for s in ("train", "val", "test"):
        X, y, rows = d[s]
        keep = [i for i, r in enumerate(rows) if r["text"].strip()]  # evaluate.py처럼 빈 문장은 뺌
        sets[s] = {"voice_X": X[keep], "majority": y[keep], "rows": [rows[i] for i in keep],
                   "Y": dual_targets([votes[Path(rows[i]["wav_path"]).stem] for i in keep])}
    all_rows = [r for s in sets.values() for r in s["rows"]]
    tX, tP = load_text_features(all_rows)
    start = 0
    for s in sets.values():
        n = len(s["rows"])
        s["text_X"], s["text_P"], start = tX[start:start + n], tP[start:start + n], start + n
    for name, s in sets.items():
        print(f"{name}: {len(s['rows'])}문장, 정답 2개 {int((s['Y'].sum(1) > 1).sum())}개", flush=True)

    service_head = torch.nn.Linear(sets["train"]["voice_X"].shape[1], len(EMOTIONS))
    service_head.load_state_dict(torch.load(Path(MODEL_DIR) / "head.pt"))
    service_w = json.loads((Path(MODEL_DIR) / "meta.json").read_text(encoding="utf-8"))["w"]
    heads = {"글": train_multilabel(sets["train"]["text_X"], sets["train"]["Y"], sets["val"]["text_X"], sets["val"]["Y"]),
             "목소리": train_multilabel(sets["train"]["voice_X"], sets["train"]["Y"], sets["val"]["voice_X"], sets["val"]["Y"])}
    for s in sets.values():
        s["기준_글"], s["기준_목소리"] = s["text_P"], predict_head(service_head, s["voice_X"])
        s["새_글"], s["새_목소리"] = sigmoid_head(heads["글"], s["text_X"]), sigmoid_head(heads["목소리"], s["voice_X"])

    val, test = sets["val"], sets["test"]
    mix = lambda s, text, voice, w: (1 - w) * s[text] + w * s[voice]
    neutral = EMOTIONS.index("무난함")

    def pick_w(text, voice, no_extra=None):
        def val_f1(w):
            p = mix(val, text, voice, w)
            labels = predict_labels(p, tune_thresholds(p, val["Y"]), no_extra)
            return score(p, labels, val["Y"], val["majority"])["이중라벨_macro_f1"]
        return float(max(WEIGHTS, key=val_f1))

    # 이름 → (확률 함수, 두 번째로 덧붙이지 않을 감정)
    # ① 혼합 = 글은 지금 모델, 목소리만 이중 라벨 출력층. ② 무난함X = 무난함을 두 번째 감정으로 덧붙이지 않음
    methods = {"기준_글": (lambda s: s["기준_글"], None), "기준_목소리": (lambda s: s["기준_목소리"], None),
               "기준_합침": (lambda s: mix(s, "기준_글", "기준_목소리", service_w), None),
               "새_글": (lambda s: s["새_글"], None), "새_목소리": (lambda s: s["새_목소리"], None)}
    weights = {"새_합침": pick_w("새_글", "새_목소리"), "혼합_합침": pick_w("기준_글", "새_목소리"),
               "새_합침_무난함X": pick_w("새_글", "새_목소리", neutral),
               "혼합_합침_무난함X": pick_w("기준_글", "새_목소리", neutral)}
    for name, w in weights.items():
        text = "새_글" if name.startswith("새") else "기준_글"
        methods[name] = ((lambda s, text=text, w=w: mix(s, text, "새_목소리", w)),
                         neutral if name.endswith("X") else None)
    table, labels, thresholds = {}, {}, {}
    for name, (fn, no_extra) in methods.items():
        thresholds[name] = tune_thresholds(fn(val), val["Y"])
        p = fn(test)
        labels[name] = predict_labels(p, thresholds[name], no_extra)
        table[name] = {**score(p, labels[name], test["Y"], test["majority"]),
                       "기준값": thresholds[name], "w": weights.get(name)}
    versus = {name: {"gain": round(table[name]["이중라벨_macro_f1"] - table["기준_합침"]["이중라벨_macro_f1"], 4),
                     "lower": round(bootstrap_lower(labels["기준_합침"], labels[name], test["Y"]), 4),
                     "top1_gain": round(table[name]["1위_macro_f1"] - table["기준_합침"]["1위_macro_f1"], 4)}
              for name in weights}

    print(f"\n평가 세트 {len(test['rows'])}문장 (정답 2개 {int((test['Y'].sum(1) > 1).sum())}) · 합침 w: 기준 {service_w}, {weights}")
    cols = ["이중라벨_macro_f1", "정확히_일치", "1위_macro_f1", "보여준_감정_수_평균", "정답2개_둘다_찾음", "더_보여준_감정_맞음", "더_보여준_비율"]
    print("방법".ljust(14) + "".join(c[:10].rjust(12) for c in cols))
    for name, r in table.items():
        print(name.ljust(14) + "".join(f"{r[c] if r[c] is not None else '-':>12}" for c in cols))
    for name, v in versus.items():
        print(f"{name} - 기준_합침: 이중 라벨 F1 {v['gain']:+.4f} (부트스트랩 95% 아래쪽 {v['lower']:+.4f}), "
              f"1위 F1 {v['top1_gain']:+.4f}")

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for name, head in heads.items():
        torch.save(head.state_dict(), OUT_DIR / f"{'text' if name == '글' else 'voice'}_head.pt")
    result = {"min_votes": MIN_VOTES, "service_w": service_w, "weights": weights, "table": table,
              "versus_service": versus, "n_test": len(test["rows"]),
              "n_test_dual": int((test["Y"].sum(1) > 1).sum()), "classes": list(EMOTIONS)}
    (OUT_DIR / "meta.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    RESULT_PATH.parent.mkdir(parents=True, exist_ok=True)
    RESULT_PATH.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"저장: {RESULT_PATH}, {OUT_DIR}")


if __name__ == "__main__":
    main()
