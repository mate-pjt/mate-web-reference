<!--
근거 요약 (초안, 2026-12-08)
- 지난 지적: `pr_review.py mine-findings` 결과 28건(PR 11개: #32~#43, 2026-12-03~12-08). 고침 27 · 반박 받아들임 1.
  범주: nit 13, correctness 6, test_gap 3, regression 3, error_handling 2, data 1. 전부 src/features/·src/data/·src/components/·src/app/.
- 고친 지적이 2번 이상인 묶음(경로 묶음 src/features/: nit 9, correctness 6, regression 3, test_gap 3, error_handling 2)을 뜻으로 다시 나누면:
  미리보기·목 데이터 경계(#35·#37·#40, 3건), 작업 중 상태와 잠금(#38 2건·#43), 공급자별 오류 문구(#41 3건), 바뀐 분기의 테스트(#32·#36·#39, 5건).
- 반박이 받아들여진 지적: #34 G2(목 서버는 실제 Backend 계약과 같아야 한다 — 실제 저장은 opening_date만 바꿈).
- 규칙 파일: AGENTS.md "Implementation Rules"(계약 왜곡 금지, loading·empty·error·partial-data·권한·재시도 상태, 새 테스트 파일은 package.json test 목록에),
  "반복 실수" 표의 "없음(판단 필요)" 행 2개(테스트 목록 추가, Backend 계약 그대로), "Backend 짝 작업", "Handoff".
- 자세한 표: agent-briefs/2026-12-01-jisung-api/plans/review-drafts/findings-mate-web-reference.md
-->
# mate-web-reference 리뷰 기준

공통 체크리스트에 더해 이 저장소에서 특히 본다. 이 저장소는 Backend API 연동을 화면으로 확인하는 참고 구현이다(Next.js). 제품 Frontend가 아니다.

## 1. 실제 Backend 계약을 그대로 따른다

- 요청·응답 필드, 오류 코드, 선택 분기가 Backend Swagger(`mate-backend`의 `swagger-readonly/app.json`)와 짝 Backend PR의 동작과 같은가(AGENTS.md "Backend 짝 작업").
- 사용자가 고른 분기에 맞는 값만 보내는가(#36 G1: 사업자번호 정정을 골랐는데 기존 회사 값이 있을 수 있는 수기 값을 같이 보냄).
- 범위가 넓은 동작(계정 전체 `scope: "ALL"` 해제 등)을 화면 탭 범위보다 넓게 실행하면 확인 창이 그 범위를 분명히 알리는가(#39 G2 data).
- 테스트용이라도 계약을 왜곡하는 추론을 넣지 않는다(AGENTS.md "Implementation Rules").

## 2. 미리보기·목 데이터 경계

같은 모양이 3번 고쳐졌다(#35·#37·#40).
- `/preview/**`, `/preview/live/**` 화면이 실제 Backend를 부르지 않는가. 새 조회 함수가 기본 `fetch` 대신 목 요청 가로채기(`previewAwareFetch`)를 쓰는가(#37 G1).
- 새 API 경로를 쓰면 목 응답 처리기(`src/features/reference-preview/live-fixtures/*`)에도 등록됐는가(#35 nit, #40 G1: 없으면 501).
- 목 서버의 동작은 실제 Backend 계약과 같다. 실제 서버가 안 바꾸는 필드를 목에서 바꾸지 않는다(#34 G2 반박 수용).

## 3. 화면 상태

- loading, empty, error, partial-data, 권한, 재시도 상태가 흐름에 맞게 처리되는가(AGENTS.md).
- 저장 잠금(`mutationLock`)을 걸면 화면의 작업 중(`busy`) 상태도 켜져 버튼이 막히는가. 막힌 이유 없이 조용히 끝나지 않는가(#38 G1·C1).
- 이전 실패의 오류 상태가 다음 성공 뒤에 지워지는가(#39 G1).
- 오류 문구가 실제 원인과 맞는가: 로그인 공급자(Google·네이버)별 문구를 모든 실패 경로에 넘기는가(#41 G1·C1), 권한 없음·데이터 없음을 "다른 저장이 끝난 뒤"로 안내하지 않는가(#43 nit).
- 화면을 막는 안내 창은 키보드 포커스 가두기와 배경 스크롤 잠금이 있는가(#37 G2).

## 4. 바뀐 분기의 테스트

- 이번에 바뀐 분기(다시 읽기 여부 `hasMore`, 탭 전환·이전 요청 취소, 이어 붙이기)를 지나가는 테스트가 있는가(#32 G2, #39 G3·C1).
- 단언이 실제로 실패할 수 있는가(#39 nit: 편집 모드 전에 체크박스를 찾아 항상 `null`로 통과).
- 새 오류 코드를 추가하면 문구 테스트 목록에도 넣었는가(#36 nit).
- 새 테스트 파일을 `package.json`의 `test` 스크립트 목록에 넣었는가. 안 넣으면 `pnpm test`와 CI에서 돌지 않는다(AGENTS.md, 검사 없음).

## 5. 인수인계

- 페이지별 endpoint, 사용 필드, 주요 상태 분기를 코드에서 알아볼 수 있는가. 필요한 경우 `REFERENCE_IMPLEMENTATION.md`가 갱신됐는가(AGENTS.md "Handoff").

## 지적하지 않는다

- 목 서버가 실제 Backend와 같은 동작을 하는 것(실제와 다르게 "더 그럴듯하게" 바꾸라는 지적은 하지 않는다, #34 G2).
- 원본 Frontend 구조·스타일을 따른 결과에 대한 구조 취향(AGENTS.md: 원본 패턴 우선, 새 아키텍처 금지).
- CI가 강제하는 것: `pnpm lint`, `pnpm test`, `pnpm build`(타입), `guard commit`(PR 크기·key·화면 증거).

## 렌즈

2차 상세 점검: `lenses/api-contract.md`.
