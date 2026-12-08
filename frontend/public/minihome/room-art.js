// 방 배경 그림. 최종 배경 PNG(ChatGPT 제작, docs/MINIHOME_ASSET_SPEC.md의 배경 규격)가 오면 ROOM_BACKGROUND_FILES에
// 경로를 적어 그 그림을 쓰고, 아직 없으면 방 구조 규격(room-surface.js의 ROOM_LAYOUT)으로 그린 임시 SVG 배경을 씀.
// 임시 배경은 칸·창문·문 자리를 확인하기 위한 것이며 최종 배경이 아님.
// room-surface.js 다음, app.js 앞에 불러야 함(전역 MoodRoomArt).
(() => {
  const { ROOM_LAYOUT } = globalThis.MoodRoomSurface;

  // 최종 배경 그림(방 틀과 같은 464×320 비율, 1392×960). ChatGPT 원본(docs/minihome/room-originals)을 바닥 타일 격자가
  // ROOM_LAYOUT과 겹치도록 맞춘 것(frontend/scripts/minihome-room-fit.py). 없는 계절은 null(임시 SVG 배경)
  const ROOM_BACKGROUND_FILES = {
    spring: "assets/rooms/room-spring.webp",
    summer: "assets/rooms/room-summer.webp",
    autumn: "assets/rooms/room-autumn.webp",
    winter: "assets/rooms/room-winter.webp",
  };

  // 계절 색(따뜻한 파스텔). 빛은 네 계절 모두 왼쪽 위에서: 왼쪽 벽이 조금 어둡고 오른쪽 벽이 밝음
  const PALETTES = {
    spring: {
      backdrop: "#fbf0ee", wallL: "#f3d9dc", wallR: "#f8e7e6", stripe: "#eccbd0", wainL: "#e9c4c4", wainR: "#f0d2cf",
      trim: "#c99aa1", rail: "#fff6f1", floorA: "#ecd5bb", floorB: "#e7ceb2", floorLine: "#d9bb9b",
      frame: "#fff8f0", frameShade: "#dcbfae", door: "#e7b8a8", doorPanel: "#f0c9b9", knob: "#c98f6b",
      sky: ["#fde6ee", "#cfe6fb"],
    },
    summer: {
      backdrop: "#eef7f2", wallL: "#d2ebe0", wallR: "#e2f3ea", stripe: "#c3e2d4", wainL: "#bfe0d2", wainR: "#cfe9dd",
      trim: "#79b3a1", rail: "#f7fffb", floorA: "#f0dcc1", floorB: "#ead4b6", floorLine: "#dcc09e",
      frame: "#fffdf6", frameShade: "#c7d8cc", door: "#9ccdbd", doorPanel: "#b5dccf", knob: "#e0b25c",
      sky: ["#e2f6ff", "#8fd0f5"],
    },
    autumn: {
      backdrop: "#f9f0e2", wallL: "#efdcc0", wallR: "#f6e8d1", stripe: "#e6cfae", wainL: "#e0c29c", wainR: "#ead0ae",
      trim: "#c08a5d", rail: "#fff7ea", floorA: "#dfc3a2", floorB: "#d8ba98", floorLine: "#c9a581",
      frame: "#fff6e8", frameShade: "#d5b592", door: "#cf9a6c", doorPanel: "#dcad82", knob: "#8e5a36",
      sky: ["#ffeccc", "#ffc996"],
    },
    winter: {
      backdrop: "#eceaf5", wallL: "#dad6ec", wallR: "#e7e4f4", stripe: "#cdc8e3", wainL: "#c9c2e0", wainR: "#d6d0ea",
      trim: "#8f88ba", rail: "#f8f6ff", floorA: "#e2d5ca", floorB: "#dbcdc1", floorLine: "#cbb9ab",
      frame: "#fbf9ff", frameShade: "#bdb6d6", door: "#a79ccc", doorPanel: "#bab1da", knob: "#e8c46c",
      sky: ["#6a6fae", "#373f7a"],
    },
  };

  const [W, H] = ROOM_LAYOUT.canvas;
  const [TW, TH] = ROOM_LAYOUT.tile;
  const [CX, CY] = ROOM_LAYOUT.corner;
  const N = ROOM_LAYOUT.tiles;
  const WALL = ROOM_LAYOUT.wallHeight;
  const WALL_LEN = (N + 3) * (TW / 2); // 벽 가로 길이(px, 벽을 따라, 화면 틀 밖까지)
  const pt = (a, b) => [CX + ((a - b) * TW) / 2, CY + ((a + b) * TH) / 2];
  const poly = (points, attrs) => `<polygon points="${points.map((p) => p.join(",")).join(" ")}" ${attrs}/>`;
  // 벽 평면 좌표(u: 모서리에서 벽을 따라 px, v: 바닥 경계선에서 위로 px) -> 그림 px 변환
  const WALL_MATRIX = {
    "right-wall": `matrix(1 0.5 0 -1 ${CX} ${CY})`,
    "left-wall": `matrix(-1 0.5 0 -1 ${CX} ${CY})`,
  };

  // 창밖 풍경(벽 평면 좌표, v는 위로). x0~x1, y0~y1은 유리 안쪽
  function windowView(season, p, [x0, y0, x1, y1], id) {
    const w = x1 - x0;
    const h = y1 - y0;
    const parts = [
      `<defs><linearGradient id="sky-${id}" x1="0" y1="0" x2="0" y2="1">`
      + `<stop offset="0" stop-color="${p.sky[1]}"/><stop offset="1" stop-color="${p.sky[0]}"/></linearGradient></defs>`,
      // v가 위로 커지므로 하늘 그라데이션은 뒤집어 그림(위가 sky[1])
      `<rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="url(#sky-${id})" transform="matrix(1 0 0 -1 0 ${y0 + y1})"/>`,
    ];
    if (season === "spring") {
      parts.push(`<rect x="${x0}" y="${y0}" width="${w}" height="${h * 0.22}" fill="#bfe0a8"/>`);
      for (const [fx, fy, r] of [[0.15, 0.78, 9], [0.32, 0.9, 8], [0.75, 0.82, 10], [0.9, 0.62, 7], [0.55, 0.95, 6]]) {
        parts.push(`<circle cx="${x0 + w * fx}" cy="${y0 + h * fy}" r="${r}" fill="#f7b9c9"/>`);
        parts.push(`<circle cx="${x0 + w * fx + 3}" cy="${y0 + h * fy + 2}" r="${r * 0.45}" fill="#fbd3df"/>`);
      }
    } else if (season === "summer") {
      parts.push(`<rect x="${x0}" y="${y0}" width="${w}" height="${h * 0.3}" fill="#5fb7d9"/>`);
      parts.push(`<rect x="${x0}" y="${y0 + h * 0.27}" width="${w}" height="2" fill="#bfe9f5"/>`);
      parts.push(`<rect x="${x0}" y="${y0}" width="${w}" height="${h * 0.1}" fill="#f6e2b5"/>`);
      parts.push(`<circle cx="${x0 + w * 0.72}" cy="${y0 + h * 0.74}" r="7" fill="#fff2b8"/>`);
      parts.push(`<rect x="${x0 + w * 0.2}" y="${y0 + h * 0.62}" width="14" height="4" fill="#ffffff" opacity="0.85"/>`);
    } else if (season === "autumn") {
      parts.push(`<rect x="${x0}" y="${y0}" width="${w}" height="${h * 0.2}" fill="#d9b27a"/>`);
      for (const [fx, fy, r, c] of [[0.18, 0.4, 13, "#e88a4a"], [0.48, 0.32, 11, "#d9663f"], [0.82, 0.42, 14, "#f0a24f"]]) {
        parts.push(`<rect x="${x0 + w * fx - 1.5}" y="${y0 + h * 0.15}" width="3" height="${h * (fy - 0.15)}" fill="#8b5a3c"/>`);
        parts.push(`<circle cx="${x0 + w * fx}" cy="${y0 + h * fy + r * 0.6}" r="${r}" fill="${c}"/>`);
      }
    } else {
      parts.push(`<rect x="${x0}" y="${y0}" width="${w}" height="${h * 0.24}" fill="#eef1ff"/>`);
      parts.push(`<circle cx="${x0 + w * 0.74}" cy="${y0 + h * 0.76}" r="7" fill="#fff6cf"/>`);
      parts.push(`<circle cx="${x0 + w * 0.74 + 3}" cy="${y0 + h * 0.76 + 2}" r="6" fill="${p.sky[0]}"/>`);
      for (const [fx, fy] of [[0.15, 0.5], [0.3, 0.8], [0.45, 0.42], [0.58, 0.66], [0.85, 0.35], [0.22, 0.32], [0.9, 0.58]]) {
        parts.push(`<rect x="${x0 + w * fx}" y="${y0 + h * fy}" width="2" height="2" fill="#ffffff"/>`);
      }
    }
    return parts.join("");
  }

  // 창문 1개(벽 평면 좌표)
  function windowShape(season, p, win, id) {
    const u0 = (win.from * TW) / 2;
    const u1 = (win.to * TW) / 2;
    const v0 = win.bottom;
    const v1 = win.top;
    const inset = 6;
    const glass = [u0 + inset, v0 + inset, u1 - inset, v1 - inset];
    const um = (u0 + u1) / 2;
    const vm = (v0 + v1) / 2 + 6;
    return [
      `<rect x="${u0 + 2}" y="${v0 - 3}" width="${u1 - u0}" height="${v1 - v0 + 3}" fill="${p.frameShade}" opacity="0.55"/>`,
      `<rect x="${u0}" y="${v0}" width="${u1 - u0}" height="${v1 - v0}" fill="${p.frame}"/>`,
      `<clipPath id="glass-${id}"><rect x="${glass[0]}" y="${glass[1]}" width="${glass[2] - glass[0]}" height="${glass[3] - glass[1]}"/></clipPath>`,
      `<g clip-path="url(#glass-${id})">${windowView(season, p, glass, id)}</g>`,
      `<rect x="${um - 2}" y="${glass[1]}" width="4" height="${glass[3] - glass[1]}" fill="${p.frame}"/>`,
      `<rect x="${glass[0]}" y="${vm - 2}" width="${glass[2] - glass[0]}" height="4" fill="${p.frame}"/>`,
      `<rect x="${glass[0]}" y="${glass[1]}" width="${glass[2] - glass[0]}" height="${glass[3] - glass[1]}" fill="none" stroke="${p.frameShade}" stroke-width="1.5"/>`,
      // 창턱
      `<rect x="${u0 - 5}" y="${v0 - 5}" width="${u1 - u0 + 10}" height="6" fill="${p.rail}"/>`,
      `<rect x="${u0 - 5}" y="${v0 - 5}" width="${u1 - u0 + 10}" height="2" fill="${p.frameShade}"/>`,
    ].join("");
  }

  // 문 1개(벽 평면 좌표, 위가 둥근 아치 문)
  function doorShape(p, door) {
    const u0 = (door.from * TW) / 2;
    const u1 = (door.to * TW) / 2;
    const top = door.top;
    const r = (u1 - u0) / 2;
    const arch = (x0, x1, y0, yTop) => {
      const rr = (x1 - x0) / 2;
      return `M${x0} ${y0} L${x0} ${yTop - rr} A${rr} ${rr} 0 0 0 ${x1} ${yTop - rr} L${x1} ${y0} Z`;
    };
    return [
      `<path d="${arch(u0, u1, 0, top)}" fill="${p.frame}"/>`,
      `<path d="${arch(u0 + 5, u1 - 5, 0, top - 5)}" fill="${p.door}"/>`,
      `<path d="${arch(u0 + 10, u1 - 10, 14, top - 12)}" fill="${p.doorPanel}"/>`,
      `<rect x="${u0 + 5}" y="${(top - r) * 0.45}" width="${u1 - u0 - 10}" height="3" fill="${p.door}"/>`,
      `<circle cx="${u0 + 13}" cy="${(top - r) * 0.5 + 8}" r="2.5" fill="${p.knob}"/>`,
    ].join("");
  }

  // 벽 한 면(벽 평면 좌표): 바탕, 세로 줄무늬, 아래 판벽, 몰딩, 걸레받이, 윗선
  function wallShape(season, p, side) {
    const fill = side === "left-wall" ? p.wallL : p.wallR;
    const wain = side === "left-wall" ? p.wainL : p.wainR;
    const parts = [`<rect x="0" y="0" width="${WALL_LEN}" height="${WALL}" fill="${fill}"/>`];
    for (let u = TW / 4; u < WALL_LEN; u += TW / 2) {
      parts.push(`<rect x="${u - 1}" y="38" width="2" height="${WALL - 42}" fill="${p.stripe}"/>`);
    }
    parts.push(`<rect x="0" y="0" width="${WALL_LEN}" height="34" fill="${wain}"/>`);
    for (let u = TW / 2; u < WALL_LEN; u += TW / 2) {
      parts.push(`<rect x="${u - 0.75}" y="6" width="1.5" height="28" fill="${p.trim}" opacity="0.35"/>`);
    }
    parts.push(`<rect x="0" y="33" width="${WALL_LEN}" height="4" fill="${p.rail}"/>`);
    parts.push(`<rect x="0" y="32" width="${WALL_LEN}" height="1.5" fill="${p.trim}" opacity="0.6"/>`);
    parts.push(`<rect x="0" y="0" width="${WALL_LEN}" height="6" fill="${p.trim}"/>`);
    parts.push(`<rect x="0" y="${WALL - 5}" width="${WALL_LEN}" height="5" fill="${p.trim}"/>`);
    parts.push(`<rect x="0" y="${WALL - 7}" width="${WALL_LEN}" height="2" fill="${p.rail}"/>`);
    ROOM_LAYOUT.windows.filter((win) => win.side === side)
      .forEach((win, index) => parts.push(windowShape(season, p, win, `${side}-${index}`)));
    ROOM_LAYOUT.doors.filter((door) => door.side === side).forEach((door) => parts.push(doorShape(p, door)));
    return `<g transform="${WALL_MATRIX[side]}">${parts.join("")}</g>`;
  }

  // 바닥: 대비가 약한 체크무늬 타일(줄눈은 옅게). 화면 틀 밖(앞쪽)까지 이어 그려 바닥이 틀 아래를 채우게 함
  const FLOOR_DRAW = N + 3;
  function floorShape(p) {
    const parts = [];
    for (let a = 0; a < FLOOR_DRAW; a += 1) {
      for (let b = 0; b < FLOOR_DRAW; b += 1) {
        const color = (a + b) % 2 ? p.floorB : p.floorA;
        parts.push(poly([pt(a, b), pt(a + 1, b), pt(a + 1, b + 1), pt(a, b + 1)], `fill="${color}"`));
      }
    }
    const lines = [];
    for (let k = 0; k <= FLOOR_DRAW; k += 1) {
      lines.push(`M${pt(k, 0).join(" ")}L${pt(k, FLOOR_DRAW).join(" ")}`, `M${pt(0, k).join(" ")}L${pt(FLOOR_DRAW, k).join(" ")}`);
    }
    parts.push(`<path d="${lines.join("")}" stroke="${p.floorLine}" stroke-width="1" opacity="0.45" fill="none"/>`);
    // 벽 아래 바닥에 진 옅은 그늘
    parts.push(poly([pt(0, FLOOR_DRAW), pt(0, 0), pt(FLOOR_DRAW, 0), pt(FLOOR_DRAW, 0.35), pt(0.35, 0.35), pt(0.35, FLOOR_DRAW)], `fill="#5a3f3a" opacity="0.07"`));
    return parts.join("");
  }

  function roomArtSvg(season) {
    const p = PALETTES[season] ?? PALETTES.spring;
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" shape-rendering="crispEdges">`,
      `<rect width="${W}" height="${H}" fill="${p.backdrop}"/>`,
      wallShape(season, p, "left-wall"),
      wallShape(season, p, "right-wall"),
      `<rect x="${CX - 1}" y="${CY - WALL}" width="2" height="${WALL}" fill="${p.trim}" opacity="0.45"/>`,
      floorShape(p),
      "</svg>",
    ].join("");
  }

  const cache = {};
  // 방 배경 그림 주소: 최종 PNG가 있으면 그 경로, 없으면 임시 SVG(data URL)
  function roomArtUrl(season) {
    const key = PALETTES[season] ? season : "spring";
    if (ROOM_BACKGROUND_FILES[key]) return ROOM_BACKGROUND_FILES[key];
    cache[key] ??= `data:image/svg+xml;charset=utf-8,${encodeURIComponent(roomArtSvg(key))}`;
    return cache[key];
  }

  // 이 계절 배경이 아직 임시(코드로 그린 것)인지
  const isPlaceholder = (season) => !ROOM_BACKGROUND_FILES[season];

  globalThis.MoodRoomArt = { ROOM_BACKGROUND_FILES, PALETTES, roomArtSvg, roomArtUrl, isPlaceholder };
})();
