# train_kcelectra_colab.py
# Colab(GPU)에서 KcELECTRA를 MoodWave 4종 감정으로 미세조정합니다.
# 같은 폴더에 train.csv, val.csv, diary.csv, holdout.csv가 있어야 합니다 (make_kcelectra_data.py가 만든 zip을 푼 것).
# 사용법·결과: docs/EMOTION_KCELECTRA.md
# 결과: kcelectra-moodwave4/ 폴더(모델+토크나이저), results.txt, kcelectra-moodwave4.zip
import csv
import random
import shutil

import numpy as np
import torch
from torch.optim import AdamW
from transformers import AutoModelForSequenceClassification, AutoTokenizer, get_linear_schedule_with_warmup

MODEL = "beomi/KcELECTRA-base-v2022"
EMOTIONS = ["좋음", "무난함", "가라앉음", "예민함"]  # 서버 emotion_mapper.EMOTIONS와 같은 순서
EPOCHS, LR, BATCH, MAXLEN, SEED = 3, 3e-5, 32, 128, 42
OUT = "kcelectra-moodwave4"
# 지금 서버(공개 모델 + 규칙 V3) 점수. 이 모델 점수는 규칙 없이 잰 값이라 참고용입니다.
BASELINE = {"diary": 0.824, "holdout": 0.441}

random.seed(SEED)
np.random.seed(SEED)
torch.manual_seed(SEED)
device = "cuda" if torch.cuda.is_available() else "cpu"
assert device == "cuda", "GPU가 없습니다: 런타임 → 런타임 유형 변경 → T4 GPU"


def read(path, col):
    with open(path, encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    return [r["text"] for r in rows], [EMOTIONS.index(r[col]) for r in rows]


def macro_f1(golds, preds):
    f1s = []
    for k in range(len(EMOTIONS)):
        tp = sum(g == k and p == k for g, p in zip(golds, preds))
        fp = sum(g != k and p == k for g, p in zip(golds, preds))
        fn = sum(g == k and p != k for g, p in zip(golds, preds))
        f1s.append(2 * tp / (2 * tp + fp + fn) if tp else 0.0)
    return sum(f1s) / len(f1s)


@torch.no_grad()
def predict(model, tok, texts):
    model.eval()
    preds = []
    for i in range(0, len(texts), 128):
        enc = tok(texts[i:i + 128], padding=True, truncation=True, max_length=MAXLEN, return_tensors="pt").to(device)
        preds += model(**enc).logits.argmax(-1).tolist()
    return preds


tok = AutoTokenizer.from_pretrained(MODEL)
model = AutoModelForSequenceClassification.from_pretrained(
    MODEL, num_labels=4, id2label=dict(enumerate(EMOTIONS)), label2id={e: i for i, e in enumerate(EMOTIONS)},
).to(device)

train_x, train_y = read("train.csv", "label")
val_x, val_y = read("val.csv", "label")
sets = {name: read(f"{name}.csv", "gold") for name in ("diary", "holdout")}

# 감정별 문장 수가 달라 적은 감정에 가중치를 줍니다
counts = np.bincount(train_y, minlength=4)
weights = torch.tensor(len(train_y) / (4 * np.maximum(counts, 1)), dtype=torch.float, device=device)
loss_fn = torch.nn.CrossEntropyLoss(weight=weights)
print("학습 감정별 수:", dict(zip(EMOTIONS, counts.tolist())))

opt = AdamW(model.parameters(), lr=LR, weight_decay=0.01)
steps = EPOCHS * ((len(train_x) + BATCH - 1) // BATCH)
sched = get_linear_schedule_with_warmup(opt, int(steps * 0.1), steps)
scaler = torch.amp.GradScaler()

best = -1.0
for epoch in range(1, EPOCHS + 1):
    model.train()
    order = np.random.permutation(len(train_x))
    for i in range(0, len(order), BATCH):
        idx = order[i:i + BATCH]
        enc = tok([train_x[j] for j in idx], padding=True, truncation=True, max_length=MAXLEN,
                  return_tensors="pt").to(device)
        y = torch.tensor([train_y[j] for j in idx], device=device)
        with torch.autocast("cuda", dtype=torch.float16):
            loss = loss_fn(model(**enc).logits.float(), y)
        opt.zero_grad()
        scaler.scale(loss).backward()
        scaler.step(opt)
        scaler.update()
        sched.step()
    f1 = macro_f1(val_y, predict(model, tok, val_x))
    print(f"epoch {epoch}: val macro F1 {f1:.3f}")
    if f1 > best:  # 검증 점수가 가장 좋은 epoch만 저장
        best = f1
        model.save_pretrained(OUT)
        tok.save_pretrained(OUT)

model = AutoModelForSequenceClassification.from_pretrained(OUT).to(device)
lines = [f"모델 {MODEL}, epochs {EPOCHS}, lr {LR}, batch {BATCH}", f"val macro F1 {best:.3f}"]
for name, (x, y) in sets.items():
    f1 = macro_f1(y, predict(model, tok, x))
    lines.append(f"{name} macro F1 {f1:.3f} (지금 서버 {BASELINE[name]:.3f}, {len(x)}문장)")
print("\n".join(lines))
with open(f"{OUT}/results.txt", "w", encoding="utf-8") as f:
    f.write("\n".join(lines) + "\n")
shutil.make_archive(OUT, "zip", OUT)
print(f"완료: {OUT}.zip")
