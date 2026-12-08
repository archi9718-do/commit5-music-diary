# 아이템 그림의 계절 색(여름·가을·겨울)을 봄 그림에서 코드로 만듦
# 사용(저장소 frontend 폴더에서): python scripts/minihome-recolor.py [--sheet 확인용.png]
# 그림(PNG)을 새로 만든 뒤에는 python scripts/minihome-webp.py로 화면에서 쓰는 WebP도 다시 만듦
# - 봄 그림 {아이템}.png는 그대로 두고(봄에 그대로 씀), 같은 폴더에 {아이템}-{summer,autumn,winter}.png를 씀
# - 등록: public/minihome/item-art-seasons.js가 이 아이템들에 seasonal 표시를 함(item-art-*.js 다음에 불러옴)
# 바꾸는 색(명세 3-1 계절 색 표): 크림 → 계절 바탕, 분홍 → 계절 주조색, 민트 → 계절 포인트색.
# 색상은 계절 색으로 바꾸고, 채도·밝기는 봄 기준색 대비 비율로 옮겨 명암(그림자·하이라이트)은 그대로 둠.
# 원목, 외곽선, 진한 빨강(딸기·체리), 초록 잎은 그대로. 꽃·식물·음식·풍경 그림처럼 색이 곧 물건인 것은 바꾸지 않음(KEEP)
import argparse
import importlib.util
import re
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / "frontend" / "public" / "minihome"
FOLDERS = ["items-v3", "items-v4", "items-v2"]
SEASONS = ["spring", "summer", "autumn", "winter"]

_spec = importlib.util.spec_from_file_location("roomfit", Path(__file__).with_name("minihome-room-fit.py"))
_fit = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_fit)
read_png, write_png = _fit.read_png, _fit.write_png

# 봄 기준색과 계절 색: (크림, 분홍, 민트)
SPRING = ("#FFF1D6", "#F4B6C8", "#BFE6D8")
PALETTE = {
    "summer": ("#FFFFFF", "#9EE3DD", "#A9D4F5"),
    "autumn": ("#FFF1D6", "#D98B6A", "#E6B85C"),
    "winter": ("#F4F1FF", "#B9A3E3", "#8E8ED0"),  # 겨울 포인트는 밤하늘 #5B5BA8을 천에 쓰기 좋게 밝힌 색
}
# 그대로 두는 아이템: 꽃·식물(꽃 색이 곧 물건), 음식, 풍경을 담은 그림·화면
KEEP = {
    "plant", "flower", "hydrangea", "tulips", "sunflowers", "cotton-vase", "succulent-pot", "cactus-pot", "daisy-vase",
    "ivy-stand", "fern-terrarium", "hanging-plant", "wreath", "strawberry-shortcake",
    "picture", "monitor", "photo-garland", "memo-grid",
    # 원목·금속뿐이라 바꿀 색이 없는 것(그림자 가장자리가 물드는 것만 막음)
    "writing-desk", "tea-table", "step-stool", "standing-mirror", "speakers", "trumpet", "violin",
    # 카탈로그 확장 46종 중: 그림·화면·사진이 곧 물건인 것, 생물·자연색인 것, 원목뿐인 것
    "artist-easel", "drawing-tablet", "photo-album", "calico-cat", "aquarium", "desk-globe", "chess-set",
}


def rgb2hsv(c):
    c = c / 255.0
    mx, mn = c.max(-1), c.min(-1)
    d = mx - mn
    h = np.zeros_like(mx)
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    m = d > 1e-6
    hr = (mx == r) & m
    hg = (mx == g) & m & ~hr
    hb = m & ~hr & ~hg
    h[hr] = ((g - b)[hr] / d[hr]) % 6
    h[hg] = (b - r)[hg] / d[hg] + 2
    h[hb] = (r - g)[hb] / d[hb] + 4
    return np.stack([h * 60, np.where(mx > 0, d / np.maximum(mx, 1e-6), 0), mx], -1)


def hsv2rgb(hsv):
    h, s, v = hsv[..., 0] / 60 % 6, hsv[..., 1], hsv[..., 2]
    i = np.floor(h).astype(int)
    f = h - i
    p, q, t = v * (1 - s), v * (1 - s * f), v * (1 - s * (1 - f))
    out = np.select([i[..., None] == k for k in range(6)],
                    [np.stack(x, -1) for x in [(v, t, p), (q, v, p), (p, v, t), (p, q, v), (t, p, v), (v, p, q)]])
    return np.clip(np.round(out * 255), 0, 255)


def hsv_of(hexcolor):
    return rgb2hsv(np.array([[int(hexcolor[i:i + 2], 16) for i in (1, 3, 5)]], float))[0]


def band(x, lo, hi, soft):
    """lo~hi 안이면 1, 경계에서 soft 폭으로 부드럽게 0(경계 근처 픽셀이 바뀌다 말아 생기는 점박이를 막음)"""
    return np.clip((x - lo) / soft + 0.5, 0, 1) * np.clip((hi - x) / soft + 0.5, 0, 1)


def hue_band(h, center, half, soft):
    d = np.abs((h - center + 180) % 360 - 180)
    return np.clip((half - d) / soft + 0.5, 0, 1)


def regions(hsv, alpha):
    """봄 그림에서 크림·분홍·민트 자리(0~1 가중치)"""
    h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    vis = (alpha > 0).astype(float)
    # 분홍: 옅은 분홍(체크 밝은 칸)까지. 진한 빨강(채도 높음), 어두운 외곽선, 주황빛 원목 그림자(색상 5° 넘음)는 뺌
    pink = vis * hue_band(h, 341, 22, 6) * band(s, 0.05, 0.62, 0.04) * band(v, 0.5, 1.2, 0.06)
    # 민트: 채도 낮은 청록만(초록 잎은 더 노랗고 채도가 높고, 하늘색 화면은 더 파래서 빠짐)
    mint = vis * hue_band(h, 162, 22, 6) * band(s, 0.08, 0.4, 0.04) * band(v, 0.5, 1.2, 0.06)
    # 크림: 노르스름하고 아주 옅은 색, 또는 거의 흰색(원목은 더 주황빛이고 채도가 높아 빠짐)
    creamy = np.maximum(hue_band(h, 49, 13, 6), np.clip((0.08 - s) / 0.04, 0, 1))
    cream = vis * creamy * band(s, -1, 0.24, 0.04) * band(v, 0.82, 1.2, 0.04)
    return cream, pink, mint


def move(hsv, src, dst):
    """색상은 계절 색으로, 채도·밝기는 봄 기준색 대비 비율로 옮긴 RGB"""
    out = hsv.copy()
    sh, sv = hsv_of(src), hsv_of(dst)
    out[..., 0] = sv[0]
    out[..., 1] = np.clip(hsv[..., 1] * sv[1] / max(sh[1], 1e-3), 0, 0.85)
    out[..., 2] = np.clip(hsv[..., 2] * sv[2] / max(sh[2], 1e-3), 0, 1)
    return hsv2rgb(out)


def recolor(rgba, season):
    if season == "spring": return rgba.copy()
    rgb = rgba[..., :3].astype(float)
    hsv = rgb2hsv(rgb)
    out = rgb.copy()
    for w, src, dst in zip(regions(hsv, rgba[..., 3]), SPRING, PALETTE[season]):
        if w.max() > 0: out = out * (1 - w[..., None]) + move(hsv, src, dst) * w[..., None]
    res = rgba.copy()
    res[..., :3] = np.clip(np.round(out), 0, 255).astype(np.uint8)
    return res


def seasonal_items():
    """계절 전용 아이템(room-surface.js ITEM_SEASONS)은 제 계절 그림 하나만 씀"""
    text = (PUBLIC / "room-surface.js").read_text(encoding="utf-8")
    block = re.search(r"const ITEM_SEASONS = \{(.*?)\};", text, re.S).group(1)
    return set(re.findall(r'"?([a-z0-9-]+)"?\s*:', block))


def contact_sheet(path, rows):
    cell = 150
    sheet = np.zeros((cell * len(rows), cell * 4, 4), np.uint8)
    for r, imgs in enumerate(rows):
        for c, (img, bg) in enumerate(imgs):
            h, w = img.shape[:2]
            f = (cell - 10) / max(h, w)
            ys = (np.arange(int(h * f)) / f).astype(int)
            xs = (np.arange(int(w * f)) / f).astype(int)
            small = img[ys][:, xs].astype(float)
            box = np.zeros((cell, cell, 3))
            box[:] = bg
            y0, x0 = (cell - small.shape[0]) // 2, (cell - small.shape[1]) // 2
            a = small[..., 3:4] / 255
            box[y0:y0 + small.shape[0], x0:x0 + small.shape[1]] = small[..., :3] * a + box[y0:y0 + small.shape[0], x0:x0 + small.shape[1]] * (1 - a)
            sheet[r * cell:(r + 1) * cell, c * cell:(c + 1) * cell, :3] = box
    sheet[..., 3] = 255
    write_png(path, sheet)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sheet", help="계절 비교 그림을 저장할 경로(확인용)")
    args = ap.parse_args()
    fixed = seasonal_items()
    done, rows = [], []
    walls = {"spring": (248, 196, 205), "summer": (190, 228, 214), "autumn": (243, 196, 150), "winter": (196, 176, 226)}
    for folder in FOLDERS:
        for path in sorted((PUBLIC / "assets" / folder).glob("*.png")):
            item_id = path.stem
            if any(item_id.endswith("-" + s) for s in SEASONS) or item_id in done: continue
            if folder == "items-v2" and item_id != "tea-table": continue
            if item_id in KEEP or item_id in fixed: continue
            img = read_png(path)
            if img.shape[2] == 3: continue
            outs = {s: recolor(img, s) for s in SEASONS}
            for s, im in outs.items():
                if s != "spring": write_png(path.with_name(f"{item_id}-{s}.png"), im)
            done.append(item_id)
            rows.append([(outs[s], walls[s]) for s in SEASONS])
    js = (
        "// 계절 색 그림 등록(frontend/scripts/minihome-recolor.py가 만듦). 봄 그림에서 크림·분홍·민트를 계절 색으로 바꾼 그림을\n"
        "// {아이템}-{summer,autumn,winter}.png로 두고, 여기 적은 아이템은 방 계절에 맞는 그림을 씀(봄은 원본 {아이템}.png).\n"
        "// item-art-*.js 다음에 불러옴.\n"
        "// 꽃·식물·음식·풍경 그림과 계절 전용 아이템은 봄 그림(또는 제 계절 그림) 하나만 씀. 이 파일을 빼면 네 계절 모두 봄 색.\n"
        "(() => {\n  const { ITEM_ART } = globalThis.MoodRoomSurface;\n"
        f"  const ids = {json_list(done)};\n"
        "  for (const id of ids) {\n"
        "    if (ITEM_ART[id]?.src) ITEM_ART[id].seasonal = true;\n"
        "  }\n})();\n"
    )
    (PUBLIC / "item-art-seasons.js").write_text(js, encoding="utf-8")
    print(f"{len(done)}종 계절 그림: {', '.join(done)}")
    if args.sheet: contact_sheet(args.sheet, rows)


def json_list(ids):
    return "[\n    " + ",\n    ".join(", ".join(f'"{i}"' for i in ids[k:k + 8]) for k in range(0, len(ids), 8)) + ",\n  ]"


if __name__ == "__main__":
    main()
