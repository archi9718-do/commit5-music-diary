import React, {useState} from "react";
import {QUESTIONS} from "./taste.js";

// 번호는 QUESTIONS의 원래 순서 기준입니다. 화면 순서(QUESTION_ORDER)와 구분합니다.
export const questionArtworkKey = index => `q${String(index + 1).padStart(2, "0")}`;

// 실제 파일을 전달받은 뒤 해당 항목의 src만 연결합니다. 지금은 이미지 경로가 없습니다.
export const QUESTION_ARTWORK = Object.fromEntries(
  QUESTIONS.map((_, index) => [questionArtworkKey(index), {src: null, alt: ""}]),
);
// 결과(16개 유형) 그림은 캐릭터마다 달라서 tasteTypes.js에서 관리합니다.

export function TasteArtwork({artwork, className = "taste-artwork"}) {
  const [failedSrc, setFailedSrc] = useState(null);
  const src = artwork?.src;
  if (!src || src === failedSrc) return null;
  return <img className={className} src={src} alt={artwork.alt ?? ""}
    draggable="false" onError={() => setFailedSrc(src)}/>;
}
