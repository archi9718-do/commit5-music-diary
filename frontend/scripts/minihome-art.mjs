// 미니홈피 새 규격(아이소메트릭) 아이템 그림 검사·후처리 도구. 외부 패키지 없이 Node만 씀.
//
//   후처리: node scripts/minihome-art.mjs prepare <받은 그림 폴더> --out <내보낼 폴더> [--only bed,sofa] [--colors 48] [--key ff00ff]
//   검사:   node scripts/minihome-art.mjs check [--dir <그림 폴더>] [--only bed,sofa]
//
// 받은 그림 파일 이름은 최종 이름과 같게: {아이템}-{계절}.png(정면), {아이템}-{계절}-front-side.png, -back.png, -back-side.png.
// 크기·배경은 자유(큰 그림, 단색 배경이나 투명 배경). prepare가 하는 일:
//   1) 배경 제거: 투명 배경이면 그대로, 아니면 테두리와 이어진 배경색(또는 --key 색)을 투명하게
//   2) 크기 맞춤: 상자 모양 가구는 보이는 그림의 가로를 차지 칸 마름모 너비((a+b)×32px)에, 가늘고 긴 것(fit: height)은 정한 높이에
//   3) 반투명 정리(알파 0/255), 색 수 줄이기(기본 48색)
//   4) 같은 아이템의 모든 방향·계절 그림을 같은 캔버스에: 그림 아래 끝을 앞 꼭짓점 높이(H − 4)에, 왼쪽 끝을 여백 8px에
//      (fit: height는 밑동 가운데를 앞 꼭짓점 x에)
//   5) room-surface.js에 붙여 넣을 ITEM_ART 줄을 출력
// 기존 그림 폴더(public/minihome/assets/items)에 바로 쓰려면 --replace를 붙여야 함(기본은 거부).
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateSync, deflateSync } from "node:zlib";

const here = dirname(fileURLToPath(import.meta.url));
await import(new URL("../public/minihome/room-surface.js", import.meta.url));
const { itemFootprint, ITEM_ART, ART_TILE_PX, DIRECTIONS } = globalThis.MoodRoomSurface;
const ITEMS_DIR = resolve(here, "../public/minihome/assets/items");
const SEASONS = ["spring", "summer", "autumn", "winter"];
const PAD = [8, 4]; // 좌우 여백, 아래 여백(px)
const TOP_MARGIN = 8;

// 핵심 10종 규격: fit(크기 맞춤 방식: width 보이는 가로 = 마름모 너비, 아래 끝 = 앞 꼭짓점 / height 정한 높이, 밑동 가운데 =
// 앞 꼭짓점 x / center 마름모 너비 × widthRatio, 그림 가운데 = 마름모 가운데), meters(물체의 실제 높이 m, 러그는 두께)
// height(1배 원본에서 보이는 그림의 예상 높이 px = 바닥 마름모 높이 + 물체 높이, 타일 너비 ART_TILE_PX 기준), canvasH(캔버스 높이)
// - 바닥 마름모: 방 타일 비율(ROOM_LAYOUT.tile, 최종 배경에서 잰 68×25)을 따름. 가로 (가로 + 깊이) × 32, 높이는 그 × 25/68
// - 높이 1m: 방 원본 56px(배경의 아치 문 높이 116px ≈ 2.05m에서 잼)을 타일 너비 64 기준으로 바꾼 값
// 캔버스 너비 = (가로 + 깊이) × 32 + 16. 실제 그림이 더 높으면 캔버스 높이를 8px 단위로 늘림(모든 방향·계절 같게)
const { ROOM_LAYOUT } = globalThis.MoodRoomSurface;
export const FLOOR_SLOPE = ROOM_LAYOUT.tile[1] / ROOM_LAYOUT.tile[0];
export const ROOM_PX_PER_M = 56;
export const ART_PX_PER_M = ROOM_PX_PER_M * (ART_TILE_PX / ROOM_LAYOUT.tile[0]);
const CORE_SPECS = {
  bed: { fit: "width", meters: 1.0 }, // 머리판
  sofa: { fit: "width", meters: 0.85 }, // 등받이
  bookshelf: { fit: "width", meters: 1.9 },
  "writing-desk": { fit: "width", meters: 0.75 },
  desk: { fit: "width", meters: 0.9 }, // 의자 등받이
  armchair: { fit: "width", meters: 0.9 },
  "tea-table": { fit: "width", meters: 0.5 },
  "record-shelf": { fit: "width", meters: 1.0 },
  "floor-lamp": { fit: "height", meters: 1.6 },
  // 러그: 마름모 너비의 widthRatio로 맞추고 마름모 한가운데에(둥근 러그가 차지 칸 안에 거의 들어감)
  "round-rug": { fit: "center", widthRatio: 0.9, meters: 0.03 },
};
export const CORE_ART = Object.fromEntries(Object.entries(CORE_SPECS).map(([itemId, spec]) => {
  const { na, nb } = itemFootprint(itemId, 0);
  const diamondH = (na + nb) * (ART_TILE_PX / 2) * FLOOR_SLOPE;
  // 러그는 둥근 면이 마름모 너비의 widthRatio만큼만 차지
  const height = Math.round((spec.fit === "center" ? diamondH * spec.widthRatio : diamondH) + spec.meters * ART_PX_PER_M);
  return [itemId, { ...spec, height, canvasH: Math.ceil((height + PAD[1] + TOP_MARGIN) / 8) * 8 }];
}));

// ---- PNG 읽기·쓰기(8비트 회색·RGB·팔레트·회색+알파·RGBA, 비인터레이스) ----
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error("PNG가 아님");
  let pos = 8;
  let width = 0;
  let height = 0;
  let depth = 0;
  let type = 0;
  let interlace = 0;
  let palette = null;
  let trns = null;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const name = buf.toString("latin1", pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (name === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      depth = data[8];
      type = data[9];
      interlace = data[12];
    } else if (name === "PLTE") palette = data;
    else if (name === "tRNS") trns = data;
    else if (name === "IDAT") idat.push(data);
    else if (name === "IEND") break;
    pos += 12 + len;
  }
  if (depth !== 8 || interlace) throw new Error(`지원하지 않는 PNG(비트 깊이 ${depth}, 인터레이스 ${interlace})`);
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const out = pixels.subarray(y * stride, (y + 1) * stride);
    const prev = y ? pixels.subarray((y - 1) * stride, y * stride) : null;
    for (let i = 0; i < stride; i += 1) {
      const left = i >= channels ? out[i - channels] : 0;
      const up = prev ? prev[i] : 0;
      const upLeft = prev && i >= channels ? prev[i - channels] : 0;
      let value = line[i];
      if (filter === 1) value += left;
      else if (filter === 2) value += up;
      else if (filter === 3) value += (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        value += pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
      }
      out[i] = value & 0xff;
    }
  }
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    const s = i * channels;
    let r;
    let g;
    let b;
    let a = 255;
    if (type === 0) { r = g = b = pixels[s]; if (trns && trns.readUInt16BE(0) === r) a = 0; }
    else if (type === 2) {
      [r, g, b] = [pixels[s], pixels[s + 1], pixels[s + 2]];
      if (trns && trns.readUInt16BE(0) === r && trns.readUInt16BE(2) === g && trns.readUInt16BE(4) === b) a = 0;
    } else if (type === 3) {
      const k = pixels[s];
      [r, g, b] = [palette[k * 3], palette[k * 3 + 1], palette[k * 3 + 2]];
      if (trns && k < trns.length) a = trns[k];
    } else if (type === 4) { r = g = b = pixels[s]; a = pixels[s + 1]; }
    else [r, g, b, a] = [pixels[s], pixels[s + 1], pixels[s + 2], pixels[s + 3]];
    rgba.set([r, g, b, a], i * 4);
  }
  return { width, height, rgba, colorType: type };
}

export function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  const chunk = (name, data) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length, 0);
    head.write(name, 4, "latin1");
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
    return Buffer.concat([head, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---- 그림 다루기 ----
const dist2 = (rgba, i, [r, g, b]) => (rgba[i] - r) ** 2 + (rgba[i + 1] - g) ** 2 + (rgba[i + 2] - b) ** 2;

// 배경 제거: 투명 픽셀이 1% 넘게 있으면 이미 투명 배경으로 봄. 아니면 key 색(없으면 테두리에 가장 많은 색)과
// 가까운 색 중 테두리와 이어진 곳을 투명하게. key를 주면 이어지지 않은 곳(손잡이 사이 등)의 key 색도 지움
// holes: 테두리와 이어지지 않았어도 배경색과 거의 같은(holeTolerance 안) 덩어리가 holes px 이상이면 지움
// (책상 다리 사이, 의자 등받이 살 사이처럼 가구에 둘러싸인 배경). 0이면 안 함
export function removeBackground(img, { key = null, tolerance = 60, holes = 0, holeTolerance = 40 } = {}) {
  const { width: w, height: h, rgba } = img;
  let clear = 0;
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] < 128) clear += 1;
  if (clear > w * h * 0.01 && !key) return img;
  let bg = key;
  if (!bg) {
    const counts = new Map();
    const add = (x, y) => {
      const i = (y * w + x) * 4;
      const c = `${rgba[i] >> 3},${rgba[i + 1] >> 3},${rgba[i + 2] >> 3}`;
      counts.set(c, (counts.get(c) ?? 0) + 1);
    };
    for (let x = 0; x < w; x += 1) { add(x, 0); add(x, h - 1); }
    for (let y = 0; y < h; y += 1) { add(0, y); add(w - 1, y); }
    const top = [...counts.entries()].sort((p, q) => q[1] - p[1])[0][0].split(",").map((v) => Number(v) * 8 + 4);
    bg = top;
  }
  const tol2 = tolerance ** 2;
  const out = new Uint8Array(rgba);
  const seen = new Uint8Array(w * h);
  const stack = [];
  for (let x = 0; x < w; x += 1) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y += 1) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const p = stack.pop();
    if (seen[p]) continue;
    seen[p] = 1;
    if (dist2(out, p * 4, bg) > tol2) continue;
    out[p * 4 + 3] = 0;
    const x = p % w;
    const y = (p - x) / w;
    if (x > 0) stack.push(p - 1);
    if (x < w - 1) stack.push(p + 1);
    if (y > 0) stack.push(p - w);
    if (y < h - 1) stack.push(p + w);
  }
  if (key) for (let p = 0; p < w * h; p += 1) if (dist2(out, p * 4, bg) <= tol2) out[p * 4 + 3] = 0;
  if (holes > 0) {
    const htol2 = holeTolerance ** 2;
    const mark = new Uint8Array(w * h);
    for (let start = 0; start < w * h; start += 1) {
      if (mark[start] || out[start * 4 + 3] === 0 || dist2(out, start * 4, bg) > htol2) continue;
      const region = [];
      const todo = [start];
      mark[start] = 1;
      while (todo.length) {
        const p = todo.pop();
        region.push(p);
        const x = p % w;
        for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
          if (q < 0 || q >= w * h || mark[q] || out[q * 4 + 3] === 0 || dist2(out, q * 4, bg) > htol2) continue;
          mark[q] = 1;
          todo.push(q);
        }
      }
      if (region.length >= holes) for (const p of region) out[p * 4 + 3] = 0;
    }
  }
  return { ...img, rgba: out };
}

// 보이는 영역 [x0, y0, x1, y1)(알파 128 이상)
export function contentBounds({ width: w, height: h, rgba }, threshold = 128) {
  let x0 = w;
  let y0 = h;
  let x1 = 0;
  let y1 = 0;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    if (rgba[(y * w + x) * 4 + 3] < threshold) continue;
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1);
  }
  return x1 > x0 ? [x0, y0, x1, y1] : null;
}

function crop(img, [x0, y0, x1, y1]) {
  const w = x1 - x0;
  const h = y1 - y0;
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y += 1) rgba.set(img.rgba.subarray(((y0 + y) * img.width + x0) * 4, ((y0 + y) * img.width + x1) * 4), y * w * 4);
  return { width: w, height: h, rgba };
}

// 면적 평균으로 줄이기(알파 곱해서 평균), 알파는 0/255로 정리
function resize(img, tw, th, { soft = false } = {}) {
  const { width: sw, height: sh, rgba } = img;
  const out = new Uint8Array(tw * th * 4);
  const fx = sw / tw;
  const fy = sh / th;
  for (let ty = 0; ty < th; ty += 1) {
    const sy0 = ty * fy;
    const sy1 = sy0 + fy;
    for (let tx = 0; tx < tw; tx += 1) {
      const sx0 = tx * fx;
      const sx1 = sx0 + fx;
      let r = 0; let g = 0; let b = 0; let a = 0; let area = 0;
      for (let sy = Math.floor(sy0); sy < Math.min(sh, Math.ceil(sy1)); sy += 1) {
        const wy = Math.min(sy + 1, sy1) - Math.max(sy, sy0);
        for (let sx = Math.floor(sx0); sx < Math.min(sw, Math.ceil(sx1)); sx += 1) {
          const wgt = wy * (Math.min(sx + 1, sx1) - Math.max(sx, sx0));
          const i = (sy * sw + sx) * 4;
          const alpha = rgba[i + 3] / 255;
          r += rgba[i] * alpha * wgt; g += rgba[i + 1] * alpha * wgt; b += rgba[i + 2] * alpha * wgt;
          a += alpha * wgt; area += wgt;
        }
      }
      const o = (ty * tw + tx) * 4;
      if (soft && area && a / area >= 1 / 255) out.set([Math.round(r / a), Math.round(g / a), Math.round(b / a), Math.round((a / area) * 255)], o);
      else if (!soft && area && a / area >= 0.5) out.set([Math.round(r / a), Math.round(g / a), Math.round(b / a), 255], o);
    }
  }
  return { width: tw, height: th, rgba: out };
}

// 중앙값 나누기로 색 수 줄이기(불투명 픽셀만)
function quantize(img, colors) {
  const { rgba } = img;
  const pixels = [];
  for (let i = 0; i < rgba.length; i += 4) if (rgba[i + 3]) pixels.push([rgba[i], rgba[i + 1], rgba[i + 2]]);
  const unique = new Set(pixels.map((p) => p.join(","))).size;
  if (unique <= colors) return { img, colors: unique };
  let boxes = [pixels];
  while (boxes.length < colors) {
    let best = -1;
    let bestRange = 0;
    let bestAxis = 0;
    boxes.forEach((box, index) => {
      if (box.length < 2) return;
      for (let axis = 0; axis < 3; axis += 1) {
        let min = 255; let max = 0;
        for (const p of box) { min = Math.min(min, p[axis]); max = Math.max(max, p[axis]); }
        if (max - min > bestRange) { bestRange = max - min; best = index; bestAxis = axis; }
      }
    });
    if (best < 0) break;
    const box = boxes[best].sort((p, q) => p[bestAxis] - q[bestAxis]);
    const mid = box.length >> 1;
    boxes.splice(best, 1, box.slice(0, mid), box.slice(mid));
  }
  const palette = boxes.map((box) => [0, 1, 2].map((axis) => Math.round(box.reduce((s, p) => s + p[axis], 0) / box.length)));
  const out = new Uint8Array(rgba);
  const memo = new Map();
  for (let i = 0; i < out.length; i += 4) {
    if (!out[i + 3]) continue;
    const keyColor = (out[i] << 16) | (out[i + 1] << 8) | out[i + 2];
    let c = memo.get(keyColor);
    if (!c) {
      c = palette.reduce((bestColor, p) => (dist2(out, i, p) < dist2(out, i, bestColor) ? p : bestColor));
      memo.set(keyColor, c);
    }
    out.set(c, i);
  }
  return { img: { ...img, rgba: out }, colors: palette.length };
}

function mirror(img) {
  const out = new Uint8Array(img.rgba.length);
  for (let y = 0; y < img.height; y += 1) for (let x = 0; x < img.width; x += 1) {
    const i = (y * img.width + x) * 4;
    out.set(img.rgba.subarray(i, i + 4), (y * img.width + (img.width - 1 - x)) * 4);
  }
  return { ...img, rgba: out };
}

// 밑동 가운데 x(아래 끝에서 rows줄 안의 불투명 픽셀 평균)
function baseCenter({ width: w, height: h, rgba }, rows = 4) {
  let sum = 0;
  let n = 0;
  for (let y = Math.max(0, h - rows); y < h; y += 1) for (let x = 0; x < w; x += 1) {
    if (rgba[(y * w + x) * 4 + 3] >= 128) { sum += x + 0.5; n += 1; }
  }
  return n ? sum / n : w / 2;
}

// ---- 파일 이름 ----
function parseName(file) {
  const match = /^([a-z0-9-]+?)-(spring|summer|autumn|winter)(?:-(front-side|back-side|back))?\.png$/.exec(file);
  return match ? { itemId: match[1], season: match[2], direction: match[3] ? DIRECTIONS.indexOf(match[3]) : 0 } : null;
}

function artCanvas(itemId, spec) {
  const { na, nb } = itemFootprint(itemId, 0);
  return [(na + nb) * (ART_TILE_PX / 2) + PAD[0] * 2, spec.canvasH];
}

// 방향별 앞 꼭짓점(기준점) x
const anchorX = (itemId, direction) => PAD[0] + itemFootprint(itemId, direction).na * (ART_TILE_PX / 2);

function args(argv) {
  const opts = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i].startsWith("--")) {
      const name = argv[i].slice(2);
      opts[name] = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[(i += 1)] : true;
    } else opts._.push(argv[i]);
  }
  return opts;
}

function prepare(opts) {
  const input = resolve(opts._[1] ?? "");
  if (!opts._[1] || !existsSync(input)) throw new Error("받은 그림 폴더를 적어 주세요");
  if (!opts.out) throw new Error("--out <내보낼 폴더>가 필요해요(기존 그림을 덮어쓰지 않게 따로 내보냄)");
  const out = resolve(opts.out);
  if (out === ITEMS_DIR && !opts.replace) throw new Error("기존 그림 폴더에 바로 쓰려면 --replace를 붙이세요");
  mkdirSync(out, { recursive: true });
  const only = opts.only ? new Set(String(opts.only).split(",")) : null;
  const key = opts.key ? String(opts.key).match(/../g).map((h) => parseInt(h, 16)) : null;
  const maxColors = Number(opts.colors ?? 48);
  const byItem = new Map();
  for (const file of readdirSync(input)) {
    const info = parseName(file);
    if (!info || !CORE_ART[info.itemId] || (only && !only.has(info.itemId))) continue;
    if (!byItem.has(info.itemId)) byItem.set(info.itemId, []);
    byItem.get(info.itemId).push({ file, ...info });
  }
  const lines = [];
  for (const [itemId, files] of byItem) {
    const spec = CORE_ART[itemId];
    const [W] = artCanvas(itemId, spec);
    const prepared = files.map((entry) => {
      const source = removeBackground(decodePng(readFileSync(join(input, entry.file))), { key });
      const bounds = contentBounds(source);
      if (!bounds) throw new Error(`${entry.file}: 보이는 그림이 없음`);
      const cropped = crop(source, bounds);
      const { na, nb } = itemFootprint(itemId, entry.direction);
      const diamondW = (na + nb) * (ART_TILE_PX / 2);
      const scale = spec.fit === "height" ? spec.height / cropped.height
        : spec.fit === "center" ? (diamondW * spec.widthRatio) / cropped.width
          : diamondW / cropped.width;
      const resized = resize(cropped, Math.max(1, Math.round(cropped.width * scale)), Math.max(1, Math.round(cropped.height * scale)));
      const { img, colors } = quantize(resized, maxColors);
      return { ...entry, img, colors, source: [source.width, source.height], scale };
    });
    // 옆 방향 그림이 없으면 정면·뒤 그림을 좌우 반전해 만듦(--no-mirror로 끔). 좌우 대칭 가구는 정면·뒤만 받으면 됨
    if (!opts["no-mirror"]) {
      for (const p of [...prepared]) {
        if (p.direction !== 0 && p.direction !== 2) continue;
        const side = p.direction + 1;
        if (prepared.some((q) => q.season === p.season && q.direction === side)) continue;
        const file = `${itemId}-${p.season}-${DIRECTIONS[side]}.png`;
        prepared.push({ ...p, file, direction: side, img: mirror(p.img), mirrored: true });
      }
    }
    // 모든 방향·계절이 같은 캔버스: 가장 높은 그림이 들어가게 8px 단위로
    const tallest = Math.max(...prepared.map((p) => p.img.height));
    const H = Math.max(spec.canvasH, Math.ceil((tallest + PAD[1] + TOP_MARGIN) / 8) * 8);
    for (const p of prepared) {
      const canvas = new Uint8Array(W * H * 4);
      const { na, nb } = itemFootprint(itemId, p.direction);
      const center = [PAD[0] + (na + nb) * (ART_TILE_PX / 4), H - PAD[1] - (na + nb) * (ART_TILE_PX / 8)];
      const left = spec.fit === "height" ? Math.round(anchorX(itemId, p.direction) - baseCenter(p.img))
        : spec.fit === "center" ? Math.round(center[0] - p.img.width / 2)
          : PAD[0];
      const top = spec.fit === "center" ? Math.round(center[1] - p.img.height / 2) : H - PAD[1] - p.img.height;
      for (let y = 0; y < p.img.height; y += 1) for (let x = 0; x < p.img.width; x += 1) {
        const cx = left + x;
        const cy = top + y;
        if (cx < 0 || cy < 0 || cx >= W || cy >= H) continue;
        canvas.set(p.img.rgba.subarray((y * p.img.width + x) * 4, (y * p.img.width + x) * 4 + 4), (cy * W + cx) * 4);
      }
      writeFileSync(join(out, p.file), encodePng(W, H, canvas));
      const warn = Math.abs(p.img.height - spec.height) > spec.height * 0.2 ? ` ⚠ 예상 높이 ${spec.height}px와 20% 넘게 다름` : "";
      if (p.mirrored) { console.log(`${p.file}: 반전해서 만듦`); continue; }
      console.log(`${p.file}: 원본 ${p.source.join("×")} → 그림 ${p.img.width}×${p.img.height}, 캔버스 ${W}×${H}, ${p.colors}색${warn}`);
    }
    const dirs = new Set(prepared.map((p) => p.direction));
    lines.push(`    "${itemId}": { canvas: [${W}, ${H}], pad: [${PAD.join(", ")}] },${dirs.size < 4 ? ` // 방향 ${dirs.size}개만 있음` : ""}`);
  }
  console.log("\n// room-surface.js의 ITEM_ART에 붙여 넣기(4방향이 다 있으면 ITEM_DIRECTION_IMAGES에도 ALL_SIDES):");
  console.log(lines.join("\n"));
}

// ---- 고해상도 그림 들여오기(디자인 보존) ----
// 받은 그림의 디테일을 살려, 색 수를 줄이지 않고 반투명 가장자리도 남긴 채 방 원본의 density배 밀도(타일 1칸 = 64×density px)로 맞춤.
// - 크기: 차지 칸 마름모 너비와 예상 높이(CORE_ART.height, 방 원본 px) 중 작은 쪽에 맞춤(칸을 넘거나 비현실적으로 크지 않게)
// - 배경: 테두리와 이어진 배경, 그리고 가구에 둘러싸인 배경 덩어리(200px 이상)를 지움
// - 기준점(anchor): 그림에서 가장 아래 줄들의 가운데(바닥에 닿는 앞쪽 다리·밑동). 러그는 그림 가운데
// - 그림 방향: 기준점이 그림 가로의 어디쯤인지(a칸 ÷ 전체 칸)로 정면(0)·앞 측면(1) 중 가까운 쪽
// - fill: 그림 가로가 마름모 너비의 몇 배인지(1이면 앞 꼭짓점, 작을수록 칸 가운데 쪽에 기준점을 둠)
// 돌려줌: { img, entry }(entry는 ITEM_ART 항목)
export function importArt(source, itemId, { density = 4, tolerance = 40, holes = 200 } = {}) {
  const spec = CORE_ART[itemId];
  if (!spec) throw new Error(`규격 없는 아이템: ${itemId}`);
  let img = removeBackground(source, { tolerance, holes });
  img = cleanEdges(img);
  const b = contentBounds(img, 16);
  if (!b) throw new Error(`${itemId}: 보이는 그림이 없음`);
  const cropped = crop(img, b);
  const cw = cropped.width;
  const ch = cropped.height;
  const flat = spec.fit === "center";
  // 접지점(가장 아래 2% 줄의 가운데)
  const ax = flat ? cw / 2 : baseCenter(cropped, Math.max(2, Math.round(ch * 0.02)));
  const ratio = ax / cw;
  const direction = flat ? 0 : [0, 1].reduce((best, d) => {
    const { na, nb } = itemFootprint(itemId, d);
    const fb = itemFootprint(itemId, best);
    return Math.abs(na / (na + nb) - ratio) < Math.abs(fb.na / (fb.na + fb.nb) - ratio) ? d : best;
  }, 0);
  const { na, nb } = itemFootprint(itemId, direction);
  const diamondW = (na + nb) * (ART_TILE_PX / 2);
  const native = flat ? (diamondW * spec.widthRatio) / cw : Math.min(diamondW / cw, spec.height / ch);
  const scale = Math.min(1, native * density);
  const w = Math.max(1, Math.round(cw * scale));
  const h = Math.max(1, Math.round(ch * scale));
  const resized = resize(cropped, w, h, { soft: true });
  const margin = 2;
  const W = w + margin * 2;
  const H = h + margin * 2;
  const canvas = new Uint8Array(W * H * 4);
  for (let y = 0; y < h; y += 1) canvas.set(resized.rgba.subarray(y * w * 4, (y + 1) * w * 4), ((y + margin) * W + margin) * 4);
  const tile = (ART_TILE_PX * scale) / native;
  const round1 = (v) => Math.round(v * 10) / 10;
  const entry = {
    canvas: [W, H],
    anchor: flat ? [round1(margin + w / 2), round1(margin + h / 2)] : [round1(margin + ax * scale), margin + h],
    tile: round1(tile),
    direction,
    fill: flat ? 0 : round1(Math.min(1, (cw * native) / diamondW) * 100) / 100,
  };
  return { img: { width: W, height: H, rgba: canvas }, entry, native: [round1(cw * native), round1(ch * native)] };
}

// 배경을 지운 뒤 가장자리에 남은 어두운 배경 찌꺼기(외곽선보다 어두운 무채색)와 본체에서 떨어진 작은 점을 지움
function cleanEdges(img) {
  const { width: w, height: h } = img;
  const rgba = new Uint8Array(img.rgba);
  const clear = (p) => rgba[p * 4 + 3] < 128;
  for (let pass = 0; pass < 2; pass += 1) {
    const drop = [];
    for (let p = 0; p < w * h; p += 1) {
      if (clear(p)) continue;
      const x = p % w;
      const near = (x > 0 && clear(p - 1)) || (x < w - 1 && clear(p + 1)) || (p >= w && clear(p - w)) || (p < w * (h - 1) && clear(p + w));
      if (near && Math.max(rgba[p * 4], rgba[p * 4 + 1], rgba[p * 4 + 2]) < 48) drop.push(p);
    }
    for (const p of drop) rgba[p * 4 + 3] = 0;
  }
  // 이어진 덩어리 중 아주 작은 것(전체의 0.05% 미만) 지우기
  const label = new Int32Array(w * h).fill(-1);
  const sizes = [];
  for (let p = 0; p < w * h; p += 1) {
    if (clear(p) || label[p] >= 0) continue;
    const id = sizes.length;
    const stack = [p];
    const members = [];
    label[p] = id;
    while (stack.length) {
      const q = stack.pop();
      members.push(q);
      const x = q % w;
      for (const n of [x > 0 ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w]) {
        if (n < 0 || n >= w * h || label[n] >= 0 || clear(n)) continue;
        label[n] = id;
        stack.push(n);
      }
    }
    sizes.push(members);
  }
  const total = sizes.reduce((sum, m) => sum + m.length, 0);
  for (const members of sizes) if (members.length < total * 0.0005) for (const q of members) rgba[q * 4 + 3] = 0;
  return { ...img, rgba };
}

function importCommand(opts) {
  // 사용: import --out <폴더> bed=<파일> sofa=<파일> ... [--density 4]
  if (!opts.out) throw new Error("--out <내보낼 폴더>가 필요해요");
  const out = resolve(opts.out);
  if (out === ITEMS_DIR) throw new Error("기존 그림 폴더에는 쓰지 않아요(시험용 폴더에 내보냄)");
  mkdirSync(out, { recursive: true });
  const entries = {};
  for (const pair of opts._.slice(1)) {
    const [itemId, file] = pair.split("=");
    const { img, entry, native } = importArt(decodePng(readFileSync(file)), itemId, { density: Number(opts.density ?? 4) });
    writeFileSync(join(out, `${itemId}.png`), encodePng(img.width, img.height, img.rgba));
    entries[itemId] = entry;
    console.log(`${itemId}: 그림 ${img.width}×${img.height}, 방 원본 크기 ${native.join("×")}px, 방향 ${entry.direction}, 기준점 ${entry.anchor.join(", ")}, fill ${entry.fill}`);
  }
  writeFileSync(join(out, "item-art.json"), `${JSON.stringify(entries, null, 2)}
`);
}

function check(opts) {
  const dir = resolve(opts.dir ?? ITEMS_DIR);
  const only = opts.only ? new Set(String(opts.only).split(",")) : null;
  let problems = 0;
  for (const [itemId, spec] of Object.entries(CORE_ART)) {
    if (only && !only.has(itemId)) continue;
    const files = readdirSync(dir).filter((file) => parseName(file)?.itemId === itemId);
    const art = ITEM_ART[itemId];
    const [W, specH] = art?.canvas ?? artCanvas(itemId, spec);
    const report = [];
    const sizes = new Set();
    for (const file of files) {
      const info = parseName(file);
      const img = decodePng(readFileSync(join(dir, file)));
      sizes.add(`${img.width}×${img.height}`);
      const issues = [];
      if (img.colorType !== 6) issues.push("RGBA가 아님");
      if (img.width !== W || (art && img.height !== specH)) issues.push(`캔버스 ${img.width}×${img.height}(규격 ${W}×${art ? specH : "?"})`);
      let semi = 0;
      const colors = new Set();
      for (let i = 0; i < img.rgba.length; i += 4) {
        if (img.rgba[i + 3] > 0 && img.rgba[i + 3] < 255) semi += 1;
        if (img.rgba[i + 3]) colors.add((img.rgba[i] << 16) | (img.rgba[i + 1] << 8) | img.rgba[i + 2]);
      }
      if (semi) issues.push(`반투명 픽셀 ${semi}개`);
      if (colors.size > Number(opts.colors ?? 48)) issues.push(`${colors.size}색`);
      const b = contentBounds(img);
      if (!b) issues.push("빈 그림");
      else {
        const { na, nb } = itemFootprint(itemId, info.direction);
        if (spec.fit === "center") {
          const center = [PAD[0] + (na + nb) * (ART_TILE_PX / 4), img.height - PAD[1] - (na + nb) * (ART_TILE_PX / 8)];
          const mid = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
          if (Math.hypot(mid[0] - center[0], mid[1] - center[1]) > 2) issues.push(`가운데 (${mid.join(", ")})(규격 ${center.join(", ")})`);
        } else if (b[3] !== img.height - PAD[1]) issues.push(`아래 끝 y=${b[3]}(규격 ${img.height - PAD[1]})`);
        if (b[1] < 2) issues.push("위쪽이 캔버스에 닿음");
        if (spec.fit === "width") {
          const right = PAD[0] + (na + nb) * (ART_TILE_PX / 2);
          if (Math.abs(b[0] - PAD[0]) > 2 || Math.abs(b[2] - right) > 2) issues.push(`가로 ${b[0]}~${b[2]}(규격 ${PAD[0]}~${right})`);
        } else if (spec.fit === "height") {
          const base = baseCenter(crop(img, b)) + b[0];
          if (Math.abs(base - anchorX(itemId, info.direction)) > 2) issues.push(`밑동 가운데 x=${base.toFixed(1)}(규격 ${anchorX(itemId, info.direction)})`);
        }
      }
      if (issues.length) { problems += 1; report.push(`  ✖ ${file}: ${issues.join(", ")}`); }
    }
    const expected = SEASONS.length * DIRECTIONS.length;
    const head = `${itemId}: 파일 ${files.length}/${expected}${art ? "" : " (ITEM_ART 미등록)"}${sizes.size > 1 ? ` ⚠ 캔버스가 섞임 ${[...sizes].join(", ")}` : ""}`;
    console.log(head);
    report.forEach((line) => console.log(line));
  }
  if (problems) {
    console.log(`\n문제 있는 파일 ${problems}개`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const opts = args(process.argv.slice(2));
  if (opts._[0] === "prepare") prepare(opts);
  else if (opts._[0] === "check") check(opts);
  else if (opts._[0] === "import") importCommand(opts);
  else console.log("사용: node scripts/minihome-art.mjs prepare <받은 그림 폴더> --out <폴더> | check [--dir <폴더>]");
}
