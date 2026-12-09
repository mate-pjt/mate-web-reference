---
# 렌즈 형식 v1(A11이 읽는다). 앞머리는 risk.yml과 같은 YAML 부분집합(agent_review/risk.py parse_yaml)이다.
# 문자열은 그대로 쓰인다(YAML 이스케이프 없음). 본문 절: "## 고르는 기준"(렌즈 고르기 호출), "## 2차 점검"(상세 리뷰), "## 근거"(사람용).
name: Backend API 계약
version: 1
category: regression
triggers:
  paths: ["src/data/**", "src/features/reference-preview/live-fixtures/**", "src/app/**/route.ts"]
  added_lines: ["/api/v1/", "fetch\(", "previewAwareFetch", "authenticatedFetch", "\bscope:", "manualProfile",
                "[A-Z_]{8,}", "status ===? \d{3}"]
---
## 고르는 기준

Backend API를 부르는 코드(`src/data/**` client·mapper·타입), 그 응답을 화면 값으로 바꾸는 코드, 목 응답 처리기를 바꾸면 고른다.
- 규칙이 못 잡는 예:
  - `src/features/**` 컴포넌트 안에서 요청 본문을 고르는 분기(어떤 선택일 때 어떤 필드를 보내는가)를 바꾼 변경.
  - 오류 코드 → 문구 함수의 인자(공급자 등)를 일부 경로에만 넘긴 변경.
  - 새 화면이 미리보기 경로에서도 렌더링되는데 조회 함수가 기본 `fetch`를 쓰는 변경.
- 고르지 않는다: 스타일·아이콘·문구만 바뀐 변경.

## 2차 점검

- 요청·응답 필드, 상태 코드, 오류 코드가 Backend Swagger(`mate-backend` base 브랜치의 `swagger-readonly/app.json`)와 같은가.
  짝 Backend PR이 있으면 그 PR의 Swagger와 비교한다. 읽을 수 없으면 사람에게 넘긴다.
- 사용자의 선택마다 보내는 필드가 Backend가 기대하는 조합인가(선택하지 않은 쪽 값이 섞이지 않는가).
- 범위 파라미터(`scope` 등)가 화면에서 보이는 범위와 같은가. 다르면 확인 창이 알리는가.
- 미리보기가 실제로 요청을 보내는 새 API 경로라면 목 응답 처리기(`live-fixtures`)에 등록됐고, 목 응답이 실제 계약과 같은가.
- 미리보기 경로(`/preview/**`)에서 실제 Backend로 요청이 나가지 않는가.
- 응답 → 화면 값 변환(mapper)과 오류 코드 → 문구에 테스트가 있고, 그 테스트 파일이 `package.json` `test` 목록에 있는가.

## 근거

- 지난 지적: #36 G1(정정 선택인데 수기 값 전송, 고침), #36 nit(새 오류 코드 테스트 누락), #37 G1(미리보기에서 실제 Backend 호출, 고침),
  #40 G1·#35 nit(목 처리기에 새 경로 없음, 고침), #34 G2(목은 실제 계약과 같아야 함, 반박 받아들임), #39 G2(`scope: "ALL"` 범위 안내, 고침),
  #41 G1·C1(공급자 인자를 일부 경로에만 넘김, 고침).
- 규칙: AGENTS.md "Implementation Rules"(계약 왜곡 금지, mock은 실제 계약과 동일), "반복 실수" 표 "실제 Backend API 계약을 그대로 따른다 — 없음(판단 필요)".
