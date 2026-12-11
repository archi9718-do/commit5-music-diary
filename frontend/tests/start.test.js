import assert from "node:assert/strict";
import {after, before, test} from "node:test";
import React from "react";
import {readFileSync} from "node:fs";
import {renderToStaticMarkup} from "react-dom/server";
import {createServer} from "vite";
import {imageSize} from "./image-size.js";

let server, start, app;
before(async () => {
  server = await createServer({appType: "custom", optimizeDeps: {noDiscovery: true, include: []},
    server: {middlewareMode: true, watch: null, ws: false}});
  start = await server.ssrLoadModule("/src/Start.jsx");
  app = await server.ssrLoadModule("/src/App.jsx");
});
after(async () => { await server?.close(); });
const html = (component, props, children) => renderToStaticMarkup(React.createElement(component, props, children));

test("로그인 전 첫 화면: 제목·로그인 버튼·회원가입 링크", () => {
  const markup = html(start.default, {onLogin() {}, onSignup() {}});
  assert.match(markup, /<h1[^>]*>.*MoodWave.*오늘의 마음을 음악으로.*<\/h1>/s);
  assert.match(markup, /<button[^>]*class="start-login"[^>]*>.*로그인/s);
  assert.match(markup, /<a[^>]*href="#\/signup"[^>]*>회원가입<\/a>/);
  // 화면 읽기 프로그램이 로고와 부제목을 붙여 읽지 않게 사이에 띄어쓰기
  assert.match(markup, /MoodWave<\/span> <span class="start-tagline">/);
});

test("하늘 배경(Sky)은 장식을 화면 읽기에서 숨기고 안의 내용은 그대로 그린다", () => {
  const markup = html(start.Sky, {className: "auth-sky"}, React.createElement("p", null, "안쪽"));
  assert.match(markup, /^<div class="sky auth-sky">/);
  assert.match(markup, /<span class="start-deco" aria-hidden="true">/);
  assert.ok(markup.includes("<p>안쪽</p>"));
});

test("로그인 화면에 비밀번호 저장·자동 로그아웃 안내 문구가 없다", () => {
  const previousLocation = globalThis.location;
  globalThis.location = {hash: "#/login"};
  try {
    for (const mode of ["login", "signup"]) {
      assert.ok(!html(app.Auth, {mode}).includes("원문으로 저장하지 않아요"), mode);
    }
  } finally { globalThis.location = previousLocation; }
});

// 픽셀 그림은 원래 칸 크기로 저장하고 CSS에서 정수배로 키움: 그림 크기와 CSS 칸 수가 같아야 함
test("로그인 화면 그림 크기와 CSS에 적은 칸 수가 같다", () => {
  const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
  const size = name => imageSize(readFileSync(new URL(`../public/images/${name}.webp`, import.meta.url)));
  const cases = [
    ["login-bg", /\.start-bg\{[^}]*width:calc\((\d+)\*var\(--k\)[^}]*height:calc\((\d+)\*var\(--k\)/],
    ["login-orb", /\.start-orb\{[^}]*width:calc\((\d+)\*var\(--orb\)[^}]*height:calc\((\d+)\*var\(--orb\)/],
    ["cloud-side", /\.start-cloud\.side\{[^}]*width:calc\((\d+)\*2\*var\(--pu\)\)[^}]*height:calc\((\d+)\*2\*var\(--pu\)\)/],
    ["cloud-bottom", /\.start-cloud\.bottom\{[^}]*width:calc\((\d+)\*var\(--kb\)[^}]*height:calc\((\d+)\*var\(--kb\)/],
  ];
  for (const [name, pattern] of cases) {
    const found = css.match(pattern);
    assert.ok(found, `${name} CSS 규칙`);
    assert.deepEqual(size(name), [Number(found[1]), Number(found[2])], name);
  }
});
