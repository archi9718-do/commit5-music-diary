# 미니홈피 방 배경 맞추기: ChatGPT가 그린 계절 배경(docs/minihome/room-originals/room-{season}-original.png)을
# 방 구조 규격(room-surface.js ROOM_LAYOUT: 타일 68×25, 모서리 (232, 144), 틀 464×320)에 맞춰
# frontend/public/minihome/assets/rooms/room-{season}.png(1392×960)로 다시 그림. numpy만 필요.
# 그림(PNG)을 새로 만든 뒤에는 python scripts/minihome-webp.py로 화면에서 쓰는 WebP도 다시 만듦
#
# 1) 바닥 체크무늬에 원근 격자(그림 px -> 타일 좌표 a, b)를 맞춤: docs/minihome/room-originals/floor-fit.json
#    (python minihome-room-fit.py fit 으로 다시 잼. 첫 값은 FFT로 잰 타일 주기)
# 2) 벽 밑 바닥 모서리(CORNER_SRC, 눈으로 잼)가 든 타일의 뒤 꼭짓점을 규격의 모서리로, 타일 격자를 규격 격자로 옮김
#    (python minihome-room-fit.py render)
#    render는 이어서 바닥만 칸 가운데마다 남은 어긋남을 재 부분 보정함(floor-field.json에 기록, --global-only면 안 함)
# 3) 가구 가이드 그림(docs/minihome/furniture-guides): python minihome-room-fit.py guides
#    (뒤 방향을 받을 아이템은 {아이템}-back.png도: 앞면이 보는 쪽을 분홍 화살표로)
# 창문·문 자리(ROOM_LAYOUT.windows/doors)는 결과 그림에 벽 눈금을 겹쳐 보고 네 계절을 모두 덮게 정한 값.
import sys, json, struct, zlib
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "docs/minihome/room-originals"
OUT = ROOT / "frontend/public/minihome/assets/rooms"
SEASONS = ["spring", "summer", "autumn", "winter"]
TILE, CORNER, CANVAS, SCALE = (68, 25), (232, 144), (464, 320), 3
# 벽·바닥 경계: 왼쪽 끝 y, 모서리 x, y, 오른쪽 끝 y, 문 아래 x 범위(원본 px). 바닥만 골라 격자를 맞출 때 씀
EDGE = {"spring": (765, 755, 510, 760, (1280, 1510)), "summer": (735, 752, 505, 745, (1265, 1470)),
        "autumn": (745, 755, 490, 740, (1260, 1470)), "winter": (720, 755, 482, 705, (1260, 1460))}
CORNER_SRC = {"spring": (755, 510), "summer": (752.5, 502), "autumn": (755, 490), "winter": (755, 482)}


def read_png(path):
    data = Path(path).read_bytes()
    pos, chunks, w = 8, [], None
    while pos < len(data):
        n, kind = struct.unpack(">I4s", data[pos:pos + 8])
        body = data[pos + 8:pos + 8 + n]
        if kind == b"IHDR":
            w, h, depth, color = struct.unpack(">IIBB", body[:10])
            assert depth == 8 and color in (2, 6)
            ch = 4 if color == 6 else 3
        elif kind == b"IDAT":
            chunks.append(body)
        pos += 12 + n
    raw = np.frombuffer(zlib.decompress(b"".join(chunks)), np.uint8).reshape(h, w * ch + 1)
    out = np.zeros((h, w * ch), np.int32)
    prev = np.zeros(w * ch, np.int32)
    for y in range(h):
        f, line = raw[y, 0], raw[y, 1:].astype(np.int32)
        if f == 0: cur = line
        elif f == 2: cur = (line + prev) & 255
        else:
            cur = np.zeros_like(line)
            for x in range(w * ch):
                a = cur[x - ch] if x >= ch else 0
                b = prev[x]; c = prev[x - ch] if x >= ch else 0
                if f == 1: p = a
                elif f == 3: p = (a + b) >> 1
                else:
                    pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                    p = a if pa <= pb and pa <= pc else (b if pb <= pc else c)
                cur[x] = (line[x] + p) & 255
        out[y] = prev = cur
    return out.reshape(h, w, ch).astype(np.uint8)


def write_png(path, rgba):
    h, w = rgba.shape[:2]
    raw = b"".join(b"\0" + rgba[y].tobytes() for y in range(h))
    chunk = lambda k, d: struct.pack(">I", len(d)) + k + d + struct.pack(">I", zlib.crc32(k + d))
    Path(path).write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
                          + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))


def ab(p, x, y):
    d = p[6] * x + p[7] * y + 1
    return (p[0] * x + p[1] * y + p[2]) / d, (p[3] * x + p[4] * y + p[5]) / d


def floor_mask(s, W, H, margin=22):
    yl, xc, yc, yr, door = EDGE[s]
    ys, xs = np.mgrid[0:H, 0:W]
    edge = np.where(xs < xc, yc + (yl - yc) * (xc - xs) / xc, yc + (yr - yc) * (xs - xc) / (W - xc))
    return (ys > edge + margin) & ~((xs > door[0] - 10) & (xs < door[1] + 10) & (ys < 790))


def fit(s):
    im = read_png(SRC / f"room-{s}-original.png")[..., :3].astype(float)
    H, W = im.shape[:2]
    lum = im @ [0.299, 0.587, 0.114]
    # 첫 값: 앞쪽 바닥 띠의 가로·세로 주기
    band = np.where(lum[int(H * 0.76):int(H * 0.985)] > np.median(lum[int(H * 0.76):]), 1.0, -1.0)
    def period(arr, lo, hi):
        p = (np.abs(np.fft.rfft(arr - arr.mean(-1, keepdims=True), axis=-1)) ** 2).mean(0)
        n = arr.shape[-1]
        k = max(range(1, len(p) - 1), key=lambda k: p[k] if lo <= n / k <= hi else -1)
        return n / (k + 0.5 * (p[k - 1] - p[k + 1]) / (p[k - 1] - 2 * p[k] + p[k + 1]))
    w, h = period(band, 60, 400) / 1000, period(band.T, 30, 200) / 1000
    ys, xs = np.nonzero(floor_mask(s, W, H))
    ys, xs = ys[::7], xs[::7]
    S = lum[ys, xs]; S = (S - S.mean()) / S.std()
    X, Y = xs / 1000.0, ys / 1000.0
    score = lambda q: abs(np.mean(S * np.sin(np.pi * ab(q, X, Y)[0]) * np.sin(np.pi * ab(q, X, Y)[1])))
    best, p = 0, None
    for cx in np.arange(0, w, 0.004):
        for cy in np.arange(0, h, 0.004):
            q = np.array([1 / w, 1 / h, -cx / w - cy / h, -1 / w, 1 / h, cx / w - cy / h, 0.0, 0.0])
            sc = score(q)
            if sc > best: best, p = sc, q
    steps = np.abs(p) * 0.01 + 1e-3; steps[6:] = 0.002
    for _ in range(300):
        improved = False
        for k in range(8):
            for d in (-1, 1):
                q = p.copy(); q[k] += d * steps[k]
                sc = score(q)
                if sc > best: best, p, improved = sc, q, True
        if not improved:
            steps /= 2
            if steps.max() < 1e-7: break
    return list(p)


# 바닥 부분 보정: 전체 원근 변환 뒤에도 그림의 타일이 고르지 않아 남는 어긋남(뒤 모서리·앞 좌우 끝 0.2~0.3칸)을
# 칸 가운데마다 재서(measure_field), 바닥만 그만큼 당겨 다시 그림. 벽·걸레받이는 그대로이고, 보정은 걸레받이 아래 끝에서 바로 시작함
# (경계가 걸레받이 끝선에 숨어 이음새가 보이지 않음. 걸레받이 위쪽에서 가져오지 않게 그 끝선 아래로 잘라 가져옴)
BASEBOARD_IN = 0.15  # 걸레받이 아래 끝에서 벽 쪽으로 이만큼(칸, 약 11px) 안은 걸레받이
FIELD_N, FIELD_EDGE, EDGE_SOFT = 10, 0.4, 1.5  # 보정 격자 칸 수, 재지 않는 벽 쪽 폭, 걸레받이 끝에서 벽 쪽 밀림이 0→전부로 늘어나는 폭(칸)


def floor_coords():
    Y, X = np.mgrid[0:CANVAS[1] * SCALE, 0:CANVAS[0] * SCALE]
    u = ((X + 0.5) / SCALE - CORNER[0]) / (TILE[0] / 2); v = ((Y + 0.5) / SCALE - CORNER[1]) / (TILE[1] / 2)
    return (u + v) / 2, (v - u) / 2


def sample_field(field, a, b, edge=(0.0, 0.0)):
    """칸 가운데(i + 0.5, j + 0.5)마다 잰 어긋남(da, db)을 픽셀마다 이어 붙임.
    edge: 걸레받이 아래 끝선(칸 좌표 a, b). 그 위(벽·걸레받이)는 0.
    벽과 수직인 성분(왼쪽 벽은 da, 오른쪽 벽은 db)만 걸레받이 끝에서 0으로 줄여 무늬가 끝선 밖에서 끌려오지 않게 함"""
    fa = np.clip(a - 0.5, 0, FIELD_N - 1); fb = np.clip(b - 0.5, 0, FIELD_N - 1)
    i0 = np.minimum(np.floor(fa).astype(int), FIELD_N - 2); j0 = np.minimum(np.floor(fb).astype(int), FIELD_N - 2)
    ta, tb = (fa - i0)[..., None], (fb - j0)[..., None]
    F = np.array(field, dtype=float)
    # 벽 바로 앞 줄(0번)의 벽과 나란한 성분은 한 줄 안쪽 값을 그대로 씀: 벽 쪽으로 가며 밀림이 바뀌면 벽에 닿는 줄눈이 휨
    F[0, :, 1] = F[1, :, 1]; F[:, 0, 0] = F[:, 1, 0]
    v = (F[i0, j0] * (1 - ta) * (1 - tb) + F[i0 + 1, j0] * ta * (1 - tb) + F[i0, j0 + 1] * (1 - ta) * tb + F[i0 + 1, j0 + 1] * ta * tb)
    # 벽과 나란한 성분은 걸레받이 안쪽 BASEBOARD_IN칸에서 켜짐: 걸레받이는 길이 방향으로 똑같아서 밀려도 안 보이고, 끊김 없이 이어짐
    ra = lambda t: (lambda x: x * x * (3 - 2 * x))(np.clip(t / EDGE_SOFT, 0, 1));  # 부드럽게(꺾임 없이) 켜짐
    rp = lambda t: np.clip(t / BASEBOARD_IN + 1, 0, 1)
    w = np.stack([ra(a - edge[0]) * rp(b - edge[1]), ra(b - edge[1]) * rp(a - edge[0])], -1)
    return v * w


def baseboard_edge(s, p):
    """걸레받이 아래 끝(벽 밑 바닥 모서리 CORNER_SRC)의 칸 좌표: 모서리 타일 꼭짓점에서 얼마나 앞인지(0~1칸)"""
    ac, bc = ab(np.array(p), CORNER_SRC[s][0] / 1000, CORNER_SRC[s][1] / 1000)
    return (ac - np.floor(ac), bc - np.floor(bc))


def render(s, p, field=None, write=True):
    im = read_png(SRC / f"room-{s}-original.png")[..., :3].astype(float)
    Hs, Ws = im.shape[:2]
    p = np.array(p)
    ac, bc = (np.floor(v) for v in ab(p, CORNER_SRC[s][0] / 1000, CORNER_SRC[s][1] / 1000))
    Mi = np.linalg.inv(np.array([[p[0], p[1], p[2]], [p[3], p[4], p[5]], [p[6], p[7], 1.0]]))
    a, b = floor_coords()
    if field is not None:
        # 무늬가 (da, db)만큼 밀려 있으면 그만큼 떨어진 곳에서 가져옴(바닥이면 걸레받이 끝선 아래에서만)
        edge = baseboard_edge(s, p)
        shift = sample_field(field, a, b, edge)
        a, b = a - shift[..., 0], b - shift[..., 1]
    a, b = a + ac, b + bc
    d = Mi[2, 0] * a + Mi[2, 1] * b + Mi[2, 2]
    x = np.clip((Mi[0, 0] * a + Mi[0, 1] * b + Mi[0, 2]) / d * 1000 - 0.5, 0, Ws - 1.001)
    y = np.clip((Mi[1, 0] * a + Mi[1, 1] * b + Mi[1, 2]) / d * 1000 - 0.5, 0, Hs - 1.001)
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = (x - x0)[..., None], (y - y0)[..., None]
    v = (im[y0, x0] * (1 - fx) * (1 - fy) + im[y0, x0 + 1] * fx * (1 - fy) + im[y0 + 1, x0] * (1 - fx) * fy + im[y0 + 1, x0 + 1] * fx * fy)
    rgb = np.clip(np.round(v), 0, 255).astype(np.uint8)
    if write:
        write_png(OUT / f"room-{s}.png", np.dstack([rgb, np.full(rgb.shape[:2], 255, np.uint8)]))
    return rgb


def measure_field(rgb):
    """칸 가운데마다(1.8칸 창) 체크무늬가 규격 격자에서 a·b로 밀린 양. 잴 수 없는 곳은 None"""
    lum = rgb.astype(float) @ [0.3, 0.6, 0.1]
    a, b = floor_coords()
    ok = (a >= FIELD_EDGE) & (b >= FIELD_EDGE)
    out = [[None] * FIELD_N for _ in range(FIELD_N)]
    for i in range(FIELD_N):
        for j in range(FIELD_N):
            m = ok & (np.abs(a - i - 0.5) <= 0.9) & (np.abs(b - j - 0.5) <= 0.9)
            m[::2] = False
            if m.sum() < 3000: continue
            L = lum[m]; L = (L - L.mean()) / (L.std() + 1e-6); aa, bb = a[m], b[m]
            score = lambda da, db: abs(np.mean(L * np.sin(np.pi * (aa + da)) * np.sin(np.pi * (bb + db))))
            best = max(((score(da, db), da, db) for da in np.linspace(-0.45, 0.45, 19) for db in np.linspace(-0.45, 0.45, 19)))
            for step in (0.025, 0.0125):
                c = best
                best = max(((score(c[1] + x * step, c[2] + y * step), c[1] + x * step, c[2] + y * step) for x in (-1, 0, 1) for y in (-1, 0, 1)))
            out[i][j] = (best[1], best[2]) if best[0] > 0.15 else None
    return out


def fill_field(raw):
    """이웃(8칸)의 가운데값과 0.12칸 넘게 다른 값(걸레받이에 가려 잘못 잰 모서리 등)은 버리고,
    빈 곳은 가장 가까운 잰 값으로 채우고, 이웃과 한 번 평균내 부드럽게"""
    raw = [row[:] for row in raw]
    for _ in range(2):
        bad = []
        for i in range(FIELD_N):
            for j in range(FIELD_N):
                if raw[i][j] is None: continue
                near = [raw[x][y] for x in range(i - 1, i + 2) for y in range(j - 1, j + 2)
                        if (x, y) != (i, j) and 0 <= x < FIELD_N and 0 <= y < FIELD_N and raw[x][y] is not None]
                if len(near) >= 2 and np.abs(np.array(raw[i][j]) - np.median(near, axis=0)).max() > 0.12: bad.append((i, j))
        for i, j in bad: raw[i][j] = None
    known = [(i, j) for i in range(FIELD_N) for j in range(FIELD_N) if raw[i][j] is not None]
    F = np.zeros((FIELD_N, FIELD_N, 2))
    for i in range(FIELD_N):
        for j in range(FIELD_N):
            k = raw[i][j] if raw[i][j] is not None else raw[min(known, key=lambda q: (q[0] - i) ** 2 + (q[1] - j) ** 2)[0]][min(known, key=lambda q: (q[0] - i) ** 2 + (q[1] - j) ** 2)[1]]
            F[i, j] = k
    P = np.pad(F, ((1, 1), (1, 1), (0, 0)), mode="edge")
    return (P[1:-1, 1:-1] * 4 + P[:-2, 1:-1] + P[2:, 1:-1] + P[1:-1, :-2] + P[1:-1, 2:]) / 8


def field_stats(raw):
    vals = [max(abs(v[0]), abs(v[1])) for row in raw for v in row if v is not None]
    return f"잰 곳 {len(vals)}칸, 최대 {max(vals):.2f}칸, 평균 {np.mean(vals):.3f}칸"


def render_all(local=True):
    fits = json.loads((SRC / "floor-fit.json").read_text())
    fields = {}
    for s, p in fits.items():
        rgb = render(s, p, write=not local)
        if not local: continue
        raw = measure_field(rgb)
        print(s, "보정 전:", field_stats(raw))
        field = fill_field(raw)
        for _ in range(2):  # 고친 결과를 다시 재서 남은 것을 더함
            raw = measure_field(render(s, p, field, write=False))
            field = field + fill_field(raw)
        rgb = render(s, p, field)
        print(s, "보정 후:", field_stats(measure_field(rgb)))
        fields[s] = np.round(field, 4).tolist()
    if local: (SRC / "floor-field.json").write_text(json.dumps(fields))


# ---- 가구 가이드 그림(ChatGPT 요청에 첨부) ----
# 맞춘 봄 배경 위에 아이템이 차지하는 바닥 마름모(초록)와 실제 높이의 상자(하늘색 선)를 그림. 정면 방향(앞면이 화면 오른쪽 아래):
# 가로(w)칸은 b 방향(왼쪽 벽과 나란히), 깊이(d)칸은 a 방향. 값은 scripts/minihome-art.mjs의 CORE_ART와 같게 둠
GUIDE_DIR = ROOT / "docs/minihome/furniture-guides"
ROOM_PX_PER_M = 56  # 방 원본 px / m (minihome-art.mjs ROOM_PX_PER_M)
GUIDE_ITEMS = {  # 아이템: (가로 w, 깊이 d, 높이 m). 전체 그림(all-items.png)도 이 순서로 왼쪽부터
    "bed": (3, 2, 1.0), "sofa": (3, 1, 0.85), "bookshelf": (2, 1, 1.9), "writing-desk": (2, 1, 0.75),
    "record-shelf": (2, 1, 1.0), "desk": (1, 1, 0.9), "armchair": (1, 1, 0.9), "tea-table": (1, 1, 0.5),
    "floor-lamp": (1, 1, 1.6), "round-rug": (2, 2, 0.0),
}


def draw_line(im, p0, p1, color, width=4, dash=0):
    n = int(np.hypot(*(p1 - p0))) + 1
    r = width // 2
    for i, t in enumerate(np.linspace(0, 1, n)):
        if dash and (i // dash) % 2: continue
        x, y = (p0 + (p1 - p0) * t).astype(int)
        im[max(0, y - r):y + r + 1, max(0, x - r):x + r + 1, :3] = color


def draw_item(im, origin, w, d, m):
    """origin: 칸 (0, 0)의 뒤 꼭짓점(그림 px). 차지 칸 a 0~d, b 0~w. 돌려줌: 그린 범위"""
    GREEN, CYAN = (0, 200, 83), (0, 160, 255)
    hx, hy = TILE[0] / 2 * SCALE, TILE[1] / 2 * SCALE
    pt = lambda a, b, up=0.0: np.array([origin[0] + (a - b) * hx, origin[1] + (a + b) * hy - up * SCALE])
    base = [pt(0, 0), pt(d, 0), pt(d, w), pt(0, w)]
    H, W = im.shape[:2]
    ys, xs = np.mgrid[0:H, 0:W]
    u = (xs - origin[0]) / hx; v = (ys - origin[1]) / hy
    a, b = (u + v) / 2, (v - u) / 2
    inside = (a >= 0) & (a <= d) & (b >= 0) & (b <= w)
    # 바닥에 닿은 느낌: 차지 칸 둘레에 옅은 접지 그림자(칸 밖 0.35칸까지 흐려짐)
    out = np.maximum.reduce([-a, a - d, -b, b - w, np.zeros_like(a)])
    shade = np.clip(1 - out / 0.35, 0, 1) * 0.22
    im[..., :3] = (im[..., :3] * (1 - shade[..., None])).astype(np.uint8)
    im[inside, :3] = (im[inside, :3] * 0.72 + np.array(GREEN) * 0.28).astype(np.uint8)
    for i in range(4): draw_line(im, base[i], base[(i + 1) % 4], GREEN, 3)
    pts = list(base)
    if m > 0.05:
        top = [pt(a_, b_, m * ROOM_PX_PER_M) for a_, b_ in [(0, 0), (d, 0), (d, w), (0, w)]]
        for i in range(4):
            draw_line(im, top[i], top[(i + 1) % 4], CYAN, 3)
            draw_line(im, base[i], top[i], CYAN, 3, dash=0 if i else 10)  # 뒤 모서리는 점선
        pts += top
    pts = np.array(pts)
    return pts.min(0), pts.max(0)


# 뒤 방향 그림을 받을 아이템(앞면이 화면 왼쪽 위를 봄). 낱장 가이드 {아이템}-back.png에 앞면 방향 화살표(분홍)를 더 그림
BACK_ITEMS = ["bed", "sofa", "armchair", "desk", "writing-desk"]


def draw_arrow(im, origin, w, d, toward_back=True):
    """차지 칸 가운데에서 앞면이 보는 쪽(뒤 방향이면 a가 줄어드는 쪽 = 화면 왼쪽 위)으로 화살표"""
    PINK = (255, 64, 150)
    hx, hy = TILE[0] / 2 * SCALE, TILE[1] / 2 * SCALE
    pt = lambda a, b: np.array([origin[0] + (a - b) * hx, origin[1] + (a + b) * hy])
    sign = -1 if toward_back else 1
    start, tip = pt(d / 2, w / 2), pt(d / 2 + sign * (d / 2 + 1.4), w / 2)
    draw_line(im, start, tip, PINK, 7)
    back = tip - (tip - start) / np.linalg.norm(tip - start) * 40
    side = np.array([-(tip - start)[1], (tip - start)[0]]) / np.linalg.norm(tip - start) * 22
    draw_line(im, tip, back + side, PINK, 7)
    draw_line(im, tip, back - side, PINK, 7)
    return tip


def guides():
    GUIDE_DIR.mkdir(parents=True, exist_ok=True)
    room = read_png(OUT / "room-spring.png")
    if room.shape[2] == 3: room = np.dstack([room, np.full(room.shape[:2], 255, np.uint8)])
    hx, hy = TILE[0] / 2 * SCALE, TILE[1] / 2 * SCALE
    # 낱장: 맞춘 봄 배경의 칸 (3, 2)에 놓고 둘레를 잘라 냄(실제 바닥 타일과 같은 각도·크기)
    origin = (CORNER[0] * SCALE + (3 - 2) * hx, CORNER[1] * SCALE + (3 + 2) * hy)
    for item, (w, d, m) in GUIDE_ITEMS.items():
        im = room.copy()
        lo, hi = draw_item(im, origin, w, d, m)
        pad = 90
        x0, y0 = np.maximum(0, (lo - pad).astype(int)); x1, y1 = (hi + pad).astype(int)
        write_png(GUIDE_DIR / f"{item}.png", np.ascontiguousarray(im[y0:min(y1, im.shape[0]), x0:min(x1, im.shape[1])]))
        if item in BACK_ITEMS:
            im = room.copy()
            lo, hi = draw_item(im, origin, w, d, m)
            tip = draw_arrow(im, origin, w, d)
            lo, hi = np.minimum(lo, tip), np.maximum(hi, tip)
            x0, y0 = np.maximum(0, (lo - pad).astype(int)); x1, y1 = (hi + pad).astype(int)
            write_png(GUIDE_DIR / f"{item}-back.png", np.ascontiguousarray(im[y0:min(y1, im.shape[0]), x0:min(x1, im.shape[1])]))
    # 전체: 크림색 바탕에 10종을 같은 줄(앞 꼭짓점 높이 같게)에 한 칸씩 띄워 나란히. 서로의 크기 비교용
    gap, margin = 2 * hx, 60
    width = int(sum((w + d) * hx for w, d, _ in GUIDE_ITEMS.values()) + gap * (len(GUIDE_ITEMS) - 1) + margin * 2)
    tallest = max((w + d) * hy + m * ROOM_PX_PER_M * SCALE for w, d, m in GUIDE_ITEMS.values())
    height = int(tallest + margin * 2)
    every = np.zeros((height, width, 4), np.uint8); every[...] = (255, 248, 238, 255)
    x = margin
    for w, d, m in GUIDE_ITEMS.values():
        front_y = height - margin
        draw_item(every, (x + w * hx, front_y - (w + d) * hy), w, d, m)
        x += (w + d) * hx + gap
    write_png(GUIDE_DIR / "all-items.png", every)

if __name__ == "__main__":
    fits = SRC / "floor-fit.json"
    if sys.argv[1:] == ["fit"]:
        fits.write_text(json.dumps({s: fit(s) for s in SEASONS}, indent=1))
    elif sys.argv[1:] == ["render"]:
        render_all()
    elif sys.argv[1:] == ["render", "--global-only"]:
        render_all(local=False)
    elif sys.argv[1:] == ["guides"]:
        guides()
    else:
        print("사용: python minihome-room-fit.py fit | render [--global-only] | guides")
