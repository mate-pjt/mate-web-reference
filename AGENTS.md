# Mate Web Reference AI Guide

규칙은 이 파일에만 쓴다. `CLAUDE.md`는 Claude Code가 이 파일을 읽도록 `@AGENTS.md` 한 줄만 둔다.

## 언어

- 사람이 읽는 글은 한국어로 쓴다: commit 메시지, PR 제목·본문, 리뷰 답글, Plane 이슈·댓글, 작업 보고, 코드 주석·docstring, 문서.
- 코드 식별자, 명령어, 경로, 로그·오류 원문, 외부 고유명사, commit 접두사(`feat:`, `fix:` 등)는 원문 그대로 둔다.
- 영어로 된 플레이북(pstack 등)이나 도구 출력을 따를 때도 산출물은 한국어로 쓴다.

## Repository Purpose

- 이 저장소는 Mate 기획 화면과 Backend API 연동을 빠르게 확인하는 실행 가능한 테스트·참고 구현이다.
- 제품 Frontend를 대체하거나 원본 `mate-frontend`로 자동 병합하기 위한 저장소가 아니다.
- 모든 변경은 이 저장소에서만 수행한다. 원본 `mate-frontend`에는 commit, push, PR을 만들지 않는다.
- `upstream`은 원본 비교용 읽기 전용 remote이며 push 대상은 항상 이 저장소의 `origin`이다.

## Lightweight Working Agreement

- 이 저장소에서는 정식 design → implement → test → review → inspect workflow를 요구하지 않는다.
- 별도 worktree, 단계별 승인, 구현 계획서, Plane 이슈(MATEP)와 PR은 사용자가 명시적으로 요청하지 않는 한 만들지 않는다.
- 기획과 기존 코드에서 의도가 명확하면 바로 구현하고 필요한 범위만 검증한다.
- 테스트용이라고 해도 실제 Backend API 계약과 화면 동작을 왜곡하는 임시 추론은 하지 않는다.
- 변경 후에는 최소한 관련 lint, type check, test 또는 실제 E2E 중 위험에 맞는 검증을 수행한다.

## Implementation Rules

- 원본 Frontend가 만든 폴더 구조, Next.js·TypeScript·React 스타일, Tailwind 토큰과 컴포넌트 패턴을 우선해서 따른다.
- 이미 있는 컴포넌트와 데이터 접근 패턴을 재사용하고, 참고 구현에 불필요한 새 아키텍처나 라이브러리를 만들지 않는다.
- API, DTO, 조회·변경 흐름을 수정하기 전에는 `docs/ai-context/data-access.md`를 참고한다.
- 가능하면 mock 대신 실제 Mate Backend를 연결한다. 격리 테스트에 mock이 필요하면 실제 계약과 동일하게 유지한다.
- loading, empty, error, partial-data, 권한과 재시도 상태를 화면 흐름에 맞게 처리한다.
- 기존 사용자 변경과 다른 작업을 임의로 되돌리거나 정리하지 않는다.
- secret, token, password, 개인정보와 `.env` 실제 값을 출력하거나 commit하지 않는다.

## Handoff

- 이후 Frontend 개발자가 코드를 보고 API 호출과 처리 흐름을 이해할 수 있게 페이지별 endpoint, 사용 필드와 주요 상태 분기를 명확하게 남긴다.
- 페이지 단위 작업이 끝나면 필요한 경우 `REFERENCE_IMPLEMENTATION.md`의 인수인계 항목을 갱신한다.
