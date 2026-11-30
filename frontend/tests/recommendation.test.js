import assert from "node:assert/strict";
import test from "node:test";
import {loadDraftRecommendation} from "../src/api.js";

const draft = {
  record_id: 7, draft_version: 4, text: "서버에 남아 있는 글", confirmed_emotion: "좋음",
  mood_after: null,
  songs: [1, 2, 3].map(order => ({
    song_id: `deam_${order}`, recommend_order: order, step: "비슷한 분위기",
    is_liked: order === 1, is_skipped: false, is_completed: false, is_engraved: false,
  })),
};

test("recovering a recommendation only reads the current draft", async () => {
  const calls = [];
  const restored = await loadDraftRecommendation(async (...args) => {
    calls.push(args);
    return draft;
  }, 7);

  assert.deepEqual(calls, [["/records/7/lp"]]);
  assert.equal(restored.draftVersion, 4);
  assert.equal(restored.input, draft.text);
  assert.deepEqual(restored.queue.map(track => track.id), ["server:deam_1", "server:deam_2", "server:deam_3"]);
  assert.equal(restored.tracks["server:deam_1"].liked, true);
});

test("an incomplete or mismatched LP cannot be restored", async () => {
  for (const changed of [{songs: []}, {draft_version: undefined}, {record_id: 8}]) {
    assert.equal(await loadDraftRecommendation(async () => ({...draft, ...changed}), 7), null);
  }
});
