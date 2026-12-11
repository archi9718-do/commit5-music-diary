import assert from "node:assert/strict";
import test from "node:test";
import {analysisResult} from "../src/api.js";

const probs = (좋음, 무난함, 가라앉음, 예민함) => ({좋음, 무난함, 가라앉음, 예민함});

test("확신도 높음은 고른 감정 하나만", () => {
  assert.deepEqual(analysisResult({confidence: "높음", emotion: "좋음", probs: probs(0.9, 0.05, 0.03, 0.02)}),
    {kind: "high", candidates: ["good"]});
});

test("확신도 중간: 1·2위에 무난함이 있으면 두 개 그대로", () => {
  assert.deepEqual(analysisResult({confidence: "중간", emotion: "좋음", probs: probs(0.53, 0.45, 0.01, 0.01)}),
    {kind: "medium", candidates: ["good", "steady"]});
});

test("확신도 중간: 1·2위에 무난함이 없으면 세 번째로 붙임", () => {
  assert.deepEqual(analysisResult({confidence: "중간", emotion: "가라앉음", probs: probs(0.05, 0.15, 0.45, 0.35)}),
    {kind: "medium", candidates: ["low", "tender", "steady"]});
});

test("확신도 낮음은 후보 없이 4개 버튼 화면", () => {
  assert.deepEqual(analysisResult({confidence: "낮음", emotion: "예민함", probs: probs(0.25, 0.25, 0.2, 0.3)}),
    {kind: "low", candidates: []});
});
