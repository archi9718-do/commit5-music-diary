import assert from "node:assert/strict";
import test from "node:test";
import {apiUrl, historyRecords, loadDraftRecommendation, lpTracks, trackAudioSource} from "../src/api.js";
import {recommend} from "../src/domain.js";

const audioPath = "/api/audio/custom_001";
const songs = [
  {song_id: "custom_001", title: "등록곡", audio_url: audioPath, recommend_order: 1},
  {song_id: "custom_002", recommend_order: 2, audio_url: null},
  {song_id: "custom_003", recommend_order: 3, audio_url: "/api/audio/custom_003"},
];

test("등록 추천곡의 재생 URL은 새 추천과 기록 복원에서 유지된다", async () => {
  const [fresh] = lpTracks(songs, "bright");
  const [saved] = historyRecords({records: [{emotion_final: "좋음", record_id: 1, songs}]});
  const draft = await loadDraftRecommendation(async () => ({
    record_id: 1, confirmed_emotion: "좋음", draft_version: 2, songs,
  }), 1);
  for (const track of [fresh, saved.queue[0], draft.queue[0]]) {
    assert.equal(track.title, "등록곡");
    assert.equal(trackAudioSource(track), apiUrl(audioPath));
  }
});

test("등록곡의 재생 경로가 사라져도 합성 음원으로 대체하지 않는다", () => {
  const [, unavailable] = lpTracks(songs, "bright");
  assert.equal(trackAudioSource(unavailable), null);
  assert.equal(trackAudioSource({id: unavailable.id, previewId: unavailable.previewId}), null);
});

test("내장 시연과 이전 점수표 추천의 WAV 재생을 유지한다", () => {
  const [demo] = recommend("bright");
  const [legacy] = lpTracks([{song_id: "deam_1", recommend_order: 1}], "bright");
  assert.equal(trackAudioSource(demo), "/audio/" + demo.id + ".wav");
  assert.equal(trackAudioSource(legacy), "/audio/" + demo.id + ".wav");
});
