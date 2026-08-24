# Mate Web Reference

## 목적

Mate 기획 화면을 실제 Backend API와 연결해 페이지별 데이터 계약과 사용자 흐름을 검증한다. 이후 Frontend 개발자는 문서만이 아니라 실행되는 화면과 코드를 통해 어떤 API를 호출하고 응답을 어떻게 처리하는지 확인할 수 있다.

## 원본 경계

- Source repository: `mate-pjt/mate-frontend`
- Source commit: `71a109975f12a38ddf6e84a118389308c3321241`
- 원본은 읽기 전용이며 수정, commit, push, PR 대상이 아니다.
- 이 저장소의 변경은 제품 Frontend로 자동 병합하지 않는다.

## 페이지 작업 흐름

이 저장소는 빠른 통합 검증용이므로 정식 workflow나 단계별 승인 절차를 적용하지 않는다. 기존 Frontend 구조를 따르면서 필요한 페이지 구현과 실제 API 검증을 직접 수행한다.

1. 기획 이미지와 원본 Frontend의 현재 화면 흐름을 확인한다.
2. 화면에 필요한 데이터를 필드 단위로 정리한다.
3. 기존 Backend API로 충족되는지 확인한다.
4. 부족한 Backend 또는 Pipeline 계약은 저장소별 Linear slice로 분리한다.
5. 이 저장소에서 실제 API를 연결하고 loading, empty, error, 권한과 재시도 상태를 구현한다.
6. 실제 DB와 수집 데이터를 사용해 E2E로 검증한다.
7. 화면 코드와 함께 아래 인수인계 정보를 남긴다.

## 페이지별 인수인계 체크리스트

- 화면 route와 진입 조건
- 호출 endpoint와 HTTP method
- query, path, request body
- 응답에서 실제 사용하는 필드
- 인증과 회사 권한 조건
- loading, empty, error, partial-data 상태
- pagination, sort, filter와 URL 복원 규칙
- 상세 화면 및 외부 화면 이동 규칙
- 검증한 E2E 시나리오
- 남은 제약과 의도적으로 지원하지 않는 범위

## 완료 기준

페이지가 mock 없이 실제 Backend와 동작하고, API 계약과 주요 상태 분기가 테스트되며, 이후 Frontend 개발자가 별도 추론 없이 동일한 흐름을 구현할 수 있어야 한다.

## Google 로그인·신규 가입 (MAT-148/MAT-149)

### 화면 route와 진입

- `/auth`: 로그인과 가입을 구분하지 않는 `Google로 계속하기` 진입점이다. Naver 버튼은 보이지만 비활성이다.
- `/auth/callback`: Backend가 기존 Google 회원을 인증한 뒤 보내는 route다. 일반 refresh bootstrap을 건너뛰고 OAuth session completion cookie를 표준 refresh cookie로 승격한 뒤 access token을 메모리에 보관하고 내부 `returnTo`로 이동한다.
- `/auth/signup`: Backend가 신규 Google subject를 확인한 뒤 보내는 route다. 가입 거래 cookie로 프로필·약관을 조회하고 최종 확인 전에는 Account를 만들지 않는다.
- auth route에서는 일반 `SiteHeader`를 숨기고 원본 기획의 로고·닫기·중앙 카드 shell을 사용한다.

### Backend API

- `GET /api/v1/auth/oauth/google/authorizations?returnTo=...`: 브라우저 전체 이동으로 OAuth를 시작한다.
- `POST /api/v1/auth/oauth/google/session-completions`: callback에서 credentials를 포함해 호출하고 completion cookie를 표준 refresh cookie와 JSON `AuthenticationResponse`로 교환한다.
- `POST /api/v1/auth/token/refresh`: 일반 페이지의 session bootstrap에서만 사용한다. callback은 이 endpoint를 호출하지 않는다.
- `GET /api/v1/auth/social-signups/current`: `verifiedEmail`, `suggestedName`, `profileImageUrl`, `expiresAt`, 현재 필수 약관의 `code`·`version`·`title`을 조회한다. `expiresAt`은 현재 화면에 표시하지 않지만 DTO 계약으로 보존한다.
- `POST /api/v1/auth/social-signups`: 필수 `name`, 선택 `birthDate`·`mobilePhone`, `agreementAcceptances[{code,version}]`를 보내 Account·identity·agreement·BrowserSession을 생성한다.
- 모든 fetch는 Backend origin으로 직접 요청하며 `credentials: include`, `cache: no-store`를 사용한다. access token은 메모리에만 있고 URL·localStorage에 저장하지 않는다.

### 상태와 경계

- 일반 session refresh 소유자는 `AuthSessionProvider` 하나다. React 개발 모드의 중복 effect도 module-level bootstrap promise로 한 번만 실행한다.
- refresh, logout, social signup 완료, OAuth session completion의 실제 cookie mutation fetch는 `mate.browser-session-cookie-mutation` 동일 origin exclusive Web Lock 안에서 시작한다. 여러 탭이 동시에 요청해도 앞 응답의 `Set-Cookie` 반영 후 다음 요청이 시작된다. Web Locks 미지원 브라우저는 현재 탭 안에서 Promise queue로 직렬화하지만 탭 간 보호는 제공하지 못한다.
- `/auth/callback`과 `/auth/signup`은 일반 refresh bootstrap을 실행하지 않는다. callback은 completion 응답을, signup은 가입 완료 응답을 provider에 직접 반영한다.
- OAuth/signup stable `error` query는 사용자용 문구로 제한해서 표시하며 provider 상세 오류를 그대로 노출하지 않는다.
- signup context loading·만료·재사용·조회 실패, 필수 이름·필수 약관 누락, submit 중복 방지와 실패 후 재시작 상태를 제공한다.
- 가입 완료 뒤 `바로 시작`만 `/bids`로 동작한다. `기존 회사 찾기`, `회사 등록`은 후속 회사 기능이므로 `준비 중` 상태로 비활성이고 가짜 route를 만들지 않는다.

### 환경과 남은 확인

- `NEXT_PUBLIC_MATE_API_BASE_URL`은 공개 Backend origin 설정이며 local 기본값은 `http://localhost:8080`이다. secret을 넣지 않는다.
- Backend Google 구현 완료 후 signup context/finalize DTO와 stable error code를 다시 대조한다. Web은 추측 fallback field를 지원하지 않는다.
- localhost Web과 Backend가 다른 port이므로 Backend CORS는 Web origin과 credentials를 허용해야 한다.

### Focused test

- `pnpm test`: Web Lock 경로와 미지원 fallback에서 동시 두 session mutation의 critical section 최대 동시 실행 수가 모두 1인지 검증한다.
- `pnpm test`: 실제 refresh/logout/signup completion/OAuth completion 네 API가 공통 lock을 획득하고, signup과 OAuth completion의 동시 fetch가 직렬화되는지 검증한다.
- `pnpm test`: callback과 signup route가 일반 refresh bootstrap 대상이 아님을 검증한다.
- `pnpm test`: 내부 `returnTo`의 query/hash 보존과 외부 URL, protocol-relative URL, backslash, control character 거부를 검증한다.
