// 12/7 평가 설문 문항 (API_CONTRACT 3.9.8절, 취향 설계 11절). 순서대로 보여 줌
export const METHODS = ["글", "녹음", "둘 다"];
export const SCALE = [1, 2, 3, 4, 5];
export const SURVEY = [
  {key: "record_method", text: "오늘 어떻게 기록했나요?", kind: "method", required: true},
  {key: "emotion_match", text: "앱이 고른 감정이 실제 오늘 기분과 맞았나요?", required: true},
  {key: "taste_fit", text: "유형 결과가 평소 나와 맞나요?", needsTaste: true},
  {key: "direction_fit", text: "추천 3곡이 그 기분일 때 듣고 싶던 방향이었나요?", required: true},
  {key: "reason_fit", text: "곡마다 나온 추천 이유 문장이 곡과 맞았나요?", required: true},
  {key: "mood_change", text: "듣고 난 뒤 기분은 어땠나요?", low: "나빠졌어요", high: "좋아졌어요"},
];
export const COMMENT_MAX = 500;

// 취향 검사를 안 했으면 유형 문항을 숨김
export const visibleQuestions = hasTaste => SURVEY.filter(q => !q.needsTaste || hasTaste);

// 서버에 보낼 본문. 필수 문항이 비었으면 null (제출 버튼을 막음)
export function surveyBody(answers, hasTaste) {
  const questions = visibleQuestions(hasTaste);
  if (questions.some(q => q.required && answers[q.key] == null)) return null;
  const body = Object.fromEntries(questions.map(q => [q.key, answers[q.key] ?? null]));
  const comment = (answers.comment ?? "").trim();
  return {...body, comment: comment ? comment.slice(0, COMMENT_MAX) : null};
}
