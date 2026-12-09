# 메인(홈) 화면

로그인하면 바로 나오는 화면입니다(`#/start`). 다른 화면에서는 상단 MoodWave 로고를 누르면 돌아옵니다. 로그인 전 첫 화면은 그대로입니다.

하단 탭은 없습니다. 기록·감정LP·내역·미니홈피는 홈의 버튼으로, 마이페이지는 헤더 오른쪽 사람 모양 버튼으로 갑니다.

- 구성: 상단 그림 → **기록하기** → 감정LP · 내역 · 미니홈피 바로가기 → 이번 주의 기록(월~일)
- 기록하기는 기록 화면으로 갑니다. 오늘 이미 기록했다면 기록 화면에 오늘의 LP판이 나옵니다.
- 감정LP는 내역 화면 아래의 감정별 LP 선반으로 이동합니다.
- 이번 주의 기록은 로그인할 때 이미 받아 둔 기록(`records`)으로 그리므로 API를 따로 부르지 않습니다. 주가 두 달에 걸쳐도 그대로 이어집니다.
- 코드: `frontend/src/Home.jsx`, 날짜 계산 `weekDays()`(`frontend/src/domain.js`), 스타일은 `styles.css`의 `.home-*`

## 넣을 그림

`frontend/public/images/`에 아래 이름으로 넣으면 코드 수정 없이 바로 바뀝니다. 파일이 없으면 오른쪽의 대체 그림이 나옵니다.
배경이 투명한 픽셀아트 WebP를 권장합니다.

| 파일 | 내용 | 권장 크기 | 없을 때 |
|---|---|---|---|
| `home-logo.webp` | MoodWave 로고 판 | 460×150 정도 | CSS로 그린 글자 판 |
| `home-hero.webp` | 상단 풍경 (가로로 긴 그림, 비율 2056:765 ≈ 2.7:1) | 860×320 | `start-hero.webp` |
| `home-icon-record.webp` | 메모지 + 연필 | 128×128 | `icon-pencil.webp` |
| `home-icon-lp.webp` | LP판 + 반짝이 | 192×192 | `lp.webp` |
| `home-icon-history.webp` | 달력 | 192×192 | `icon-list.webp` |
| `home-icon-minihome.webp` | 파란 지붕 집 | 192×192 | `icon-home.webp` |
| `weather-good.webp` | 웃는 해 (좋음) | 96×96 | 코드로 그린 픽셀 아이콘 |
| `weather-steady.webp` | 흰 구름 (무난함) | 96×96 | 코드로 그린 픽셀 아이콘 |
| `weather-low.webp` | 비구름 (가라앉음) | 96×96 | 코드로 그린 픽셀 아이콘 |
| `weather-tender.webp` | 분홍 뾰족 별 (예민함) | 96×96 | 코드로 그린 픽셀 아이콘 |
| `deco-note.webp` | 음표 장식 | 96×96 | 코드로 그린 픽셀 음표 |
| `deco-cloud.webp` | 구름 장식 | 128×128 | 코드로 그린 픽셀 구름 |

반짝이는 기존 `sparkle.webp`를 씁니다.
날씨 아이콘은 홈 화면에서만 씁니다. 다른 화면의 감정 아이콘(`mood-*.webp`)은 그대로입니다.
