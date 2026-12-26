# Mate Web Reference Harness

이 저장소의 작업 단위는 다음과 같다.

```text
1 Plane issue(MATEP-n) 또는 task key = 1 branch = 1 PR
```

PR은 독립적으로 merge, test, review, revert 가능한 최소 단위다. 작업은 origin/dev 기준 worktree에서 한다.

규칙은 이 파일에만 쓴다. `CLAUDE.md`는 Claude Code가 이 파일을 읽도록 `@AGENTS.md` 한 줄만 둔다.

## 언어

- 사람이 읽는 글은 한국어로 쓴다: commit 메시지, PR 제목·본문, 리뷰 답글, Plane 이슈·댓글, 작업 보고, 코드 주석·docstring, 문서.
- 코드 식별자, 명령어, 경로, 로그·오류 원문, 외부 고유명사, commit 접두사(`feat:`, `fix:` 등)는 원문 그대로 둔다.
- 영어로 된 플레이북(pstack 등)이나 도구 출력을 따를 때도 산출물은 한국어로 쓴다.

## 기록 위치

- API 계약(요청·응답·오류)은 백엔드 Swagger(`mate-backend`의 `swagger-readonly/app.json`)에 있다. 화면과 클라이언트는 이 계약을 따른다.
- 이슈와 진행 상황, 작업 근거(시나리오·결과·증거 링크)는 Plane에 남긴다.
- `mate-docs`는 도메인 의미, 시스템 구조, 결정 이유(ADR)처럼 오래 가는 지식만 다룬다. API가 바뀌었다는 이유만으로 고치지 않고, 변경 때문에 기존 문서·ADR의 설명이 실제와 달라질 때만 그 부분을 고친다. 고칠 문서는 `../mate-docs/llms.md`에서 찾고, `mate-docs` 저장소의 별도 PR로 고친다.
- PR 리뷰 봇: mate-pjt/agent-tools. 이 저장소의 리뷰 기준·위험도·렌즈는 .agents/review/에 있고, 바꾸면 사람이 merge한다.

## Repository Purpose

- 이 저장소는 Mate의 운영 화면(`https://mate-bid.com`)이다. 저장소 이름의 reference는 참고 구현으로 시작한 흔적이다.
- `mate-frontend`는 이 저장소가 시작한 원본이며 더 고치지 않는다.
- 모든 변경은 이 저장소에서만 수행한다. 원본 `mate-frontend`에는 commit, push, PR을 만들지 않는다.
- `upstream`은 원본 비교용 읽기 전용 remote이며 push 대상은 항상 이 저장소의 `origin`이다.

## 브랜치와 배포

| 브랜치 | 화면 | 연결하는 Backend |
| --- | --- | --- |
| `dev` | 테스트 화면 | `https://api-test.mate-bid.com` |
| `main` | 운영 화면 `https://mate-bid.com` | `https://api.mate-bid.com` |

- 작업 PR의 base는 `dev`다. 리뷰와 CI를 통과하면 리뷰 봇이 합친다.
- 운영에는 `dev`를 `main`으로 합치는 배포 PR로만 내보낸다. 두 브랜치의 이력이 갈라지지 않게 squash하지 않고 merge commit으로 합친다. 이 PR의 merge와 운영 배포는 사용자가 정한다.
- 새 API를 쓰는 화면은 그 Backend가 운영에 나간 뒤에 운영에 배포한다.
- merge만으로는 배포되지 않는다. `mate-infra`의 `ops/web/deploy-web.sh`로 배포한다.

## PR 크기

사용자가 PR 코드를 직접 읽을 수 있도록 PR 하나의 변경량을 제한한다.

| `pr_type` | 상한(추가한 줄) |
| --- | --- |
| `feature`, `fix` | 약 1,000줄 |
| `refactor`, `harness`, `docs` | 약 400줄 |

- 삭제 줄, 생성 파일(`pnpm-lock.yaml` 같은 lock 파일), 통째로 삭제한 파일은 세지 않는다.
- 넘으면 각각 단독 merge 가능한 PR로 나눈다. 앞 PR이 merge된 뒤 다음 PR을 origin/dev에서 시작한다.
- 나눌 수 없으면 plan에 `size_exception: <이유>`를 적고 PR 본문 첫 줄에 같은 이유를 밝힌다.
- `.agents/bin/workflow guard commit`이 이 상한을 검사한다.

## 작업 방식: pstack

작업은 pstack(`.agents/pstack/`, Claude Code용으로 수정한 원본 일부)을 따른다.

1. `.agents/pstack/skills/poteto-mode/SKILL.md`를 먼저 읽는다.
2. 작업에 맞는 플레이북을 고르고 기록한다.

```bash
.agents/bin/workflow feature            # 새 기능
.agents/bin/workflow bug-fix            # 버그 수정
.agents/bin/workflow refactoring        # 동작을 바꾸지 않는 구조 변경
.agents/bin/workflow perf-issue         # 성능
.agents/bin/workflow investigation      # 읽기 전용 조사
.agents/bin/workflow multi-phase-plan   # 여러 PR로 나눌 큰 작업의 계획
.agents/bin/workflow harness-maintenance
```

3. 플레이북 단계를 따른다. 코드 플레이북은 `.agents/local/plan.md`(git 추적 안 함)에 key와 `pr_type`을 둔다.

```text
plane_issue: MATEP-n            # 또는 task_key: TASK-YYYYMMDD-slug
pr_type: feature                # feature | fix | refactor | harness | docs (생략하면 플레이북 기준)
size_exception:                 # 상한을 넘길 때만 이유
```

4. commit 전에 변경 범위에 맞춰 `pnpm lint`, `pnpm test`, `npx tsc --noEmit`을 돌린다.
5. 마지막은 pstack의 Opening a PR이다. commit 전 `.agents/bin/workflow guard commit`을 통과한다. PR 본문은 pstack의 영문 제목 대신 `.github/pull_request_template.md` 틀(왜 바꿨나요 / 무엇이 바뀌나요 / 바뀌지 않는 것 / 확인한 방법 / 화면 증거 / 조심할 점)로, 짧은 문장과 항목으로 나눠 읽기 쉽게 채운다.

pstack과 이 문서가 충돌하면 이 문서를 따른다.

## 승인

- 사용자는 착수 범위(Plane 이슈·작업 지시서)와 `main`으로 가는 merge를 결정한다. `dev`로 가는 작업 PR은 리뷰와 CI를 통과하면 리뷰 봇이 합친다. 작성 세션은 직접 합치지 않는다. Plane 이슈를 새로 쓰거나 고칠 때는 `.agents/docs/user-explanation.md`의 이슈 틀을 쓴다.
- 승인된 범위 안의 설계 세부, 구현 단계, 테스트, 리뷰 반영, commit·push·PR은 단계별 승인 없이 진행한다.
- 범위·요구사항이 바뀌거나 코드로 답할 수 없는 결정이 생기면 그 결정만 모아 사용자에게 묻는다.
- `main` merge, 배포, 실제 데이터 변경, 비밀정보·권한·보안 설정은 사용자 승인 없이 하지 않는다.

## Backend 짝 작업

Backend PR이 API를 바꾸면 그 변경을 보여 줄 화면 변경을 이 저장소에서 한다.

- 화면 변경은 이 저장소의 별도 branch·PR로 한다. branch와 PR 제목에는 Backend 작업과 같은 Plane key(또는 task key)를 넣는다.
- PR 본문에 짝이 되는 Backend PR 링크를 넣는다.
- 화면은 그 Backend branch로 띄운 로컬 서버에 연결해 처음부터 끝까지 확인한다. 데이터는 합성 데이터, 로그인은 합성 인증만 쓴다.
- 확인한 화면은 `.agents/docs/evidence.md`대로 증거(Drive 업로드, Plane 댓글, manifest)를 남긴다.

## 화면 증거

화면 변경은 사용자가 눈으로 확인할 수 있는 증거를 PR마다 남긴다.

- 실제 화면 캡처나 녹화를 남기고 공유 Google Drive 폴더에 올린다(`.agents/bin/evidence-upload`). Plane 이슈 댓글과 PR 본문에는 링크만 둔다. 댓글에는 시나리오, 기대 → 실제 결과, 근거(요청·응답, 테스트 결과)를 쓴다.
- 흐름과 manifest 형식은 `.agents/docs/evidence.md`를 따른다. `guard commit`이 manifest를 검사한다.
- 화면으로 보여 줄 수 없으면 `mode: unavailable`과 실제 사유, 대체 검증을 남기고 PR 본문에 화면 미검증을 밝힌다. 하네스·문서 변경은 `unavailable`이 기본이다.

## Implementation Rules

- 원본 Frontend가 만든 폴더 구조, Next.js·TypeScript·React 스타일, Tailwind 토큰과 컴포넌트 패턴을 우선해서 따른다.
- 이미 있는 컴포넌트와 데이터 접근 패턴을 재사용하고, 요청한 기능에 불필요한 새 아키텍처나 라이브러리를 만들지 않는다.
- API, DTO, 조회·변경 흐름을 수정하기 전에는 `docs/ai-context/data-access.md`를 참고한다.
- 가능하면 mock 대신 실제 Mate Backend를 연결한다. 격리 테스트에 mock이 필요하면 실제 계약과 동일하게 유지한다.
- 테스트용이라고 해도 실제 Backend API 계약과 화면 동작을 왜곡하는 임시 추론은 하지 않는다.
- loading, empty, error, partial-data, 권한과 재시도 상태를 화면 흐름에 맞게 처리한다.
- 새 테스트 파일은 `package.json`의 `test` 스크립트 목록에 추가해야 `pnpm test`와 CI에서 돈다.
- 다른 Mate 저장소는 API·DTO·데이터 흐름 확인에 필요한 파일만 읽는다. 연동 확인용 Backend는 그 저장소의 `.agents/bin/dev-server`로 띄우고, 사용자가 시작한 process는 종료하지 않는다. `mate-frontend`는 수정하지 않는다.
- 기존 사용자 변경과 다른 작업을 임의로 되돌리거나 정리하지 않는다.
- secret, token, password, 개인정보와 `.env` 실제 값을 출력하거나 commit하지 않는다.
- branch와 PR 제목에는 Plane key(`MATEP-n`) 또는 task key를 넣는다. PR 본문에는 Plane 이슈 링크를 넣는다.
- 사용자에게 하는 설명은 결과와 전후 변화를 먼저, 실제 데이터 흐름과 근거를 그다음에 쓴다(`.agents/docs/user-explanation.md`).
- 하네스 전용 작업(`harness-maintenance`)은 `AGENTS.md`, `CLAUDE.md`, `.agents/**`, `.github/pull_request_template.md`만 바꾸며 제품 경로가 섞이면 중단한다.

## Handoff

- 이후 Frontend 개발자가 코드를 보고 API 호출과 처리 흐름을 이해할 수 있게 페이지별 endpoint, 사용 필드와 주요 상태 분기를 명확하게 남긴다.
- 페이지 단위 작업이 끝나면 필요한 경우 `REFERENCE_IMPLEMENTATION.md`의 인수인계 항목을 갱신한다.

## 반복 실수는 검사로 막는다

- 같은 지적(사용자·리뷰)이 두 번 나오면 `.agents/pstack/skills/correct/SKILL.md`대로 가장 높은 단계에서 막는다: 아키텍처 → 타입 → lint·테스트(오류 메시지에 고치는 방법) → 문서.
- 아래 표에 규칙과 강제 수단을 함께 둔다. 강제 수단이 없는 규칙이 다시 어겨지면 같은 변경에서 검사로 올린다.

| 규칙 | 강제 수단 |
| --- | --- |
| lint | `pnpm lint` (CI) |
| 단위 테스트 | `pnpm test` (CI) |
| 타입 오류 | `pnpm build` (CI, Next.js 빌드가 타입 검사 포함), 로컬은 `npx tsc --noEmit` |
| PR 크기 상한, branch·key 일치, 화면 증거 | `.agents/bin/workflow guard commit` |
| 하네스 스크립트 문법과 workflow 회귀 | `.agents/bin/harness-check` (로컬, CI 작업은 아직 없음) |
| 새 테스트 파일을 `package.json` `test` 목록에 추가 | 없음(판단 필요) — 리뷰 |
| 실제 Backend API 계약을 그대로 따른다 | 없음(판단 필요) — Backend 짝 작업의 화면 확인 |
