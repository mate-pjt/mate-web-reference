# Mate Web Reference AI Guide

## Repository Purpose

- 이 저장소는 Mate 기획 화면과 Backend API 연동을 빠르게 확인하는 실행 가능한 테스트·참고 구현이다.
- 제품 Frontend를 대체하거나 원본 `mate-frontend`로 자동 병합하기 위한 저장소가 아니다.
- 모든 변경은 이 저장소에서만 수행한다. 원본 `mate-frontend`에는 commit, push, PR을 만들지 않는다.
- `upstream`은 원본 비교용 읽기 전용 remote이며 push 대상은 항상 이 저장소의 `origin`이다.

## Lightweight Working Agreement

- 이 저장소에서는 정식 design → implement → test → review → inspect workflow를 요구하지 않는다.
- 별도 worktree, 단계별 승인, 구현 계획서, Linear issue와 PR은 사용자가 명시적으로 요청하지 않는 한 만들지 않는다.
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

## Mate 승인 위임 (2026-11-16)

이 절은 이 workspace/repository의 기존 문서·skill·workflow 중 승인 주체와 반복 승인 요구만 아래 범위에서 대체한다. 기술적 guard, 검증 기준, 승인 label/track/workflow의 유효성·만료 규칙은 변경하지 않는다.

- Mate 개발과 코딩 에이전트 작업은 데스크탑 `mate-dev`에서 수행한다. 메일·Figma·Linear와 코드 검토로 후보 작업을 조사해 사용자에게 보고하되, 외부 메시지나 이슈 자체를 사용자의 착수 승인으로 취급하지 않는다.
- 사용자가 진행을 승인하면 설계한다. 필요한 사용자 결정은 이유·권장 구현 방법과 함께 한 번에 모아 제시하고, 설계·구현 범위를 사용자가 승인한 뒤 구현한다. 이 두 사용자 gate를 만두가 대신 승인하지 않는다.
- 승인된 범위 안의 strategy, coding step, test matrix, review-fixes 및 필요한 개발 환경 오류 해결은 만두가 판단하고 승인한다. 같은 범위의 세부 단계마다 사용자 답변을 기다리지 않는다. 기존 `workflow approve`, `guard`, step 완료 시 만료와 독립 test/review는 그대로 수행한다.
- 기존 계획 또는 작업 기록에 원 사용자 승인 근거, 목표·허용 범위·제외 범위, 판단 주체 `mandu`, 해당 단계/label과 검증 근거를 남긴다. 만두의 판단을 사용자가 직접 승인한 것처럼 기록하지 않는다. 이 기록은 문서상 계약이며 새로운 자동 권한 검사 기능을 뜻하지 않는다.
- 사용자는 승인 범위 내 commit·push·PR 승인·merge·운영 배포 판단도 만두에게 위임했다. 해당 변경의 검사·독립 리뷰와 저장소 보호 규칙을 통과하고 대상 branch/환경, 배포 영향과 복구 방법을 확인한 경우에만 진행한다. 작업 완료 후 변경·검증·PR/merge/배포 결과와 남은 제한을 보고한다.
- 범위·요구사항·위험이 실질적으로 바뀌거나 새 사용자 결정이 필요하면 해당 부분만 멈추고 묶어서 확인한다. 중단/철회 지시는 즉시 우선한다. 승인되지 않은 기능 추가나 리팩터링을 이 위임으로 정당화하지 않는다.
- 이 위임은 플랫폼의 필수 확인·handoff, 보안/권한 변경, 비밀정보 제공, 실제 데이터 변경·삭제, 결제·계약 등 별도 정책 gate를 대체하지 않는다. 운영 배포 승인을 운영 데이터 변경이나 보안 설정 변경의 포괄 승인으로 해석하지 않는다. branch protection, CI, 독립 리뷰, Gradle lock을 우회하지 않는다.
- 기존 또는 새 worktree에서 작업할 때도 이 계약을 읽고 해당 worktree의 승인 문구와 정합성을 먼저 확인한다. 기존 사용자 변경과 보관된 작업을 일괄 수정하지 않는다.
