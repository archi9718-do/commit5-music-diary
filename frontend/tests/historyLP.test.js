import assert from "node:assert/strict";
import test from "node:test";
import {loadHistoryMonth, selectedHistoryDay, toggleHistoryDay, watchHistoryMonth} from "../src/historyLP.js";

const snapshot = (day, id) => ({record_id: id, record_date: day, record_text: `${day} 저장본`, emotion_final: "좋음",
  mood_after: null, songs: [1, 2, 3].map(order => ({song_id: `custom_${id}${order}`, recommend_order: order,
    title: `저장곡 ${order}`, artist: "저장 가수", audio_url: "/api/audio/custom_test", is_liked: order === 1,
    is_engraved: order === 1, is_completed: true, is_skipped: false}))});

test("월별 조회는 기존 계정 저장본 API만 읽고 날짜·좋아요·새김·음원을 유지한다", async () => {
  const calls = [], raw = {records: [snapshot("2026-12-07", 1)]}, before = JSON.stringify(raw);
  const records = await loadHistoryMonth(async (...args) => {calls.push(args); return raw;}, "2026-12");
  assert.deepEqual(calls, [["/me/records?month=2026-12"]]);
  assert.equal(records[0].day, "2026-12-07");
  assert.equal(records[0].input, "2026-12-07 저장본");
  assert.equal(records[0].queue[0].artist, "저장 가수");
  assert.equal(records[0].queue[0].audioUrl, "/api/audio/custom_test");
  assert.equal(records[0].tracks[records[0].trackIds[0]].liked, true);
  assert.equal(records[0].tracks[records[0].trackIds[0]].engraved, true);
  assert.equal(JSON.stringify(raw), before);
  assert.deepEqual(await loadHistoryMonth(async () => ({records: []}), "2026-11"), []);
});

test("처음에는 오늘도 자동 선택하지 않고 같은 달의 명시적 선택만 표시한다", () => {
  assert.equal(selectedHistoryDay("2026-12", ""), "");
  assert.equal(selectedHistoryDay("2026-12", "2026-12-07"), "2026-12-07");
  assert.equal(selectedHistoryDay("2026-12", "2026-11-07"), "");
  assert.equal(selectedHistoryDay("2026-11", "2026-12-07"), "");
  assert.equal(selectedHistoryDay("2026-11", "2026-11-20"), "2026-11-20");
});

test("날짜 클릭은 OFF·ON·OFF로 토글되고 다른 날짜는 한 개의 선택으로 교체된다", () => {
  let selected = "";
  selected = toggleHistoryDay(selected, "2026-12-08");
  assert.equal(selected, "2026-12-08");
  selected = toggleHistoryDay(selected, "2026-12-07");
  assert.equal(selected, "2026-12-07");
  selected = toggleHistoryDay(selected, "2026-12-07");
  assert.equal(selected, "");
  selected = toggleHistoryDay(selected, "2026-12-07");
  assert.equal(selected, "2026-12-07");
});

test("빠른 월 변경 뒤 이전 응답과 실패는 새 달을 덮어쓰지 않는다", async () => {
  let oldResolve, newResolve;
  const events = [];
  const stopOld = watchHistoryMonth(() => new Promise(resolve => {oldResolve = resolve;}), "2026-11",
    records => events.push(records[0].day), assert.fail);
  stopOld();
  const stopNew = watchHistoryMonth(() => new Promise(resolve => {newResolve = resolve;}), "2026-12",
    records => events.push(records[0].day), assert.fail);
  newResolve({records: [snapshot("2026-12-08", 2)]});
  oldResolve({records: [snapshot("2026-11-07", 1)]});
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(events, ["2026-12-08"]);
  stopNew();
});

test("같은 달이라도 계정 전환·화면 이탈 뒤 이전 계정 응답은 폐기한다", async () => {
  let resolveOld, rejectOld;
  const events = [];
  const stopOld = watchHistoryMonth(() => new Promise(resolve => {resolveOld = resolve;}), "2026-12",
    () => events.push("이전 계정"), assert.fail);
  stopOld();
  watchHistoryMonth(async () => ({records: []}), "2026-12", () => events.push("새 계정"), assert.fail);
  resolveOld({records: [snapshot("2026-12-07", 1)]});
  const stopFailure = watchHistoryMonth(() => new Promise((_, reject) => {rejectOld = reject;}), "2026-12", assert.fail, assert.fail);
  stopFailure();
  rejectOld(new Error("이전 요청 실패"));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(events, ["새 계정"]);
});

test("실제 조회 실패는 빈 날짜로 위장하지 않고 오류 상태로 전달한다", async () => {
  const error = new Error("offline"), failures = [];
  watchHistoryMonth(async () => {throw error;}, "2026-12", assert.fail, value => failures.push(value));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(failures, [error]);
});
