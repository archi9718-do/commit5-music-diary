import test from "node:test";
import assert from "node:assert/strict";
import {emotionLPTracks, trackAudioSource} from "../src/api.js";

test("감정별 LP 응답을 자리 순서의 화면 곡으로 바꾸고, 음원 없는 등록곡은 재생하지 않는다", () => {
  const lp = {emotion: "예민함", base_ready: true, songs: [
    {slot: 1, song_id: "deam_200", title: null, artist: null, source: "engraved", audio_url: null},
    {slot: 2, song_id: "custom_163", title: "MIC Drop", artist: "BTS", source: "base", audio_url: "/api/audio/custom_163?u=3&sig=abc"},
    {slot: 3, song_id: "custom_170", title: "삐딱하게", artist: "G-DRAGON", source: "base", audio_url: null},
  ]};
  const tracks = emotionLPTracks(lp, "tender");
  assert.deepEqual(tracks.map(t => [t.slot, t.id, t.title, t.artist, t.engraved]), [
    [1, "server:deam_200", "제목 없는 곡", "", true],
    [2, "server:custom_163", "MIC Drop", "BTS", false],
    [3, "server:custom_170", "삐딱하게", "G-DRAGON", false],
  ]);
  assert.ok(tracks.every(t => t.previewId)); // 표지 그림
  // 서명 주소는 그대로, 시연 점수표 곡은 합성 음원, 음원 없는 등록곡은 재생 불가
  assert.equal(trackAudioSource(tracks[1]), "http://127.0.0.1:8000/api/audio/custom_163?u=3&sig=abc");
  assert.match(trackAudioSource(tracks[0]), /\/audio\/.+\.wav$/);
  assert.equal(trackAudioSource(tracks[2]), null);
  assert.deepEqual(emotionLPTracks({songs: []}, "good"), []);
  assert.deepEqual(emotionLPTracks(null, "good"), []);
});
