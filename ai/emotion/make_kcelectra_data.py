# make_kcelectra_data.py
# Colab 미세조정용 데이터 묶음(zip)을 만듭니다. 원본은 재배포 금지라 결과는 저장소 밖(OUT)에만 둡니다.
# 저장소 최상위에서: python -X utf8 ai/emotion/make_kcelectra_data.py  (사용법: docs/EMOTION_KCELECTRA.md)
#   학습: AI Hub 4차·5차(5명 중 3명 이상 다수결) + Codex 생성 정제 879문장
#   평가: 일기 97문장, AI Hub 5차년도_2차 holdout 1600문장 → 5차년도_2차 문장은 학습에서 모두 뺌
import csv
import random
import re
import sys
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from ai.voice_emotion.data import VOTE_COLUMNS, majority_label  # noqa: E402

DATA = Path(r"C:\work\moodwave_data")
OUT = DATA / "colab-kcelectra"
TRAIN_SCRIPT = Path(__file__).with_name("train_kcelectra_colab.py")
DIARY = DATA / "eval" / "diary-small-v1-2026-12-12.csv"
HOLDOUT = DATA / "eval" / "aihub-holdout-1600.csv"
GEN = DATA / "train_gen" / "clean-2026-12-13" / "train-gen-clean.csv"
EMOTIONS = ("좋음", "무난함", "가라앉음", "예민함")
VAL_RATIO, SEED = 0.1, 42


def norm(t: str) -> str:
    return re.sub(r"\s+", " ", t).strip()


def read_csv(path, enc="utf-8-sig"):
    with open(path, encoding=enc, newline="") as f:
        return list(csv.DictReader(f))


def write_csv(path, rows, fields):
    with open(path, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore")
        w.writeheader()
        w.writerows(rows)


banned = {norm(r["text"]) for r in read_csv(DIARY) + read_csv(HOLDOUT)}
banned |= {norm(r["발화문"]) for r in read_csv(DATA / "raw" / "5차년도_2차.csv", "cp949")}

labels = defaultdict(set)  # 같은 문장이 여러 번 나오면 라벨이 모두 같을 때만 씀
for name in ("4차년도.csv", "5차년도.csv"):
    for r in read_csv(DATA / "raw" / name, "cp949"):
        lab = majority_label([r[c] for c in VOTE_COLUMNS])
        if lab:
            labels[norm(r["발화문"])].add(lab)
for r in read_csv(GEN):
    labels[norm(r["text"])].add(r["label"])
gen_texts = {norm(r["text"]) for r in read_csv(GEN)}

dropped = Counter()
rows = []
for text, labs in labels.items():
    if not text or text in banned:
        dropped["평가 문장과 겹침"] += bool(text)
    elif len(labs) > 1:
        dropped["라벨 엇갈림"] += 1
    else:
        rows.append({"text": text, "label": labs.pop(), "source": "gen" if text in gen_texts else "aihub"})

assert all(r["label"] in EMOTIONS for r in rows)
random.Random(SEED).shuffle(rows)
n_val = int(len(rows) * VAL_RATIO)
val, train = rows[:n_val], rows[n_val:]

OUT.mkdir(exist_ok=True)
write_csv(OUT / "train.csv", train, ["text", "label", "source"])
write_csv(OUT / "val.csv", val, ["text", "label", "source"])
with zipfile.ZipFile(OUT / "moodwave-colab-data.zip", "w", zipfile.ZIP_DEFLATED) as z:
    for p in ("train.csv", "val.csv"):
        z.write(OUT / p, p)
    z.write(TRAIN_SCRIPT, TRAIN_SCRIPT.name)
    z.write(DIARY, "diary.csv")
    z.write(HOLDOUT, "holdout.csv")

for name, part in (("train", train), ("val", val)):
    c = Counter(r["label"] for r in part)
    print(name, len(part), {e: c[e] for e in EMOTIONS}, "gen", sum(r["source"] == "gen" for r in part))
print("지운 문장:", dict(dropped))
print("묶음:", OUT / "moodwave-colab-data.zip")
