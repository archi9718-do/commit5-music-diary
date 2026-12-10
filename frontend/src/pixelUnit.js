// 픽셀 그림 한 칸이 화면에서 항상 "모니터 점 정수 개"가 되도록 하는 CSS 길이 단위(--pu).
// 화면 배율이 1.25배·1.5배이거나 브라우저를 확대·축소하면 1px이 점 1.25개처럼 되어
// 테두리가 굵었다 얇았다 합니다. 배율에 가장 가까운 정수(최소 1)로 맞춘 길이를 씁니다.
//   배율 1 → 1px(점 1개), 1.25 → 0.8px(점 1개), 1.5 → 1.333px(점 2개), 2 → 1px(점 2개), 3 → 1px(점 3개)
export function pixelUnit(dpr) {
  const ratio = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  const dots = Math.max(1, Math.round(ratio));
  return dots / ratio;
}

// 글자용 단위(--fu). 픽셀 글꼴(Galmuri11 기반)은 12px 격자라, 글꼴 한 칸이 모니터 점 정수 개가 되게 맞춥니다.
// 화면 1px당 약 1.25칸(15px 글자 크기 근처)을 목표로 가장 가까운 정수를 고릅니다.
//   배율 1 → 12px, 2 → 18px, 3 → 16px (모두 글꼴 한 칸 = 점 1·3·4개)
export function fontUnit(dpr) {
  const ratio = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  return Math.max(1, Math.round(ratio * 1.25)) / ratio;
}

// 바로가기 이름표 글자용 단위(--lu). --fu보다 한 단계 이상 크게(약 1.3~1.5배), 화면 1px당 2칸(24px)을 기준으로
// 글꼴 한 칸 = 모니터 점 정수 개를 지킵니다.  배율 1·1.5·2·3 → 24px, 1.25 → 28.8px, 2.625 → 22.9px
export function labelFontUnit(dpr) {
  const ratio = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  return Math.max(Math.round(ratio * 1.25) + 1, Math.floor(ratio * 2)) / ratio;
}

// 홈 이름표(나의 LP·내역·미니홈피)와 이번 주의 기록 글자용 단위(--su). 16px에 가장 가까우면서
// 글꼴 한 칸 = 모니터 점 정수 개인 크기를 고르되, 14px보다 작아지지는 않게 합니다
// (배율 100%는 12px·24px만 선명한데 12px은 너무 작아 24px 유지).
//   배율 1 → 24px, 1.25 → 19.2px, 1.5 → 16px, 1.75 → 20.6px, 2 → 18px, 2.625 → 18.3px, 3 → 16px
export function shortcutFontUnit(dpr) {
  const ratio = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  const atLeast14 = Math.ceil(14 * ratio / 12 - 1e-9);
  return Math.max(1, atLeast14, Math.round(16 * ratio / 12)) / ratio;
}

// <html>에 --pu·--fu·--lu·--su를 넣고, 창을 다른 모니터로 옮기거나 확대·축소하면 다시 계산합니다.
// 배율 변화는 matchMedia로 받고, 그 알림이 없는 브라우저를 위해 창 크기 변화(확대·축소 때 함께 일어남)도 봅니다.
export function startPixelUnit(win = window) {
  let query, last;
  const update = () => {
    const dpr = win.devicePixelRatio || 1;
    if (dpr === last) return;
    last = dpr;
    const style = win.document.documentElement.style;
    style.setProperty("--pu", `${pixelUnit(dpr)}px`);
    style.setProperty("--fu", `${fontUnit(dpr)}px`);
    style.setProperty("--lu", `${labelFontUnit(dpr)}px`);
    style.setProperty("--su", `${shortcutFontUnit(dpr)}px`);
    query?.removeEventListener("change", update);
    query = win.matchMedia?.(`(resolution: ${dpr}dppx)`);
    query?.addEventListener("change", update);
  };
  update();
  win.addEventListener?.("resize", update);
  return () => { query?.removeEventListener("change", update); win.removeEventListener?.("resize", update); };
}
