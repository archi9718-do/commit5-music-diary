import assert from "node:assert/strict";
import {after, before, test} from "node:test";
import React from "react";
import {readFileSync} from "node:fs";
import {renderToStaticMarkup} from "react-dom/server";
import {createServer} from "vite";
import {weekDays} from "../src/domain.js";
import {imageSize} from "./image-size.js";

let server, home;
before(async () => {
  server = await createServer({appType: "custom", optimizeDeps: {noDiscovery: true, include: []},
    server: {middlewareMode: true, watch: null, ws: false}});
  home = await server.ssrLoadModule("/src/Home.jsx");
});
after(async () => { await server?.close(); });
const html = (component, props) => renderToStaticMarkup(React.createElement(component, props));

test("홈 반응형 배너의 후보 파일은 선언한 너비와 원본 비율을 유지한다", () => {
  const markup=html(home.default,{records:[],today:"2026-12-09"});
  const source=imageSize(readFileSync(new URL("../public/images/home-hero.webp",import.meta.url)));
  const candidates=[...markup.matchAll(/images\/(home-hero(?:-\d+)?\.webp) (\d+)w/g)];
  assert.equal(candidates.length,4);
  for(const [,name,width] of candidates){
    const [w,h]=imageSize(readFileSync(new URL(`../public/images/${name}`,import.meta.url)));
    assert.equal(w,Number(width),name);
    assert.ok(Math.abs(h-w*source[1]/source[0])<=.5,`${name} 비율`);
  }
});

test("이번 주는 월요일부터 일요일까지이고 달·해가 바뀌어도 이어진다", () => {
  assert.deepEqual(weekDays("2026-12-09"), ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"]);
  assert.equal(weekDays("2026-12-13")[0], "2026-12-07"); // 일요일은 그 주의 마지막 날
  assert.equal(weekDays("2026-12-14")[0], "2026-12-14");
  assert.deepEqual(weekDays("2027-01-01").slice(0, 5), ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01"]);
  assert.equal(weekDays("2028-03-01")[1], "2028-02-29"); // 윤년
});

test("이번 주의 기록은 기록한 날의 감정, 지난 빈 날, 아직 오지 않은 날을 구분한다", () => {
  const records = [
    {day: "2026-12-07", mood: "good"}, {day: "2026-12-09", mood: "low"},
    {day: "2026-11-30", mood: "tender"}, // 지난주 기록은 넣지 않음
  ];
  const markup = html(home.WeekRecords, {records, today: "2026-12-09"});
  assert.equal((markup.match(/<li /g) ?? []).length, 7);
  assert.ok(markup.includes("월요일 12월 7일 좋음 기록"));
  assert.ok(markup.includes("화요일 12월 8일 기록 없음"));
  assert.ok(markup.includes("수요일 12월 9일 오늘 가라앉음 기록"));
  assert.ok(markup.includes('<span class="sr-only">목요일 12월 10일</span>'));
  assert.ok(!markup.includes("<li aria-label"), "칸 설명은 aria-label이 아니라 화면 읽기용 숨김 글자로");
  assert.ok(!markup.includes("예민함"));
  assert.ok(markup.includes("pet-dog-px-good.webp") && markup.includes("pet-dog-px-low.webp"), "기록한 날은 내 캐릭터(기본 강아지)의 감정 얼굴");
  const cat = html(home.WeekRecords, {records, today: "2026-12-09", pet: "cat"});
  assert.ok(cat.includes("pet-cat-px-good.webp") && cat.includes("pet-cat-px-low.webp") && !cat.includes("pet-dog-"), "고른 캐릭터로 바뀜");
  const hamster = html(home.WeekRecords, {records: [{day: "2026-12-08", mood: "tender"}], today: "2026-12-09", pet: "hamster"});
  assert.ok(hamster.includes("pet-hamster-px-tender.webp"));
  assert.equal((markup.match(/home-day-blank/g) ?? []).length, 5, "기록 없는 날은 빈 동그라미");
  assert.equal((markup.match(/week-blank\.webp/g) ?? []).length, 5, "빈 동그라미는 얼굴 높이(24칸)에 맞춘 12×12칸 그림");
  assert.ok(markup.includes('class="home-day-mood" aria-hidden="true">좋음<') && markup.includes(">가라<wbr/>앉음<"), "기록한 날은 감정 이름도 보임");
  assert.equal((markup.match(/class="home-day-dow"/g) ?? []).length, 7, "칸마다 요일 글자");
  for (const gone of ["주차", "cal-ring", "cal-head", "home-day-date", '"sat"', '"sun"'])
    assert.ok(!markup.includes(gone), `달력 요소 없음: ${gone}`);
});

test("홈은 기록하기와 나의 LP·내역·미니홈피 바로가기를 연결한다", () => {
  const opened = [];
  let recorded = 0;
  const view = home.default({records: [], today: "2026-12-09", onRecord: () => recorded++, onOpen: to => opened.push(to)});
  const markup = renderToStaticMarkup(view);
  for (const label of ["기록하기", "나의 LP", "내역", "미니홈피", "이번 주의 기록"]) assert.ok(markup.includes(label), label);
  for (const art of ["home-hero", "home-icon-record", "home-icon-lp", "home-icon-history", "home-icon-minihome", "deco-note", "deco-cloud"])
    assert.ok(markup.includes(`${art}.webp`), art);
  const buttons = [];
  const walk = node => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(walk);
    if (node.type === "button") buttons.push(node);
    walk(node.props?.children);
  };
  walk(view);
  buttons.forEach(button => button.props.onClick());
  assert.equal(recorded, 1);
  assert.deepEqual(opened, ["lp", "history", "minihome"]);
});
