# MAT-169 미인증 회사 첫 증명서 인증 Web

status: approved
readiness: ready
repository: mate-web-reference
linear_issue: MAT-169
backend_issue: MAT-171
baseline: origin/main

## Requirement summary

미인증 회사 사용자가 첫 사업자등록증명을 올린 뒤 증명서 사업자번호가 현재 회사 번호와 다르면, 현재 회사명·현재 번호·증명서 번호를 비교해 보여준다. 사용자가 현재 미인증 회사 번호를 바로잡겠다고 명시적으로 선택한 경우에만 기존 인증 등록 화면을 계속 진행한다.

## Success criteria

- 같은 번호면 기존 증명서 인증 흐름이 그대로 동작한다.
- 다른 번호면 Backend의 `businessNumberCorrection` 비교 정보가 별도 확인 단계에 표시된다.
- `CORRECT_CURRENT_UNVERIFIED`를 선택해야 다음 단계로 이동하고 등록 요청에도 같은 선택이 포함된다.
- 취소하거나 선택하지 않으면 등록 POST를 호출하지 않는다.
- 같은 번호 회사 충돌용 `conflictChoice`와 다른 번호 정정용 선택을 한 단계나 한 필드에 섞지 않는다.
- 권한 및 409 오류를 Backend 오류 코드에 맞는 한국어 안내로 표시한다.

## In scope

- 회사 등록 proposal·request API 타입 갱신
- 사업자번호 비교 확인 단계와 선택 상태
- 기존 등록 흐름에 비교 확인 단계를 앞단으로 연결
- 등록 요청 전송과 오류 안내
- 관련 순수 로직·HTTP 계약·React 연동 테스트

## Out of scope

- 인증 회사의 증명서 재업로드·변경 제안
- 문서 삭제에 따른 인증 상태 변경
- 나라장터 최신 정보 수집 동작 변경
- 같은 사업자번호 회사 충돌 정책 변경
- 원본 `mate-frontend` 또는 Figma 수정

## Files and patterns checked

- Backend `mate-backend-mat171/implementation_plan.md`와 현재 company registration DTO diff
- `src/data/company-onboarding/api-types.ts`, `client.ts`, `client.test.mjs`
- `src/features/company-onboarding/company-document-registration-client.tsx`
- `src/features/company-onboarding/company-registration-flow.tsx`
- `src/features/company-onboarding/company-registration-conflict-choice.tsx`
- 기존 `src/data/company-onboarding/*-state.ts` 순수 상태 로직과 Node test 패턴

## Assumptions

- Backend proposal의 `businessNumberCorrection`은 번호 확인이 필요할 때만 존재한다.
- 현재 허용 선택은 `CORRECT_CURRENT_UNVERIFIED` 하나이며, 응답의 `allowedChoices`를 그대로 신뢰하지 않고 프론트 타입과 함께 검증한다.
- 사업자번호 표시는 기존 API 문자열을 변경하지 않고 그대로 사용한다.
- Backend 구현 중인 네 가지 409 오류 코드는 같은 화면에서 각각 원인을 설명하고 다시 확인하도록 안내한다.

## Design

### Files to modify

- `src/data/company-onboarding/api-types.ts`: Backend DTO와 선택 타입
- `src/data/company-onboarding/company-business-number-correction-state.ts`: 선택 필요·허용 여부 순수 판정
- `src/data/company-onboarding/client.test.mjs`: 등록 요청 직렬화 계약
- `src/features/company-onboarding/company-business-number-correction-step.tsx`: 비교·명시 선택 UI
- `src/features/company-onboarding/company-registration-flow.tsx`: 기존 단계 앞에 번호 확인 단계 연결
- `src/features/company-onboarding/company-document-registration-client.tsx`: proposal 전달, POST 선택 전달, 코드별 오류 안내
- 관련 `.test.mjs`: 순수 상태와 React 흐름 회귀

### Responsibility split

- API 타입은 Backend JSON 모양만 소유한다.
- 순수 상태 로직은 확인 필요 여부와 허용 선택만 판정한다.
- 번호 확인 컴포넌트는 비교 표시와 사용자 선택만 담당한다.
- 등록 흐름은 단계 순서와 최종 submission 조합만 담당한다.
- 문서 등록 client는 API 호출·멱등 키·서버 오류 안내만 담당한다.

### Coding steps

1. `mat169-correction-contract`: API 타입, 독립 선택 상태, HTTP 요청 계약
2. `mat169-correction-confirmation-ui`: 번호 비교·명시 선택 컴포넌트와 등록 단계 연결
3. `mat169-correction-submit-errors`: 실제 POST 선택 전달, 코드별 오류, React 통합 회귀

### Risks

- `conflictChoice`와 정정 선택을 함께 보내 Backend의 상호 배타 오류를 유발할 수 있다.
- proposal이 갱신됐는데 이전 선택이 남으면 다른 회사 번호에 잘못 적용될 수 있다.
- 일반 409 문구로 합치면 사용자가 선택 누락·권한·대상 점유를 구분하지 못한다.

## Verification method

각 coding step에서 관련 Node test를 직접 실행하고 `pnpm lint`, 필요 시 `pnpm build`, `git diff --check`로 검증한다. 전체 구현 뒤 `pnpm test`, `pnpm lint`, `pnpm build`와 실제 Backend 연동 E2E를 수행한다.

## Documentation check

새로운 공용 Frontend 아키텍처나 장기 정책을 만들지 않으므로 현재는 `docs/ai-context` 갱신이 필요하지 않다. 최종 inspect에서 실제 변경 결과를 다시 판단한다.

## Workflow step audit

- `mat169-correction-contract`: 구현 완료. Backend 응답·요청 필드를 기존 회사 충돌 계약과 분리했고, 허용 선택 판정은 순수 상태 로직으로 격리했다.
- 관련 Node test 10개 통과, 기존 설치 의존성의 ESLint 직접 실행 통과, `git diff --check` 통과.
- `mat169-correction-confirmation-ui`: 구현 완료. 비교·명시 선택 UI와 기존 등록 흐름의 첫 단계만 연결했다.
- 제안 ID·revision·문서 version·두 비교 번호가 바뀌면 React key가 달라져 이전 선택과 진행 단계를 모두 초기화한다.
- 관련 순수·React test 6개, ESLint, TypeScript `noEmit`, `git diff --check` 통과.
- 실제 POST 선택 전달과 409 오류 문구는 다음 coding step 전까지 수정하지 않았다.
- `mat169-correction-submit-errors`: 구현 완료. flow에서 확인한 정정 선택만 등록 POST에 전달하고, Backend의 네 가지 정정 409 코드와 `CM005` 권한 오류를 서로 다른 행동 안내로 표시한다.
- proposal 조회에서 `CM005`가 발생해도 일반 처리 오류로 숨기지 않고 관리자에게 문서관리 권한을 요청하도록 안내한다.
- MAT-169 관련 HTTP·순수·React test 15개 통과. 전체 test는 161개 중 160개 통과했고, 실패한 기존 팀원 편집 test 1개는 변경 없는 `origin/main`에서도 같은 오류로 재현됐다.
- ESLint, TypeScript `noEmit`, `git diff --check` 통과.
