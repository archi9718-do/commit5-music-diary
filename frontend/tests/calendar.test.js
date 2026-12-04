import test from "node:test";
import assert from "node:assert/strict";
import {calendarWeeks, petOf, PETS} from "../src/domain.js";

test("월 달력은 일요일부터 시작하고, 그 달의 기록만 날짜 칸에 붙는다", () => {
  const records = [
    {day: "2026-12-04", mood: "good"},
    {day: "2026-12-31", mood: "low"},
    {day: "2026-11-30", mood: "tender"}, // 다른 달
  ];
  const weeks = calendarWeeks("2026-12", records);
  // 2026-12-01은 화요일: 일·월 두 칸이 빔
  assert.deepEqual(weeks[0].slice(0, 3).map(c => c?.date ?? null), [null, null, 1]);
  assert.ok(weeks.every(week => week.length === 7));
  const days = weeks.flat().filter(Boolean);
  assert.equal(days.length, 31);
  assert.equal(days.find(c => c.date === 4).record.mood, "good");
  assert.equal(days.find(c => c.date === 31).record.mood, "low");
  assert.equal(days.filter(c => c.record).length, 2);
  assert.equal(weeks.at(-1).filter(Boolean).at(-1).day, "2026-12-31");
});

test("윤년 2월과 1일이 일요일인 달", () => {
  const feb = calendarWeeks("2028-02").flat().filter(Boolean);
  assert.equal(feb.length, 29);
  const march2026 = calendarWeeks("2026-03"); // 2026-03-01은 일요일
  assert.equal(march2026[0][0].date, 1);
});

test("캐릭터는 세 종류이고 모르는 값은 강아지", () => {
  assert.deepEqual(PETS.map(p => p.id), ["dog", "cat", "hamster"]);
  assert.equal(petOf("cat"), "cat");
  assert.equal(petOf("rabbit"), "dog");
  assert.equal(petOf(undefined), "dog");
});
