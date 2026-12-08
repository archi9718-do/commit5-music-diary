// 핵심 가구 10종 새 그림 시험 적용(2026-12-08, ChatGPT 제작 원본에서 배경만 지우고 디테일·색은 그대로).
// 2차(assets/items-v3): 최종 배경의 납작한 바닥(68×25)에 맞춰 다시 받은 9종. 원본은 docs/minihome/furniture-originals-v3.
// 티 테이블은 2차 그림을 받지 못해 1차(assets/items-v2, 2:1 바닥 기준) 그대로. 1차 등록 값은 backup/minihome-item-art-v2-2026-12-08
// room-surface.js 다음에 불러 ITEM_ART에 등록함. 이 파일(과 index.html의 script 줄)을 빼면 예전 48×48 그림으로 돌아감.
// 기존 그림 파일(assets/items)은 그대로 두었고, 백업은 저장소의 backup/minihome-items-2026-12-08에 있음.
//
// 그림 파일: assets/items-v3/{아이템}.webp(원본 PNG 옆, scripts/minihome-webp.py) — 계절 한 장(봄 색). 계절별 그림이 생기면 src를 "assets/items-v3/{아이템}-{season}.webp"로.
// 값은 frontend/scripts/minihome-art.mjs import가 그림에서 잰 것:
// - canvas: 그림 크기(px), tile: 그림에서 바닥 타일 한 칸 마름모 너비(px, 방 원본의 4배 밀도 = 256)
// - anchor: 바닥에 닿는 앞쪽 접지점(러그는 그림 가운데), direction: 그림이 그려진 방향(0 정면, 1 앞 측면).
//   놓인 방향과 정면↔옆이 엇갈리면 좌우 반전해서 보여 줌(뒤·뒤 측면 그림은 아직 없어 앞 그림을 씀)
// - fill: 그림 가로 ÷ 차지 칸 마름모 너비. 1이면 접지점이 칸 앞 꼭짓점에, 작을수록 칸 가운데 쪽에
// 그림 보고 잰 값:
// - top: 위에 소품을 올리는 가구의 윗면 높이(접지점에서 윗면까지 ÷ 그림 높이)
// - light: 빛나는 곳(그림 너비·높이 대비 비율)
(() => {
  const { ITEM_ART } = globalThis.MoodRoomSurface;
  const art = (itemId, entry, folder = "items-v3") => {
    ITEM_ART[itemId] = { src: `assets/${folder}/${itemId}.webp`, ...entry };
  };
  art("bed", { canvas: [644, 447], anchor: [231.2, 445], tile: 256, direction: 0, fill: 1, top: 0.42 });
  art("sofa", { canvas: [516, 330], anchor: [124.3, 328], tile: 256, direction: 0, fill: 1, top: 0.48 });
  art("bookshelf", { canvas: [338, 544], anchor: [77.1, 542], tile: 256, direction: 0, fill: 0.87 });
  art("writing-desk", { canvas: [375, 304], anchor: [88.3, 302], tile: 256, direction: 0, fill: 0.967, top: 0.71 });
  art("record-shelf", { canvas: [388, 331], anchor: [83.1, 329], tile: 256, direction: 0, fill: 1, top: 0.79 });
  art("desk", { canvas: [186, 288], anchor: [86.5, 286], tile: 256, direction: 0, fill: 0.712 });
  art("armchair", { canvas: [260, 288], anchor: [100.6, 286], tile: 256, direction: 0, fill: 1, top: 0.42 });
  art("floor-lamp", { canvas: [163, 436], anchor: [81.6, 434], tile: 256, direction: 0, fill: 0.619, light: { x: 0.5, y: 0.16 } });
  art("round-rug", { canvas: [465, 209], anchor: [232.5, 104.5], tile: 256, direction: 0, fill: 0 });
  // 2차 그림 없음: 1차 그림(2:1 바닥 기준)
  art("tea-table", { canvas: [260, 195], anchor: [130.5, 193], tile: 256, direction: 0, fill: 1, top: 0.6 }, "items-v2");
})();
