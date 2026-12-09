import React, {useState} from "react";
import {NICKNAMES, QUESTIONS} from "./taste.js";

// 번호는 QUESTIONS의 원래 순서 기준입니다. 화면 순서(QUESTION_ORDER)와 구분합니다.
export const questionArtworkKey = index => `q${String(index + 1).padStart(2, "0")}`;

// 실제 파일을 전달받은 뒤 해당 항목의 src만 연결합니다. 지금은 이미지 경로가 없습니다.
export const QUESTION_ARTWORK = Object.fromEntries(
  QUESTIONS.map((_, index) => [questionArtworkKey(index), {src: null, alt: ""}]),
);
export const TYPE_ARTWORK = Object.fromEntries(
  Object.keys(NICKNAMES).map(code => [code, {src: null, alt: ""}]),
);

export function TasteArtwork({artwork}) {
  const [failedSrc, setFailedSrc] = useState(null);
  const src = artwork?.src;
  if (!src || src === failedSrc) return null;
  return <img className="taste-artwork" src={src} alt={artwork.alt ?? ""}
    draggable="false" onError={() => setFailedSrc(src)}/>;
}
