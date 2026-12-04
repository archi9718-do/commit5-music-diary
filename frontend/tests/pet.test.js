import test from "node:test";
import assert from "node:assert/strict";
import {createPetSaver} from "../src/pet.js";

// 서버 응답을 원하는 순서로 끝낼 수 있는 가짜 저장
function harness(initial = "dog") {
  const calls = [], shown = [initial], notes = [];
  const saver = createPetSaver({
    save: pet => new Promise((resolve, reject) => calls.push({pet, resolve, reject})),
    apply: pet => shown.push(pet),
    notify: (kind, pet) => notes.push(`${kind}:${pet}`),
  });
  saver.reset(initial);
  return {saver, calls, notes, now: () => shown.at(-1)};
}
const fail = (status = 500) => Object.assign(new Error("x"), {status});

test("저장에 성공하면 화면이 바로 바뀌고 안내가 한 번 나온다", async () => {
  const {saver, calls, notes, now} = harness();
  const done = saver.choose("cat", "dog");
  assert.equal(now(), "cat");
  calls[0].resolve();
  assert.equal(await done, true);
  assert.deepEqual(notes, ["saved:cat"]);
});

test("같은 캐릭터를 다시 누르면 저장하지 않는다", async () => {
  const {saver, calls} = harness();
  assert.equal(await saver.choose("dog", "dog"), false);
  assert.equal(calls.length, 0);
});

test("저장에 실패하면 서버에 저장된 캐릭터로 되돌리고 안내한다", async () => {
  const {saver, calls, notes, now} = harness();
  const done = saver.choose("hamster", "dog");
  calls[0].reject(fail());
  assert.equal(await done, false);
  assert.equal(now(), "dog");
  assert.deepEqual(notes, ["failed:dog"]);
});

test("빠르게 두 번 누르면 마지막 것만 안내하고, 마지막이 실패하면 저장이 확인된 값으로 되돌린다", async () => {
  const {saver, calls, notes, now} = harness();
  const first = saver.choose("cat", "dog");
  const second = saver.choose("hamster", "cat");
  calls[0].resolve(); // 고양이는 저장됨
  await first;
  assert.deepEqual(notes, []); // 앞의 결과는 안내하지 않음
  calls[1].reject(fail());
  await second;
  assert.equal(now(), "cat"); // 직전에 누른 값이 아니라 서버에 저장된 고양이
  assert.deepEqual(notes, ["failed:cat"]);
});

test("앞의 저장이 실패해도 마지막 저장이 성공하면 그대로 둔다", async () => {
  const {saver, calls, notes, now} = harness();
  const first = saver.choose("cat", "dog");
  const second = saver.choose("hamster", "cat");
  calls[0].reject(fail());
  await first;
  calls[1].resolve();
  await second;
  assert.equal(now(), "hamster");
  assert.deepEqual(notes, ["saved:hamster"]);
});

test("세션이 끝나 401이면 되돌리지 않는다(로그인 화면으로 이동)", async () => {
  const {saver, calls, notes, now} = harness();
  const done = saver.choose("cat", "dog");
  calls[0].reject(fail(401));
  await done;
  assert.equal(now(), "cat");
  assert.deepEqual(notes, []);
});
