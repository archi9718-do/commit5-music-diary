# 소품 묶음 그림(3×3, 검은 배경) → 아이템별 그림과 등록 값
# 사용(저장소 frontend 폴더에서):
#   node -e "..."로 만든 규격 JSON이 필요 없게, 규격은 room-surface.js에서 node로 직접 읽음
#   python scripts/minihome-sheets.py
# 그림(PNG)을 새로 만든 뒤에는 python scripts/minihome-webp.py로 화면에서 쓰는 WebP도 다시 만듦
# 입력: docs/minihome/item-sheets/items-sheet-{1..16}-original.png (ChatGPT 제작, 장마다 9종(11~16장은 8종·6종, 빈 칸은 맨 뒤), 목록 순서는 SHEETS)
# 출력: public/minihome/assets/items-v4/{아이템}.png(배경을 지우고 물건만 잘라 냄, 색·디테일은 그대로)
#       public/minihome/item-art-sheets.js(ITEM_ART 등록)
# 크기는 그림에서 정하지 않고 기존 아이템 규격(itemSize의 boxW·boxH)에 맞춤: 그림 상자가 예전 그림과 같은 최대 가로·세로에 들어가게
import importlib.util
import json
import subprocess
from collections import deque
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / "frontend" / "public" / "minihome"
SRC = ROOT / "docs" / "minihome" / "item-sheets"
OUT = PUBLIC / "assets" / "items-v4"

_spec = importlib.util.spec_from_file_location("roomfit", Path(__file__).with_name("minihome-room-fit.py"))
_fit = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_fit)
read_png, write_png = _fit.read_png, _fit.write_png

SHEETS = [
    ["plant", "flower", "hydrangea", "tulips", "sunflowers", "cotton-vase", "succulent-pot", "cactus-pot", "daisy-vase"],
    ["ivy-stand", "fern-terrarium", "hanging-plant", "wreath", "maple-vase", "pinwheel", "umbrella-stand", "picnic-basket", "pumpkin"],
    ["snowman", "holiday-tree", "cherry-tree", "surf-set", "beach-chair", "snow-lantern", "ski-set", "lemonade-cart", "gift-stack"],
    ["sideboard", "dresser", "trolley", "step-stool", "rocking-chair", "gingham-ottoman", "standing-mirror", "cushion", "heart-pillow"],
    ["check-rug", "maple-leaves", "clock", "picture", "photo-garland", "memo-grid", "ribbon-mirror", "string-lights", "pendant"],
    ["lamp", "lantern", "candle", "shell-lamp", "mushroom-lamp", "star-nightlight", "moon-nightlight", "paper-globe-lamp", "digital-clock"],
    ["desktop", "laptop", "monitor", "computer-keyboard", "mouse", "television", "handheld", "camera", "heart-desk-fan"],
    ["record", "speakers", "headphones", "headphone-stand", "radio", "vinyl", "record-crate", "cassette-player", "cassette-tape"],
    ["guitar", "keyboard", "electric-guitar", "drums", "microphone", "violin", "trumpet", "accordion", "jukebox"],
    ["snowglobe", "teddy-bear", "teacup-saucer", "pastel-book-stack", "heart-jewelry-box", "rotary-phone", "film-projector", "strawberry-shortcake", "sleepy-rabbit"],
    # 11~16장: 카탈로그 확장 46종(요청 문장 docs/minihome/item-sheets/prompts-catalog-46.md). 빈 칸은 맨 뒤라 앞 칸부터 이름을 붙임
    ["wardrobe", "upright-piano", "reading-bench", "folding-screen", "vanity-table", "glass-display-case", "hanging-egg-chair", "bedside-table"],
    ["cat-tower", "aquarium", "calico-cat", "artist-easel", "telescope", "mini-arcade", "painted-dollhouse", "yarn-basket"],
    ["chess-set", "toy-blocks", "drawing-tablet", "model-train", "board-game-stack", "desk-globe", "photo-album", "slipper-pair"],
    ["cloud-wall-shelf", "macrame-wall-hanging", "pressed-flower-frame", "moon-phase-mobile", "plaid-blanket", "stationery-organizer"],
    ["espresso-machine", "electric-kettle", "bread-toaster", "stand-mixer", "mini-fridge", "kitchen-hutch", "washing-machine", "laundry-basket"],
    ["clawfoot-tub", "vanity-sink", "towel-rack", "bath-scale", "soap-pump", "upright-vacuum", "sewing-machine", "pet-bed"],
]
# 받은 그림이 3줄이 아닌 장: 장 번호 -> 줄 수(14장은 6종을 두 줄로 그림 높이 전체에 펼쳐 그림). 칸은 늘 가로 3칸
SHEET_ROWS = {14: 2}
DARK = 28        # 배경(검정)으로 보는 밝기: RGB 중 가장 큰 값이 이보다 작음
HOLE_MIN = 200   # 물건에 둘러싸인 검은 곳이 이 넓이(px) 넘으면 배경으로 지움(손잡이·다리 사이)
PAD = 4          # 잘라 낸 그림 둘레 여백(px)
MAX_TILE = 288   # 그림에서 바닥 타일 한 칸 너비(px)의 상한. 방을 가장 크게 보여도(타일 한 칸 약 140 CSS px, 2배 화면) 충분한 크기로 줄여 용량을 줄임

# 위에 소품을 올리는 새 그림의 윗면 높이(접지점에서 윗면 가운데까지 ÷ 그림 높이). 그림을 보고 잼.
# dresser: 그림 가운데 열에서 윗면이 30~90px(앵커 398, 높이 402) → 가운데 60px → 0.84(예전 0.9는 뒤 모서리 근처라 소품이 떠 보였음)
TOPS = {"sideboard": 0.78, "dresser": 0.84, "trolley": 0.62, "rocking-chair": 0.4}
# 좌우 대칭인 갓: 밝은 곳(하이라이트)이 한쪽에 몰려 있어도 빛 가로 위치는 그림 가운데
LIGHT_CENTERED = {"pendant"}


def item_specs(ids):
    script = (
        "require('./room-surface.js');const S=globalThis.MoodRoomSurface;const ids=JSON.parse(process.argv[1]);"
        "console.log(JSON.stringify(Object.fromEntries(ids.map(id=>[id,{size:S.itemSize(id),wall:S.WALL_ITEMS.has(id),"
        "covering:S.FLOOR_COVERINGS.has(id),light:Boolean(S.LIGHT_ITEMS[id]),window:S.WINDOW_DECOR[id]??null}]))))"
    )
    out = subprocess.run(["node", "-e", script, json.dumps(ids)], cwd=PUBLIC, capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def label(mask):
    """4방향으로 이어진 덩어리 번호(0은 바깥)"""
    h, w = mask.shape
    lab = np.zeros((h, w), np.int32)
    n = 0
    for y0, x0 in zip(*np.nonzero(mask)):
        if lab[y0, x0]: continue
        n += 1
        lab[y0, x0] = n
        q = deque([(y0, x0)])
        while q:
            y, x = q.popleft()
            for yy, xx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= yy < h and 0 <= xx < w and mask[yy, xx] and not lab[yy, xx]:
                    lab[yy, xx] = n
                    q.append((yy, xx))
    return lab, n


def background(rgb):
    """테두리와 이어진 검은 곳 + 물건에 둘러싸인 넓은 검은 곳"""
    dark = rgb.max(2) < DARK
    small = dark[::2, ::2]
    lab, n = label(small)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    area = np.bincount(lab.ravel(), minlength=n + 1) * 4
    keep = np.array([i in edge or area[i] > HOLE_MIN for i in range(n + 1)])
    keep[0] = False
    bg = keep[lab].repeat(2, 0).repeat(2, 1)[: dark.shape[0], : dark.shape[1]]
    return bg & dark


def split(rgb, bg, rows=3):
    """물건 덩어리를 무게중심이 속한 칸(rows줄 × 3칸)에 나눠 담음 → 칸마다 그림 영역(bool)"""
    H, W = bg.shape
    fg = ~bg
    small = fg[::4, ::4].copy()
    lab, n = label(small)
    cells = [np.zeros_like(fg) for _ in range(rows * 3)]
    big = lab.repeat(4, 0).repeat(4, 1)[:H, :W]
    for i in range(1, n + 1):
        ys, xs = np.nonzero(lab == i)
        if len(ys) < 3: continue  # 아주 작은 부스러기
        cy, cx = ys.mean() * 4, xs.mean() * 4
        k = min(rows - 1, int(cy / (H / rows))) * 3 + min(2, int(cx / (W / 3)))
        cells[k] |= (big == i) & fg
    return cells


def shrink(rgba, f):
    """f배(<1)로 줄이기: 알파를 곱한 색을 반씩 평균내고, 남은 배율은 선형 보간"""
    img = rgba.astype(float)
    img[..., :3] *= img[..., 3:4] / 255
    while f <= 0.5:
        h, w = img.shape[0] // 2 * 2, img.shape[1] // 2 * 2
        img = img[:h, :w].reshape(h // 2, 2, w // 2, 2, 4).mean((1, 3))
        f *= 2
    if f < 0.999:
        h, w = img.shape[:2]
        nh, nw = max(1, round(h * f)), max(1, round(w * f))
        ys = np.clip((np.arange(nh) + 0.5) / f - 0.5, 0, h - 1); xs = np.clip((np.arange(nw) + 0.5) / f - 0.5, 0, w - 1)
        y0, x0 = np.floor(ys).astype(int), np.floor(xs).astype(int)
        y1, x1 = np.minimum(y0 + 1, h - 1), np.minimum(x0 + 1, w - 1)
        ty, tx = (ys - y0)[:, None, None], (xs - x0)[None, :, None]
        img = (img[y0][:, x0] * (1 - ty) * (1 - tx) + img[y1][:, x0] * ty * (1 - tx)
               + img[y0][:, x1] * (1 - ty) * tx + img[y1][:, x1] * ty * tx)
    a = img[..., 3:4]
    img[..., :3] = np.where(a > 0, img[..., :3] * 255 / np.maximum(a, 1e-6), 0)
    return np.clip(np.round(img), 0, 255).astype(np.uint8)


def bright_spot(rgba, centered=False):
    """빛나는 곳: 가장 밝은 3% 픽셀의 가운데(그림 너비·높이 대비 비율). centered면 가로는 보이는 그림의 가운데"""
    a = rgba[..., 3] > 0
    v = rgba[..., :3].astype(int).sum(2)
    thr = np.percentile(v[a], 97)
    ys, xs = np.nonzero(a & (v >= thr))
    h, w = a.shape
    if centered:
        vx = np.nonzero(a.any(0))[0]
        return round((vx.min() + vx.max() + 1) / 2 / w, 2), round(ys.mean() / h, 2)
    return round(xs.mean() / w, 2), round(ys.mean() / h, 2)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    ids = [i for s in SHEETS for i in s]
    specs = item_specs(ids)
    lines = []
    for n, names in enumerate(SHEETS, 1):
        rgb = read_png(SRC / f"items-sheet-{n}-original.png")[..., :3]
        bg = background(rgb)
        for item_id, region in zip(names, split(rgb, bg, SHEET_ROWS.get(n, 3))):
            ys, xs = np.nonzero(region)
            y0, y1, x0, x1 = int(ys.min()), int(ys.max()) + 1, int(xs.min()), int(xs.max()) + 1
            h, w = y1 - y0 + 2 * PAD, x1 - x0 + 2 * PAD
            spec = specs[item_id]
            win = spec["window"]
            # 창문 가랜드는 예전처럼 정사각 칸에 그려 보이는 위 끝을 contentTop에 맞춤(windowLayout이 정사각 그림을 가정)
            if win and win["slot"] == "top":
                side = max(w, h)
                top = round(win["contentTop"] * side)
                h = max(side, top + h)
                oy, ox = top, (side - w) // 2 + PAD
                w = side
            elif win:
                side = max(w, h)
                oy, ox = (side - h) // 2 + PAD, (side - w) // 2 + PAD
                h = w = side
            else:
                oy, ox = PAD, PAD
            rgba = np.zeros((h, w, 4), np.uint8)
            crop = region[y0:y1, x0:x1]
            rgba[oy:oy + crop.shape[0], ox:ox + crop.shape[1], :3] = rgb[y0:y1, x0:x1]
            rgba[oy:oy + crop.shape[0], ox:ox + crop.shape[1], 3] = np.where(crop, 255, 0)

            size = spec["size"]
            cw, ch = x1 - x0, y1 - y0  # 보이는 그림 크기
            entry = {"canvas": [w, h]}
            if spec["wall"]:
                # 벽: 벽 칸 한 칸 = tile/2 px. 보이는 그림이 boxW·boxH(벽 칸 단위) 안에 들어가게
                entry["tile"] = round(2 * max(cw / size["boxW"], ch / size["boxH"]), 1)
            elif spec["covering"]:
                entry["tile"] = round(cw / size["boxW"], 1)
                entry["anchor"] = [round(w / 2, 1), round(h / 2, 1)]
                entry["fill"] = 0
            else:
                tile = max(cw / size["boxW"], ch / size["boxH"])
                entry["tile"] = round(tile, 1)
                # 접지점: 그림 아래 끝, 가로는 그림 가운데(늘어진 끈·코드가 맨 아래에 있어도 치우치지 않게)
                entry["anchor"] = [round(ox + cw / 2, 1), oy + ch]
                entry["fill"] = round(min(1.0, (cw / tile) / ((size["w"] + size["d"]) / 2)), 2)
            # 타일이 MAX_TILE보다 크면 그만큼 줄임(크기·접지점 값도 같은 배율로)
            f = min(1.0, MAX_TILE / entry["tile"])
            if f < 1:
                rgba = shrink(rgba, f)
                fy, fx = rgba.shape[0] / h, rgba.shape[1] / w
                entry["canvas"] = [rgba.shape[1], rgba.shape[0]]
                entry["tile"] = round(entry["tile"] * fx, 1)
                if "anchor" in entry: entry["anchor"] = [round(entry["anchor"][0] * fx, 1), round(entry["anchor"][1] * fy, 1)]
            write_png(OUT / f"{item_id}.png", rgba)
            if win:
                # 창문 장식: 그림에서 실제로 보이는 영역 [x0, y0, x1, y1](px, canvas 기준). 창 높이에 맞춰 줄일 때 씀
                vy, vx = np.nonzero(rgba[..., 3] > 0)
                entry["content"] = [int(vx.min()), int(vy.min()), int(vx.max()) + 1, int(vy.max()) + 1]
            entry["direction"] = 0
            if item_id in TOPS: entry["top"] = TOPS[item_id]
            if spec["light"]:
                lx, ly = bright_spot(rgba, item_id in LIGHT_CENTERED)
                entry["light"] = {"x": lx, "y": ly}
            lines.append(f'  art("{item_id}", {json.dumps(entry, ensure_ascii=False, default=float)});')
            print(item_id, entry)
    js = (
        "// 핵심 10종 밖의 소품 그림(2026-12-08, 1~10장 90종 + 11~16장 카탈로그 확장 46종). ChatGPT가 3×3 묶음으로 그린 원본(docs/minihome/item-sheets)에서\n"
        "// frontend/scripts/minihome-sheets.py가 배경을 지우고 잘라 냄(색·디테일은 그대로). 이 파일은 그 스크립트가 만듦.\n"
        "// 크기는 기존 아이템 규격(itemSize의 boxW·boxH)에 맞춘 값이고, 정면 한 장만 있어 옆 방향은 좌우 반전으로 보여 줌.\n"
        "// item-art-v2.js 다음에 불러 ITEM_ART에 등록함. 이 파일(과 index.html의 script 줄)을 빼면 예전 48×48 그림으로 돌아감.\n"
        "(() => {\n  const { ITEM_ART } = globalThis.MoodRoomSurface;\n"
        "  const art = (itemId, entry) => {\n    ITEM_ART[itemId] = { src: `assets/items-v4/${itemId}.webp`, ...entry };\n  };\n"
        + "\n".join(lines) + "\n})();\n"
    )
    (PUBLIC / "item-art-sheets.js").write_text(js, encoding="utf-8")
    print(f"{len(lines)}종 등록")


if __name__ == "__main__":
    main()
