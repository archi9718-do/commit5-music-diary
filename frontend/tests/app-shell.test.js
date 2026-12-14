import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {after, before, test} from "node:test";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {createServer} from "vite";

let server, ui;
before(async () => {
  server = await createServer({appType: "custom", optimizeDeps: {noDiscovery: true, include: []},
    server: {middlewareMode: true, watch: null, ws: false}});
  ui = await server.ssrLoadModule("/src/App.jsx");
});
after(async () => { await server?.close(); });
const header = props => renderToStaticMarkup(React.createElement(ui.AppHeader, {onBack() {}, onHome() {}, onMe() {}, ...props}));

test("로그인하면 홈으로 가고, 가입 직후에만 취향 조사 안내로 간다", () => {
  assert.equal(ui.pageAfterSignIn("login"), "start");
  assert.equal(ui.pageAfterSignIn("signup"), "taste-welcome");
});

test("감상 후 기록 이어서 하기는 로그인 직후 도착하는 홈에서도 보인다", () => {
  for (const page of ["record", "history", "today"]) assert.ok(ui.showsPendingLP(page, true), page);
  assert.ok(ui.showsPendingLP("start", true));
  assert.ok(!ui.showsPendingLP("start", false), "로그인 전 첫 화면에는 없음");
  for (const page of ["me", "minihome", "recommend"]) assert.ok(!ui.showsPendingLP(page, true), page);
});

test("하단바 아이콘은 칸마다 17×17칸 픽셀 그림(tab-<칸 id>.webp)을 2배 34px로", () => {
  for (const id of ["record", "my-lp", "history", "minihome"]) {
    const html = renderToStaticMarkup(React.createElement(ui.TabIcon, {id, name: "disc"}));
    assert.ok(html.includes(`tab-${id}.webp`) && html.includes('class="tab-icon"') && html.includes('width="34"'), id);
  }
  const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
  assert.match(css, /\.tab-icon\{[^}]*width:calc\(34\*var\(--pu\)\)[^}]*image-rendering:pixelated/);
});

test("헤더: 홈은 로고 판 그림과 마이페이지 버튼, 다른 화면은 뒤로 버튼도, 마이페이지와 로그인 전에는 마이 버튼 없음", () => {
  const home = header({page: "start", loggedIn: true});
  assert.ok(home.includes("home-logo.webp") && home.includes('aria-label="마이페이지"') && !home.includes("이전 화면"));
  const record = header({page: "record", loggedIn: true});
  assert.ok(record.includes("이전 화면") && record.includes('aria-label="마이페이지"') && !record.includes("home-logo.webp"));
  assert.ok(record.includes("nav-back.webp") && record.includes("icon-mypage.webp"), "뒤로 가기·마이 버튼은 픽셀 격자 그림");
  assert.ok(!header({page: "me", loggedIn: true}).includes('aria-label="마이페이지"'));
  const guest = header({page: "start", loggedIn: false});
  assert.ok(!guest.includes('aria-label="마이페이지"') && !guest.includes("home-logo.webp"));
  assert.ok(!header({page: "login", loggedIn: false}).includes('aria-label="마이페이지"'));
});

test("하단바는 메인(홈)과 로그인 전 화면에는 없고, 기능 화면에만 보인다", () => {
  assert.ok(!ui.showsTabs("start", true), "메인(홈)에는 하단바 없음");
  for (const page of ["login", "signup", "risk", "audio-library"]) assert.ok(!ui.showsTabs(page, true), page);
  for (const page of ["record", "history", "my-lp", "minihome", "me", "today", "recommend", "player", "emotion-lp"]) {
    assert.ok(ui.showsTabs(page, true), page);
    assert.ok(!ui.showsTabs(page, false), `${page} 로그인 전`);
  }
});

test("하단바는 지금 보는 화면의 칸을 강조한다", () => {
  assert.equal(ui.activeTab("record"), "record");
  assert.equal(ui.activeTab("recommend"), "record");
  assert.equal(ui.activeTab("history"), "history");
  assert.equal(ui.activeTab("my-lp"), "my-lp");
  assert.equal(ui.activeTab("emotion-lp"), "my-lp");
  assert.equal(ui.activeTab("replay", "my-lp"), "my-lp");
  assert.equal(ui.activeTab("replay", "history"), "history");
  assert.equal(ui.activeTab("replay", "record"), "record");
  assert.equal(ui.activeTab("minihome"), "minihome");
  assert.equal(ui.activeTab("me"), null);
});

test("첫 화면 설정은 다시 생기지 않는다", () => {
  const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  assert.ok(!app.includes("기록 시작 버튼을 누르면"));
});
