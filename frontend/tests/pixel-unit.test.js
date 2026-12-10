import assert from "node:assert/strict";
import {test} from "node:test";
import {fontUnit, labelFontUnit, pixelUnit, shortcutFontUnit, startPixelUnit} from "../src/pixelUnit.js";

test("pixelUnit: 그림 한 칸이 모니터 점 정수 개가 되는 길이", () => {
  for (const [dpr, dots] of [[1, 1], [1.25, 1], [1.5, 2], [1.75, 2], [2, 2], [2.625, 3], [3, 3], [0.9, 1], [0.5, 1]]) {
    const unit = pixelUnit(dpr);
    assert.equal(Math.round(unit * dpr * 1e9) / 1e9, dots, `배율 ${dpr}`);
  }
});

test("fontUnit: 12px 글꼴 한 칸이 모니터 점 정수 개", () => {
  for (const [dpr, px] of [[1, 12], [2, 18], [3, 16]]) assert.equal(Math.round(12 * fontUnit(dpr) * 1e9) / 1e9, px, `배율 ${dpr}`);
  for (const dpr of [1, 1.25, 1.5, 2, 2.625, 3]) {
    const dots = 12 * fontUnit(dpr) * dpr / 12;
    assert.equal(Math.abs(dots - Math.round(dots)) < 1e-9, true, `배율 ${dpr}`);
  }
});

test("labelFontUnit: 이름표 글자는 --fu보다 크고, 글꼴 한 칸이 모니터 점 정수 개", () => {
  for (const dpr of [1, 1.25, 1.5, 2, 2.625, 3]) {
    const px = 12 * labelFontUnit(dpr), dots = px * dpr / 12;
    assert.ok(px >= 12 * fontUnit(dpr) * 1.25 - 1e-9, `배율 ${dpr}: ${px}px`);
    assert.equal(Math.abs(dots - Math.round(dots)) < 1e-9, true, `배율 ${dpr}`);
  }
  assert.equal(Math.round(12 * labelFontUnit(2) * 1e9) / 1e9, 24);
});

test("shortcutFontUnit: 홈 이름표·이번 주의 기록 글자는 16px에 가까운 선명한 크기(14px 이상)", () => {
  for (const [dpr, px] of [[1, 24], [1.25, 19.2], [1.5, 16], [2, 18], [3, 16]]) assert.equal(Math.round(12 * shortcutFontUnit(dpr) * 1e9) / 1e9, px, `배율 ${dpr}`);
  for (const dpr of [1, 1.25, 1.5, 1.75, 2, 2.625, 3]) {
    const dots = 12 * shortcutFontUnit(dpr) * dpr / 12;
    assert.equal(Math.abs(dots - Math.round(dots)) < 1e-9, true, `배율 ${dpr}`);
    const px = 12 * shortcutFontUnit(dpr);
    assert.ok(px >= 14 - 1e-9 && px <= 24 + 1e-9, `배율 ${dpr}: 14~24px (${px})`);
  }
});

test("pixelUnit: 배율을 알 수 없으면 1px", () => {
  for (const bad of [undefined, 0, -1, NaN, Infinity]) assert.equal(pixelUnit(bad), 1);
});

test("startPixelUnit: --pu를 넣고 배율이 바뀌면 다시 계산", () => {
  const props = {}, listeners = [], resize = [];
  const win = {
    devicePixelRatio: 1.25,
    addEventListener: (_, fn) => resize.push(fn), removeEventListener: (_, fn) => resize.splice(resize.indexOf(fn), 1),
    document: {documentElement: {style: {setProperty: (k, v) => { props[k] = v; }}}},
    matchMedia: () => ({addEventListener: (_, fn) => listeners.push(fn), removeEventListener: (_, fn) => listeners.splice(listeners.indexOf(fn), 1)}),
  };
  const stop = startPixelUnit(win);
  assert.equal(props["--pu"], "0.8px");
  assert.equal(props["--fu"], `${2 / 1.25}px`);
  win.devicePixelRatio = 2;
  listeners[0]();
  assert.equal(props["--pu"], "1px");
  assert.equal(listeners.length, 1);
  win.devicePixelRatio = 1.5;   // matchMedia 알림이 없어도 창 크기 변화로 다시 계산
  resize[0]();
  assert.equal(props["--pu"], `${2 / 1.5}px`);
  stop();
  assert.equal(listeners.length, 0);
  assert.equal(resize.length, 0);
});
