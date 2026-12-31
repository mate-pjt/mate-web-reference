> **2026-10-20 완료 판정 정정:** 이전 Figma 302개 대조는 `/preview/frames/**` 전용 화면의 기록입니다. 실제 API 화면에는 별도 UI와 차이가 남아 있어 전체 완료·남은 필수 검증 없음 판정을 철회했습니다. 현재 상태와 남은 작업은 `FIGMA_REVALIDATION.md`를 따릅니다.

# Mate Web Reference

## 2026-10-22 알림 삭제 후속

- 실제 `/alarms`의 기존 편집/선택/삭제/완료 버튼에 `POST /api/v1/me/notification-deletions`를 연결했다. SELECTED는 최대1,000개씩, ALL은 미로딩 알림까지 계정 전체를 처리한다.
- 삭제 뒤 기존에 불러온 깊이까지 처음부터 재조회해 offset 이동을 보충한다. 늦은 목록/읽음/다른 계정 응답을 폐기하고 헤더·열린 팝오버를 재동기화한다. 부분 실패의 선택과 재시도는 유지한다.
- MAT-254 Backend worktree의 V130+앱과 합성 계정·격리 PostgreSQL로 실제 HTTP/브라우저를 검증했다. 공유·배포 Backend는 변경하지 않았다. 적용 전 실제 계정 경로의 삭제 성공은 주장하지 않는다.
- 일반 `/preview/live/**`는 기존처럼 목 API만 쓴다. 검증 전용 `state=backend-e2e-<port>`만 명시적으로 localhost의 일회용 테스트 서버를 호출하며 실제 토큰·쿠키를 전달하지 않는다. 이 모드의 안내문도 실제 Backend임을 표시한다.
- 디자인 변경 없음. [구현·검증·실행 기록](work/notification-deletion-2026-10-22/verification.md), [브라우저 증거](work/notification-deletion-2026-10-22/browser-proof.json).

## 2026-10-22 프론트 기능 3건 후속

- 회사 변경 제안은 `beforeValue/afterValue`의 평가액·평가연도·대표면허를 비교한다. `canSelectCapabilityFields=true`일 때만 평가액과 대표면허를 나눠 선택한다. 한 값만 수락하면 `acceptedCapabilityField`에 `AMOUNT_KRW` 또는 `REPRESENTATIVE_LICENSE`를 보내고 재조회한 나머지 변경을 새 버전으로 다시 선택한다. 둘 다 선택하거나 필드가 없는 서버에서는 기존처럼 `itemId`, `expectedVersion`, `decision`만 한 번 보낸다. 거절은 항목 전체를 선택했을 때만 가능하다.
- 회사 직접 편집은 모든 기존 PATCH 성공 후 `/my/company`로 replace한다. 부분 실패는 이동하지 않고 입력·성공한 응답을 보존하며 재시도에서 성공한 항목을 제외한다. 변경이 없으면 쓰기 없이 복귀한다.
- 일반 가입 성공 후 `/auth/company`로 replace해 소비된 signup URL을 복귀/새로고침 대상으로 남기지 않는다. 초대 가입은 기존 고정 handoff로 이동한다.
- 관련 60개 테스트·타입·lint와 실제 컴포넌트의 격리 목 브라우저 검증 완료. Backend 제품 변경·실제 DB/OAuth 검증과 구분한다. [증거와 범위](work/functional-fixes-2026-10-22/verification.json), [남은 기능 분류](FUNCTIONAL_REMAINING.md).

## 2026-10-20 실제 화면 재검증

최신 상태는 [FIGMA_REVALIDATION.md](FIGMA_REVALIDATION.md)를 따른다. 사용자가 요청한 목 데이터는 `/preview/live/**`에서 실제 화면 컴포넌트와 API 클라이언트를 재사용하며, 실제 서버로 전달하지 않는다. FAQ 2개·소식 4개는 실제 경로에서 원본 대조와 UI 동작을 확인했다. FAQ/소식의 문구·게시물은 Figma 기준 참고 콘텐츠이며, 실시간 메일 등 Backend 기능이나 운영 게시 완료를 뜻하지 않는다. 실제 설정과 FAQ 화면의 의견 보내기는 로그인 후 서버에 접수한다.

알림 팝업5개와 설정·관리16개도 대조를 진행했다. 목 화면에서 읽음 실패/재시도, 이메일 입력·인증·재전송·수신 주소 변경과 맞춤메일 설정을 조작했다. 알림 삭제·회원탈퇴·상세/야간 수신은 여전히 실제 API 미지원이다. `popover-verification.json`과 `settings-verification.json`에 실제 컴포넌트 검증, 전용 preview, 원본 자체의 차이를 따로 남겼으며 전체 완료 수를 올리지 않았다.

공고 알림7개는 최신 Figma와 실제 목/preview를 재대조했다. 기존 구독 DELETE API의6건 해제, 부분 실패1건 유지·재시도, 다음 페이지 오류 시20건 보존 후24건 이어 읽기를 확인했다. 폰트·문구·카드·아이콘·팝업 배치를 수정했으며 `bid-alerts-verification.json`에 범위와 차이를 기록했다. `/my/alerts`의 구독 해제와 API 없는 `/alarms` 알림 삭제는 서로 다른 기능이다.

## 2026-10-19 기존 API 활용 수정 — 현재 판정

현재 상태는 [API_REMEDIATION.md](API_REMEDIATION.md), 별도 작업은 [BACKEND_WORK_REMAINING.md](BACKEND_WORK_REMAINING.md)를 우선한다. [API_PAGE_AUDIT.md](API_PAGE_AUDIT.md)는 수정 전 44개 감사 항목의 근거다. 아래 이전 단계 기록은 당시 상태이며 최신 완료 판정이 아니다.

- 기존 API로 처리 가능한 프론트 연결·데이터 형식·오류 처리·계정 격리를 수정했다. 수정 ID와 검증 근거를 전수 기록한다.
- 번호 등록은 업종 ID를 전달해 첫 수기 실적을 저장하고 인증은 독립적으로 저장한다. 서류 등록의 첫 실적 저장은 업종 ID 응답 계약이 남는다.
- 변경제안은 Backend의 `size=2` 제한에 맞춰 순회하고, 409 최신 제안과 부분 실패를 처리한다.
- 실제 화면은 지원하지 않는 기능을 미리 안내한다. Figma 비교용 `/preview` 데이터는 API 성공 근거가 아니다.
- 실제 브라우저·서버 E2E는 기존 접근 차단으로 미실행이다. 원본 `mate-frontend`와 Backend 제품 코드는 수정하지 않았다.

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
4. 부족한 Backend 또는 Pipeline 계약은 저장소별 Plane 이슈(MATEP)로 분리한다.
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
- `/auth/callback`: Backend가 기존 Google 회원을 인증한 뒤 보내는 route다. 일반 refresh bootstrap을 건너뛰고 URL의 flowId와 기존 시도 쿠키로 로그인 완료 API를 호출해 표준 refresh cookie를 받은 뒤 access token을 메모리에 보관하고 내부 `returnTo`로 이동한다.
- `/auth/signup`: Backend가 신규 Google subject를 확인한 뒤 보내는 route다. URL의 flowId와 기존 시도 쿠키로 프로필·약관을 조회하고 최종 확인 전에는 Account를 만들지 않는다.
- auth route에서는 일반 `SiteHeader`를 숨기고 원본 기획의 로고·닫기·중앙 카드 shell을 사용한다.

### Backend API

- `GET /api/v1/auth/oauth/google/authorizations?returnTo=...&returnOrigin=...`: 현재 window.location.origin을 returnOrigin에 넣고 브라우저 전체 이동으로 OAuth를 시작한다.
- `POST /api/v1/auth/oauth/google/session-completions?flowId=...`: callback URL의 flowId와 credentials를 포함해 호출한다. Backend는 같은 시도의 쿠키를 검증하고 표준 refresh cookie와 JSON `AuthenticationResponse`를 발급한 뒤 시도 쿠키를 삭제한다.
- 네이버(MATEP-296): 로그인 화면에서 "네이버 로그인"을 누르면 `GET /api/v1/auth/oauth/naver/authorizations`로 같은 방식으로 이동한다. Backend는 callback·signup 주소에 `provider=naver`를 붙이고, callback 화면은 이 값일 때 `POST /api/v1/auth/oauth/naver/session-completions`를 호출한다. 가입(`/api/v1/auth/social-signups`)은 Google과 같다. 네이버가 꺼진 서버는 `/auth/callback?error=OAUTH_PROVIDER_NOT_CONFIGURED&provider=naver`로 돌려보낸다. 회사 초대 화면(`/auth/company/invitations`)도 같은 두 버튼(`SocialLoginButtons`)을 쓴다. `googleVerifiedEmail`, `GOOGLE_VERIFIED_EMAIL_REQUIRED`는 이름과 달리 네이버 이메일도 다루므로 화면에서는 "로그인 이메일"이라고 쓴다.
- `POST /api/v1/auth/token/refresh`: 일반 페이지의 session bootstrap에서만 사용한다. callback은 이 endpoint를 호출하지 않는다.
- `GET /api/v1/auth/social-signups/current?flowId=...`: `verifiedEmail`, `suggestedName`, `profileImageUrl`, `expiresAt`, 현재 필수 약관의 `code`·`version`·`title`을 조회한다. `expiresAt`은 현재 화면에 표시하지 않지만 DTO 계약으로 보존한다.
- `POST /api/v1/auth/social-signups?flowId=...`: 필수 `name`, 선택 `birthDate`·`mobilePhone`, `agreementAcceptances[{code,version}]`를 보내 Account·identity·agreement·BrowserSession을 생성한다.
- 모든 fetch는 Backend origin으로 직접 요청하며 `credentials: include`, `cache: no-store`를 사용한다. access token은 메모리에만 있고 URL·localStorage에 저장하지 않는다.

### 상태와 경계

- 일반 session refresh 소유자는 `AuthSessionProvider` 하나다. React 개발 모드의 중복 effect도 module-level bootstrap promise로 한 번만 실행한다.
- refresh, logout, social signup 완료, OAuth session completion의 실제 cookie mutation fetch는 `mate.browser-session-cookie-mutation` 동일 origin exclusive Web Lock 안에서 시작한다. 여러 탭이 동시에 요청해도 앞 응답의 `Set-Cookie` 반영 후 다음 요청이 시작된다. Web Locks 미지원 브라우저는 현재 탭 안에서 Promise queue로 직렬화하지만 탭 간 보호는 제공하지 못한다.
- `/auth/callback`과 `/auth/signup`은 일반 refresh bootstrap을 실행하지 않는다. callback은 completion 응답을, signup은 가입 완료 응답을 provider에 직접 반영한다.
- callback/signup은 단일 소문자 표준 UUID flowId가 없으면 API를 호출하지 않고 로그인 재시작을 안내한다. 중복 query도 거절한다.
- callback 완료 요청은 해당 component의 flowId별 Promise를 공유해 React Strict Mode의 중복 effect를 막는다. 다른 flow의 응답은 재사용하지 않는다. 완료 응답 유실·실패 시 일회용 요청을 다시 보내지 않고 Google 로그인부터 다시 시작한다.
- Origin 헤더와 HttpOnly 시도 쿠키는 브라우저가 전송한다. 프론트는 쿠키 원문을 읽거나 별도 가입 토큰을 만들지 않는다.
- OAuth/signup stable `error` query는 사용자용 문구로 제한해서 표시하며 provider 상세 오류를 그대로 노출하지 않는다.
- signup context loading·만료·재사용·조회 실패, 필수 이름·필수 약관 누락, submit 중복 방지와 실패 후 재시작 상태를 제공한다.
- 가입 완료 뒤 `바로 시작`만 `/bids`로 동작한다. `기존 회사 찾기`, `회사 등록`은 후속 회사 기능이므로 `준비 중` 상태로 비활성이고 가짜 route를 만들지 않는다.

### 환경과 남은 확인

- `NEXT_PUBLIC_MATE_API_BASE_URL`은 공개 Backend origin 설정이며 local 기본값은 `http://localhost:8080`이다. secret을 넣지 않는다.
- MAT-234 Backend의 필수 returnOrigin·flowId와 시도 쿠키 재사용 계약을 반영했다. 새 Backend가 실행되는 환경에서 실제 Google 왕복을 검증해야 한다. 예전 flowId 없는 callback과 호환하지 않는다.
- 개발 실행은 docs/local-https.md의 같은 HTTPS 사이트 구성을 사용한다. Backend CORS와 허용 복귀 origin에는 프론트의 정확한 origin이 있어야 한다.

### Focused test

- `pnpm test`: Web Lock 경로와 미지원 fallback에서 동시 두 session mutation의 critical section 최대 동시 실행 수가 모두 1인지 검증한다.
- `pnpm test`: 실제 refresh/logout/signup completion/OAuth completion 네 API가 공통 lock을 획득하고, signup과 OAuth completion의 동시 fetch가 직렬화되는지 검증한다.
- `pnpm test`: callback과 signup route가 일반 refresh bootstrap 대상이 아님을 검증한다.
- `pnpm test`: 내부 `returnTo`의 query/hash 보존과 외부 URL, protocol-relative URL, backslash, control character 거부를 검증한다.

### 2026-09-28 MAT-234 연동 확인

- 로그인 시작 returnOrigin, 완료·가입 조회·가입 완료 flowId, credentials 전송을 반영했다.
- 관련 Node/React 테스트 17건, TypeScript noEmit, 변경 파일 ESLint와 diff 검사 통과.
- 로컬 HTTPS 브라우저에서 로그인 화면과 flowId 누락 callback/signup의 재시작 안내를 확인했다.
- 실제 로그인 버튼 실행은 flowId 없는 `/auth/callback?returnTo=/bids`로 돌아와 새 계약과 맞지 않았다.
  문서상 개발 API의 공개 명세·쿠키 없는 검증 요청은 403이므로 배포 버전을 확정하지 않았다.
- 최신 Backend 실행 대상 확인 전까지 실제 Google 왕복과 로그인·신규 가입 성공은 미검증이다.
  Backend 배포·DB 마이그레이션·환경 파일 변경은 하지 않았다.

## 사용자 알림 실시간 재동기화 (MAT-180)

### route와 Backend 계약

- 전역 `NotificationRealtimeProvider`는 인증된 계정에만 `ws(s)://<backend>/ws/v1/notifications`로 native WebSocket/STOMP 연결을 연다.
- access token은 URL·query·WebSocket handshake header가 아니라 STOMP `CONNECT`의 단일 `Authorization: Bearer ...` native header로 보낸다.
- 연결 뒤 `/user/queue/notification-changes`만 구독하고 `{ "type": "NOTIFICATION_CHANGED" }`를 받으면 `GET /api/v1/me/notifications/unread-count`와 현재 알림 페이지의 목록 REST를 다시 조회한다.
- `/alarms`는 `GET /api/v1/me/notifications?page=0&size=20&unreadOnly=false`, `PATCH /api/v1/me/notifications/{notificationId}/read`를 사용한다. 신호 payload를 알림 본문이나 미확인 수로 표시하지 않는다.

### 수명주기와 복구

- 최초 진입과 모든 STOMP 연결·재연결 직후 REST 원본을 다시 읽는다. 헤더의 종 아이콘은 정확한 unread-count 응답만 표시한다.
- 재연결은 1초부터 지수 증가해 최대 30초로 제한한다. 재연결 전 refresh cookie로 access token을 갱신하고 일시 실패하면 마지막 token으로 시도한 뒤 다음 retry에서 다시 수렴한다.
- 같은 tick의 중복 신호는 REST 한 회차로 합치고, 조회 중 도착한 신호는 trailing 한 회차만 추가한다.
- WebSocket·unread-count 실패는 기존 `/alarms` REST 화면을 지우거나 차단하지 않는다.
- 로그아웃·계정 전환 때 이전 STOMP socket, subscription, heartbeat와 reconnect timer를 폐기한다. 진행 중이던 이전 계정 목록 응답도 revision으로 무효화한다.

### 검증

- notification client·STOMP config·resync coordinator 단위 테스트가 endpoint, CONNECT header, 고정 destination, malformed signal 격리, bounded exponential retry와 coalescing을 확인한다.
- React integration test가 로그인 Provider의 unread 동기화·token refresh·logout cleanup과 `/alarms`의 realtime revision 이후 REST 재조회를 확인한다.
- 실제 Backend E2E는 로그인 session으로 STOMP 구독 후 DB 알림 생성·읽음 전이에 따라 헤더 count와 `/alarms` 목록이 REST 원본으로 갱신되는지 확인한다.

## 회사 온보딩·팀 권한 참고 화면

### 화면 route

- `/auth/company`: 가입 완료 후 회사 찾기, 신규 등록, 입찰공고 둘러보기를 선택한다.
- `/auth/company/find`: 회사 검색·소속 신청 계약이 아직 없어 입력 UI와 신규 등록 분기만 제공한다.
- `/auth/company/register`: 사업자등록증명 인증 등록과 사업자번호 미인증 조회를 구분한다.
- `/auth/company/register/document`: 실제 회사 문서 upload session, presigned object PUT, upload completion, 처리 상태 polling, 등록 proposal 조회를 연결한다.
- `/auth/company/register/business-number`: 실제 번호-only connection 생성과 3-step enrichment polling을 연결한다.
- `/my/team`: 팀원 목록 API 준비 전 UX 미리보기다.
- `/my/team/members/[membershipId]`: 실제 권한 정의·직급 목록으로 편집 UX를 검증하지만 팀원 변경 API가 없어 저장하지 않는다.
- `/my/team/positions`: 실제 회사 직급 목록·추가·이름 변경·삭제 API를 연결한다.

### 실제 Backend API

- `POST /api/v1/company-documents` → 응답의 presigned URL로 직접 PUT → `POST /api/v1/company-documents/{documentId}/versions/{versionId}/upload-completions` 순서로 업로드한다.
- 재업로드는 최초 생성 API를 반복하지 않고 `POST /api/v1/company-documents/{documentId}/versions`로 replacement version을 만든 뒤 같은 PUT·완료 순서를 수행한다.
- `GET /api/v1/company-documents/{documentId}`를 1초 간격으로 polling하며 OCR·검증 진행, 재업로드 필요, 일시 실패, 회사 확인 상태를 분기한다.
- `POST /api/v1/company-documents/{documentId}/versions/{versionId}/ocr-attempts`와 `/verification-attempts`는 Backend가 `canRetry=true`로 반환한 경우에만 노출한다.
- `GET /api/v1/company-registration-proposals/{proposalId}`로 사용자 확인용 회사명·대표자·사업자번호·개업일·주소·전화·주력업종을 조회한다.
- 유효한 사업자등록번호 열 자리를 입력하면 `POST /api/v1/account-business-connections`로 조회를 시작한다. `GET /api/v1/account-business-connections/current`로 진행 상태와 결과를 확인한다.
- 번호를 지울 때는 화면에서 확인한 연결 ID로 `DELETE /api/v1/account-business-connections/{connectionId}`를 요청한다. 다른 탭에서 연결을 바꿔 `409 ACCOUNT_BUSINESS_CONNECTION_CONFLICT`가 반환되면 현재 연결을 다시 조회해 표시한다. 새 연결을 자동으로 해제하지 않는다.
- `GET /api/v1/company-permission-definitions`의 `categories[].permissions[]`와 `presets[]`를 권한 이름·설명·최소 집합의 단일 원천으로 사용한다.
- `GET/POST /api/v1/companies/{companyId}/positions`, `PATCH/DELETE /api/v1/companies/{companyId}/positions/{positionId}`로 회사 직급을 관리한다. 이름 변경·삭제에는 화면이 보유한 최신 `expectedVersion`을 전송하고 성공 응답의 새 version을 반영한다.
- 보호 API는 메모리의 access token을 `Authorization: Bearer`로 전달한다. presigned object PUT에는 Mate cookie나 access token을 보내지 않는다.

### 상태와 의도적인 비활성 경계

- 업로드 안내는 발급기관을 제한하지 않고 정확한 `사업자등록증명`, 30일 이내 발급을 요구한다. `사업자등록증`은 허용 문서로 안내하지 않는다.
- MAT-141이 추가할 정확한 문서 종류와 발급일은 현재 DTO의 optional 확장 경계에만 정의했다. Backend가 실제 반환하기 전에는 성공 판단에 사용하지 않는다.
- verified proposal 확인 뒤 최종 등록은 MAT-144의 `representative`·`positionName` 계약이 적용되기 전까지 비활성이다. 사용자 선택을 버리고 기존 API를 호출하지 않는다.
- 번호 조회 응답의 `businessStatus`가 `CLOSED`이거나 `POST /api/v1/unverified-company-registrations`가 `409 COMPANY_REGISTRATION_BUSINESS_CLOSED`를 반환하면 폐업을 안내한다. 사용자가 다른 번호로 찾기를 선택하면 해당 연결 ID를 지우고 다음 번호를 새 요청 키로 조회한다. `ACTIVE`, `SUSPENDED`, `null`에는 기존 등록 절차를 적용한다.
- 연결 생성 시 `COMPANY_ALREADY_VERIFIED` 또는 등록 시 `COMPANY_ALREADY_EXISTS`가 반환되면 `GET /api/v1/companies/search`에 열 자리 번호를 전달한다. 번호가 일치하는 `VERIFIED` 회사의 `GET /api/v1/companies/{companyId}/membership-application-context`에서 회사와 신청 가능 상태(`AVAILABLE`)를 확인한 뒤에만 소속 신청을 연다. 대표자명은 가려서 표시하고 제공되지 않은 전화번호나 개업일은 `-`로 둔다. 신청서의 마지막 단계에서만 `POST /api/v1/company-membership-requests`를 보낸다. 문의는 기존 `/qna`로 연결한다.
- 기존 회사 검색·소속 신청, 팀원 초대·목록·변경, 승인·알림 API는 추측하지 않는다.
- 팀원 목록 fixture만 `src/features/team-preview/preview-contract.ts`에 격리한다. 권한 정의와 직급은 `src/data/company-team`의 실제 HTTP client를 사용하고, 팀원 초대와 저장은 endpoint가 생길 때까지 구현하지 않는다.
- 문서 생성 POST를 보내기 전에 탭 범위 `sessionStorage`에 현재 account ID가 귀속된 `PENDING` intent를 기록한다. 최초 생성은 멱등 key와 업로드 metadata의 SHA-256 digest만, 교체 생성은 document UUID·교체 기준 version UUID·멱등 key·digest만 보존한다. 응답이 유실되면 같은 파일의 digest를 확인하고 같은 멱등 key·URL·body로 정확히 replay한 뒤, 응답을 받았을 때만 document/version UUID를 가진 `RESOLVED` session으로 승격한다. 로그인 계정이 바뀌면 다른 계정의 상태는 즉시 제거한다. 파일명 원문·추출값·presigned URL·access token은 저장하지 않는다. 공유 PC 영구 저장을 피하고 다른 탭의 별도 온보딩 흐름과 섞이지 않게 하려는 선택이다.
- pending 복구 상태는 GET 실패나 파일 digest 불일치만으로 삭제하지 않는다. 현재 Backend에는 commit 여부와 document/version을 별도로 확정할 API가 없으므로 새 요청 시작을 지원하지 않으며, 같은 파일로 같은 멱등 요청을 다시 확인하거나 나중에 재시도할 수 있다.
- 문서 생성 POST가 4xx로 확실히 거절되면 pending을 지우고 보내기 전 상태로 돌아가 파일을 다시 고르게 한다. 415·413은 파일 형식·크기 안내를 띄운다. 결과를 모르는 실패(네트워크·408·5xx)와 401·409는 pending을 유지한다. 401은 요청 중 로그인이 바뀌면 서버 저장 여부와 관계없이 `authenticatedFetch`가 만들기 때문이다. 이미 결과를 모르던 요청을 다시 보낸 경우에는 파일 정보가 거절된 400·413·415·422일 때만 지운다. `.jfif`처럼 확장자만 다른 JPEG은 `companyDocumentFilename`이 서버가 받는 `.jpg`로 바꿔 보낸다.
- account 귀속 pending 상태가 있으면 등록 방식 선택과 사업자번호 등록 route는 children을 mount하지 않고 문서 복구 route로 이동한다. 따라서 사업자번호 API도 시작되지 않는다. 문서 복구 화면의 뒤로가기도 pending 동안 숨긴다. resolved 또는 상태 없음일 때만 기존 탐색을 허용한다.
- 문서·번호 polling의 일시적인 GET 실패는 식별자를 버리지 않고 화면에서 다시 조회할 수 있다. 번호-only run의 취소·identity 불일치는 성공 확인 화면과 분리하고, 일부 source의 `NO_DATA`·영구 실패는 부분 결과임을 표시한다.

### 권한·직급 UX 규칙

- Figma의 `12_mypage` Section은 수정하지 않는다. 기존 마이페이지의 헤더·좌측 메뉴·여백·표·팝업 표현을 참고 구현에 재사용하고, Figma에 없는 팀원 관리 화면만 같은 디자인 언어로 추가한다.
- permission category, leaf 이름·설명과 preset은 Backend 권한 정의 응답 순서 그대로 표시한다.
- VIEWER/AGENT/ADMIN은 선택 시작용 preset이며 실제 표시 등급은 현재 leaf 집합으로 다시 계산한다.
- VIEWER 최소 권한은 해제하지 못하고 추가 leaf를 체크할 수 있다. AGENT 최소 집합을 모두 포함하면 대리인, 전체 leaf를 포함하면 관리자로 표시한다.
- 대표자는 `대표자` system position과 전체 ADMIN permission이 고정되어 직급과 leaf를 편집할 수 없다.
- 직급 이름 변경은 같은 ID를 쓰는 회사 구성원 전체에 반영된다는 문구를 제공한다. 대표자 직급과 사용 중인 일반 직급은 삭제할 수 없다.
- 시스템 직급 잠금은 표시 이름을 비교하지 않고 Backend의 `type=REPRESENTATIVE` 또는 `system=true` 계약으로 판단한다.

### 검증

- `pnpm test`: 최초 문서 create → presigned PUT → complete와 replacement version → PUT → complete의 실제 fetch 순서, presigned PUT의 `credentials: omit`, POST 응답 유실 뒤 동일 멱등 key replay, Backend와 같은 사업자번호 checksum을 검증한다.
- jsdom + 기존 Vite/React DOM integration test는 실제 pending guard·사업자번호 access·뒤로가기·page wrapper를 렌더링한다. pending initial/replacement에서 사업자번호 fetch가 시작되지 않는지, same-tab 상태 event 직후 child/link가 닫히고 resolved/clear에서 다시 열리는지, account/path 전환 첫 render에 이전 ALLOW가 노출되지 않는지를 검증한다.
- `pnpm test`: 탭 새로고침용 문서 식별자 저장 범위, 번호-only current restore → clear 순서, OCR 상태·terminal/partial 보강 결과, 사업자번호 정규화, permission threshold 기반 역할 계산을 검증한다.
- `pnpm test`: 권한·직급 client의 실제 path/method/body/version query와 직급 생성 → 이름 변경(version 2) → 삭제(expectedVersion 2), Backend 권한 category·leaf·description 렌더링, 대표자 system 직급 잠금을 검증한다.
- `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm build`: 새 route와 client/server component 경계를 검증한다.

## 사용자 공고 목록 (MAT-151/MAT-152)

### 화면 route와 실제 Backend API

- `/bids`는 `ALL`, `CLOSING_SOON`, `RESULT` 세 목록을 제공한다. 목록 종류, 검색어, page, size, sort와 사용자가 URL에서 직접 바꾼 필터는 query string에 남아 새로고침·뒤로가기·상세 복귀 때 복원된다.
- 공개 목록은 `GET /api/v1/bid-notices`를 호출한다. `ALL`은 기본적으로 `sort`를 생략해 나라장터 공고 게시일 최신순으로 조회한다. 마감일순을 명시한 경우에만 `bidCloseAt,asc`를 보낸다. `CLOSING_SOON`은 `bidCloseAt,asc`, `RESULT`는 `openAt,desc`를 보낸다.
- 지역 선택지는 `GET /api/v1/regions`, 업종 검색은 `GET /api/v1/industries?keyword=...`를 사용한다. 화면은 이름을 query 값으로 추측하지 않고 Backend code를 그대로 보낸다.
- 로그인한 사용자의 필터는 `GET/PUT /api/v1/bid-notice-filters/current`, `POST /api/v1/bid-notice-filters/current/reset`, `POST /api/v1/bid-notice-filters/current/import-company`로 조회·저장·초기화·회사 정보 가져오기를 수행한다. 이 네 API만 access token을 사용하며 공개 목록 실패와 분리한다.

### 필터와 요청 흐름

1. 화면은 URL에서 명시된 필드와 단순 화면 상태를 먼저 읽는다. 개인 필터 조회가 끝나기 전에는 이를 회사 기본값이나 빈 값으로 임의 확정하지 않는다.
2. 인증 사용자라면 Backend snapshot을 조회한다. 저장값이 있으면 `SAVED`, 저장값은 없지만 회사가 있으면 `COMPANY_DEFAULT`, 둘 다 없으면 `EMPTY_DEFAULT`로 구분된 값을 받는다.
3. 실제 목록 요청값은 URL에 명시된 필드가 snapshot의 같은 필드만 덮어쓰는 방식으로 만든다. 그래서 회사 정보는 바뀌지 않고, 사용자가 목록에서 바꾼 개인 조건만 우선한다.
4. `초기화`는 명시적인 빈 개인 필터를 저장하고 검색어도 함께 비운다. `회사 정보로 필터 만들기`는 현재 회사의 지역·업종·금액을 새 개인 snapshot으로 복사한다. 실패하면 화면과 URL을 성공 상태로 바꾸지 않는다.
5. 변경 요청에는 최신 version을 보내며 `409`가 오면 사용자가 편집 중인 draft를 보존한 채 최신 snapshot을 다시 읽는다. 요청 중 탭·검색·page가 바뀌어도 완료 시점의 최신 URL 상태를 보존한다.

### 표시 행과 상태 처리

- Backend가 이미 공고를 표시 행으로 펼쳐 반환하므로 Web은 분류를 다시 만들지 않는다. 분류가 0개면 `NOTICE` 한 행, 1개면 분류 접미사 없는 한 행, 2개 이상이면 Backend의 행마다 `[1분류]`, `[2분류]`, `[10분류]` 같은 제목과 `bidClsfcNo` 상세 링크를 사용한다.
- 금액 조건과 page의 `totalElements`는 공고 수가 아니라 Backend 표시 행 기준이다. Web은 기초금액·낙찰금액·낙찰률을 계산하지 않고 각 행의 nullable 원본 값을 그대로 표시한다.
- 이전에 정상 확정된 지역·업종 값이 있으면 그 값을 유지한다. 현재 보강 작업이 진행 중이면 `갱신 중`, 실패·부분 실패면 `확인 필요`를 함께 표시해 기존 값과 현재 수집 상태 중 하나를 숨기지 않는다.
- 개인 필터 조회가 실패해도 공개 목록은 계속 볼 수 있고 별도 재시도 버튼을 제공한다. 늦게 끝난 과거 목록·필터 응답은 revision과 abort 경계로 최신 화면을 덮지 못한다.

### 검증과 의도적인 범위

- mapper와 query 검증은 잘못된 enum, view와 맞지 않는 sort, 0/1/2+ 분류 identity, nullable 결과를 실제 Backend 계약대로 거절하거나 변환하는지 확인한다.
- controller 검증은 URL 우선순위, 명시적 빈 값, 저장/import/reset의 version 충돌, session 갱신과 요청 경합, 상세 `returnTo` 복원을 확인한다.
- 화면 검증은 세 목록 표, Figma 금액 구간과 직접 입력, loading·empty·부분 수집·오류·재시도를 확인한다.
- 추천 점수 표시, 모바일 전용 레이아웃, Admin과 제품 `mate-frontend` 변경은 이 참고 구현에 포함하지 않는다.

## 사용자 공고 상세 (MAT-155)

### 화면 route와 분류 진입

- `/bids/{bidNoticeId}`는 공개 상세 API를 사용한다. 목록에서 전달한 `returnTo`는 `/bids` 내부 경로만 허용하며 검색·정렬 query를 보존한다.
- 공사와 분류가 없는 물품·용역은 공고 단위 상세를 바로 표시한다. 실제 분류가 하나면 해당 `bidClsfcNo`로 자동 이동하되 제목에 분류 접미사를 붙이지 않는다.
- 실제 분류가 둘 이상인데 `bidClsfcNo`가 없으면 상세값을 임의로 합치지 않고 분류 선택 화면을 먼저 표시한다. 선택 후에는 제목에 `[N분류]`를 붙이고 해당 분류의 기초금액·물품·개찰 결과를 조회한다.

### 실제 Backend API

- `GET /api/v1/bid-notices/{id}?bidClsfcNo=...`: 기본정보, 금액, 입찰 절차, 발주기관, 구조화된 참여 조건과 분류 catalog를 조회한다.
- `GET /api/v1/bid-notices/{id}/purchase-items?bidClsfcNo=...`: 물품·용역의 선택 분류 품목을 조회한다.
- `GET /api/v1/bid-notices/{id}/construction-capability-limits`: 공사 공고의 시공능력평가금액 제한을 조회한다.
- `GET /api/v1/bid-notices/{id}/base-amounts?bidClsfcNo=...`: 선택 분류 또는 공고 단위 기초금액 상세를 조회한다. 용역·물품은 상세 응답의 `amount.basePrice`가 늘 `null`이므로, `baseAmountPublicationStatus`가 `PUBLISHED`면 위쪽 기초금액 카드도 이 응답에서 고른 분류의 `baseAmount`를 쓴다. 분류를 하나로 정할 수 없으면 금액 대신 세부정보를 보라고 안내한다.
- `GET /api/v1/bid-notices/{id}/bid-results?bidClsfcNo=...`: 선택 분류의 개찰·낙찰 결과를 조회한다. 2026-12-30부터 상세에서는 개찰 분석 카드와 개찰 완료 판단에만 쓰고, `ResultCard`(개찰·낙찰 결과 카드)는 화면에 넣지 않은 채 남겨 둔다.
- `GET /api/v1/bid-notices/{id}/attachments`: 첨부 목록과 미리보기 종류를 조회한다. `PDF`, `IMAGE`, `HWPX`, `SPREADSHEET`는 `/attachments/{attachmentId}/content?disposition=inline`, 모든 파일은 `disposition=attachment`를 사용한다.
- `GET /api/v1/bid-notices/{id}/related-notices?bidClsfcNo=...&page=0&size=3`: 취소되지 않은 공고의 같은 업종·품목 최근공고를 조회하며 내부 유사도 점수는 표시하지 않는다.

### 표시 상태와 책임 경계

- Server Page는 숫자 ID·안전한 `returnTo`를 확인하고 공개 상세를 먼저 조회한 뒤 0/1/2+ 분류 진입만 결정한다.
- 상세 본문은 Backend DTO를 표시 규칙으로 변환한다. 긴 자연어 자격사항은 표시하지 않고 참가 지역, 업종·대체 허용 업종, 시공능력 제한, PQ·현장설명·내역입찰·실적경쟁·제조제한·상호시장 진출처럼 구조화된 조건만 표시한다.
- 품목·기초금액·결과·첨부·관련공고는 서로 독립적으로 조회한다. 한 section이 실패해도 나머지 상세는 유지하고 해당 section만 다시 시도한다.
- 이전 정상값이 있으면 값을 유지하면서 `갱신 중` 또는 `확인 필요`를 함께 표시한다. 값이 없을 때는 미수집·처리 중을 `확인 중`, 원문 미제공을 `미공개`, 실패·불완전 입력을 `확인 필요`로 구분한다.

### 실제 E2E 확인

- 실제 나라장터 수집 데이터의 0분류 공고는 공고 단위 상세 한 건으로 표시됐다.
- 실제 1분류 공고는 `bidClsfcNo=1`로 자동 진입했고 제목에 `[1분류]`가 붙지 않았다.
- 실제 4분류 공고 `R26BK01650307`은 선택 전 1·2·3·4분류를 표시했다. 2분류 선택 시 URL과 제목에 분류 identity가 유지되고 여자학생복 품목이, 1분류에서는 남자학생복 품목이 조회됐다.
- 실제 목록에서 상세로 이동한 뒤 `returnTo`로 검색어와 정렬이 복원됐다.
- 실제 HWPX·XLSX·PDF 첨부의 inline endpoint가 각각 올바른 Content-Type과 `200`을 반환했으며 브라우저 console warning/error는 없었다.

### 의도적으로 제외한 범위

- 공고문 자연어 자격사항 분석, 추천 점수 노출, 입찰 참여 mutation, 제품 `mate-frontend` 변경은 포함하지 않는다.

## MAT-215: 회사 합치기 제안과 응답

- `/my/company-merge/{caseId}?companyId={recipientCompanyId}`는 인증된 계정으로 해당 회사의 case detail을 조회한다. 알림의 서버 `title`/`body` snapshot을 보존하며, merge type의 case ID와 `resourceId`가 일치하는 내부 `actionPath`를 상세 링크로 제공한다. 실제 조회·변경 권한은 Backend가 검증한다.
- 인증 회사는 `POST /api/v1/companies/{companyId}/merge-cases/{caseId}/proposals`에 `{expectedRevision,message}`를 전송한다. source는 `/proposal-responses`에 `{expectedRevision,decision,reason}`을 전송한다. `decision`은 `ACCEPT`/`DECLINE`이며 거절 사유는 필수 500자, 제안 메시지는 선택 1000자이다.
- `proposal.proposedAt`/`responseDueAt`, `proposalResponse`, `reviewOpening`, `rejectionOrigin`과 nullable action capability를 그대로 사용한다. `reviewOpening`이 있으면 source 신청·수락·7일 무응답·기존 동일 회사 ID 검토·운영 재검토를 구분한다. `reviewRequested`는 실제 source 요청 사실로 남는다. `reviewOpening` 필드가 누락된 구 Backend만 기존 `reviewRequested`를 검토 개시 fallback으로 사용한다.
- target의 검토 개시 전에는 요약·제안만 표시하고 직급/권한 dependency API를 호출하지 않는다. 서버가 검토 개시를 반환한 뒤 구성원 검토 화면과 dependencies를 연다. 7일 무응답은 검토만 시작하며 구성원·권한·설정 자동 이전을 의미하지 않는다.
- 거절 사유와 서버의 3일 이의제기 기한, 이의제기 접수 후 정리 보류, 정리 진행/완료 상태를 표시한다. 과거 DECLINE 기록은 이의제기 이후에도 남고 응답 버튼은 닫힌다.
- 등록 충돌의 optional `reuseMode=PROPOSE_MERGE`는 별도 인증 회사 생성과 합치기 제안으로, `VERIFY_CURRENT_COMPANY`는 현재 회사 ID·구성원 유지로 안내한다. 해당 필드가 없는 구 Backend의 선택 문구는 보존한다. 외부 등록 결과는 자동 승계를 약속하지 않는다.
- 브라우저 시계나 timer로 상태를 전환하지 않는다. `최신 상태 새로고침`과 mutation 결과가 서버 상태를 갱신한다. 동기 mutation lock으로 중복 제출을 막으며 403/409는 재조회한다. 재조회 실패 시 stale action을 숨기고 재시도를 제공한다.
- 검증: client contract tests, jsdom+React 실제 merge components/client의 capability·응답·거절 사유·legacy fallback·timeout 새로고침·dependency 최초 조회·revision conflict·중복 제출·권한 회수·재시도 분기. 테스트에서는 HTTP fetch와 인증 access wrapper를 격리하며 production client에 mock 경로나 성공 우회는 없다. 실제 Backend의 권한·transaction·scheduler 실행, 로그인 및 알림→상세 실제 브라우저 동선은 Backend와 연결한 별도 E2E에서 확인해야 한다.

## MAT-214: 기존 구성원 변경과 본인 동의

- `/my/team/members/{membershipId}`의 팀원 상세는 조회 응답의 `profileImageUrl`을 그대로 표시한다. 나와 조회한 팀원의 `accountId`가 같을 때만 ‘사진 바꾸기’를 제공한다. 계정 사진 변경은 회사 프로필이나 직급·권한 편집에 영향을 주지 않는다.
- 본인 사진은 5MB 이하 JPG·PNG를 고르면 즉시 저장한다. `POST /api/v1/me/profile-photo/upload-sessions`에 `{contentType,sizeBytes,sha256}`을 보내고 `upload.url`에 인증 쿠키 없이 지정된 헤더와 파일을 PUT한 뒤, `PUT /api/v1/me/profile-photo`에 `{uploadId}`를 보낸다. 확정한 `profileImageUrl`로만 사진을 교체하고 서명 주소는 별도로 저장하지 않는다. 실패하면 기존 사진을 유지하고 같은 파일을 다시 선택할 수 있다.
- `/my/team/members/{membershipId}`는 팀원 조회의 `canChange*`, `canRequest*`, `canSelfDemote`, `canAppointSelfRepresentative`를 사용한다. Backend가 반환한 직급과 권한 정의를 편집하며, 기존 `CompanyPermissionSelector`의 선택적 exact-set 모드로 최소 VIEWER 권한을 강제하지 않는다. 초대·소속 승인 화면의 기존 프리셋 최소 권한 동작은 유지한다.
- 직급·권한·내보내기의 직접 경로는 기존 PATCH `/api/v1/company-memberships/{id}/position`, `/permissions`, DELETE `/api/v1/company-memberships/{id}?expectedVersion=...`를 사용한다. `CM008`은 아래 동의 요청으로 전환한다. 요청 경로의 `CMC007`은 단일 변경만 직접 경로로 전환한다. 직급과 권한을 함께 직접 변경하는 원자적 endpoint는 없으므로 combined `CMC007`은 각각 저장 안내를 표시하며 두 PATCH를 자동 실행하지 않는다.
- POST `/api/v1/company-memberships/{id}/change-requests`: `{requestKey,expectedMembershipVersion,kind}`에 POSITION은 `positionId`, PERMISSIONS는 최종 전체 `permissionCodes`, POSITION_AND_PERMISSIONS는 둘 다, REMOVE는 둘 다 생략한다. `CREATED`/`REUSED`의 request는 반환된 실제 상태와 고정 전후 snapshot을 표시한다. 재시도 중 이미 처리된 요청은 적용·거절·취소·무효 결과로 표시하며 대기라고 안내하지 않는다. `NO_CHANGE`는 membership만 있는 실제 무변경으로 표시하고 요청을 만들었다고 안내하지 않는다. 동의 대기 중 팀원 정보는 바꾸지 않는다.
- 대기 요청은 GET `/api/v1/companies/{companyId}/membership-change-requests?status=PENDING&membershipId=...`로 별도 조회한다. `CMC004`는 기존 요청의 명시 취소를 안내한다. 취소 뒤 최신 회원 정보를 다시 읽고 사용자가 새 제안을 만든다. 생성 당시 담당자와 현재 취소 가능 담당자는 다를 수 있다.
- `/my/team/change-requests`는 GET `/api/v1/me/membership-change-requests`의 본인 수신 이력과 회사 목록 endpoint를 구분하며 0 기반 pagination, 전체/상태 필터, loading/empty/forbidden/error/retry를 제공한다. 회사 목록의 행·권한은 서버 응답을 따른다.
- `/my/team/change-requests/{requestId}`는 **인증만 요구한다**. 회사 소속 guard를 사용하지 않아 내보내기 이후에도 원 대상 계정이 상세 GET `/api/v1/company-membership-change-requests/{id}`로 과거 결과를 읽을 수 있다. `PENDING/APPLIED/REJECTED/CANCELED/INVALIDATED`, 전후 직급·전체 권한, 발행/처리 시간과 무효 사유를 표시한다. 현재 정의에 없는 과거 권한은 원본 코드로 남긴다. 권한 이름 조회 실패는 원본 코드와 해당 조회만 재시도하는 부분 실패 상태로 표시한다.
- 상세의 `canAccept/canReject/canCancel/blockingReason`을 그대로 사용한다. 수락은 snapshot 확인 체크 후 POST `/{id}/decisions`에 `{requestKey,expectedRequestVersion,decision:"ACCEPT"}`를 보낸다. 거절은 REJECT, 담당자 취소는 POST `/{id}/cancellations`에 `{requestKey,expectedRequestVersion}`를 보낸다. `LAST_ADMIN_REQUIRED`는 수락을 막아도 거절 capability를 별도로 존중한다. `INVALIDATED`는 `processedAt`이 없어도 표시한다. 요청에 만료·자동 수락을 추가하지 않는다.
- 동일 화면에서 응답 유실·5xx 재시도는 UUID뿐 아니라 원래 version과 제안/결정을 유지하며 다른 변경을 잠근다. 동기 ref lock으로 연속 클릭의 중복 제출을 막는다. 확정된 충돌은 최신 상태를 다시 읽고 새로운 명시 시도를 기다린다. 상세 재조회가 실패하면 이전 capability를 제거한다. 화면을 닫고 다시 연 경우 목록/상세에서 서버 결과를 확인한다.
- 직접 적용과 APPLIED 이후 요청/활성 팀원을 재조회하고 `refreshAuthentication()`으로 현재 회사 context를 갱신한다. 소속이 남아 있으면 최신 회사 권한도 조회한다. REMOVE로 소속이 종료되면 개인 상태가 반영되고 상세 이력은 유지한다. 적용 성공 뒤 후속 갱신 실패는 성공을 뒤집거나 mutation을 재전송하지 않고 재조회 안내를 표시한다.
- 대표자 없는 회사의 본인 ADMIN 지정은 `canAppointSelfRepresentative`와 기존 position PATCH를 사용한다. 본인 대표자 사임은 일반 직급과 전체 ADMIN을 유지한 기존 `/self-demotion` POST를 사용한다. 비대표자 ADMIN의 권한 축소는 이 endpoint에서 `positionId`를 생략한다. 다른 팀원의 대표자 지정에는 대상자 동의와 ADMIN 전체 적용이 필요하며 기존 대표자의 추가 승인을 요구하지 않는다.
- `COMPANY_MEMBERSHIP_CHANGE_REQUEST_RECEIVED` 알림은 서버 snapshot 문구를 사용하고 `/my/team/change-requests/{id}`가 `resourceId`와 정확히 일치할 때만 링크를 만든다. 외부 URL, 임의 query, 불일치 ID를 허용하지 않는다.
- 구현 검증: `pnpm exec tsc --noEmit`, 변경 파일 ESLint, 기존 company-team React 통합 테스트, 새 `membership-change.test.mjs`/`membership-change-react.test.mjs`, 알림 링크 테스트 통과. 새 테스트는 `pnpm test`에 등록했다. 실제 Backend 브라우저 E2E와 독립 TEST/REVIEW 결과는 아래 최종 검증에 기록했다.
- MAT-214 독립 리뷰 보완: 일반 직급인 본인의 대표자 지정+권한 변경 결합은 지원 endpoint가 없어 HTTP 쓰기 전에 입력을 보존하고 안내한다. 기존 대표자의 일반 직급+권한 축소 결합과 단독 자기 지정/권한 축소는 유지한다. 생성 응답 재시도의 `REUSED`도 반환된 실제 요청 상태를 표시하며 APPLIED이면 팀원·회사 context를 재조회하고 상세 처리 내역 링크를 유지한다. 결정·취소 재시도 identity는 최신 조회 snapshot과 분리해 resource ID/key/version/action을 보존한다. mutation 전에 시작된 조회 응답을 무효화하고, 이후 snapshot 삭제나 빈 대기 목록에도 독립 재시도 버튼을 유지한다. 독립 회귀 테스트 16/16, 기존 관련 React 테스트 8/8, TypeScript·변경 파일 ESLint 통과.

- 최종 검증: 실제 Backend 브라우저 E2E 최초 9건과 리뷰 보완 회귀 4건 PASS, 독립 전체 테스트 211/211 및 focused 16/16 PASS, TypeScript·ESLint PASS. 독립 최종 리뷰 PASS, 미해결 지적 0건. 총괄의 저장된 권한/초안 구분 브라우저 점검도 PASS. 팀원 헤더의 현재 역할은 편집 중인 선택이 아닌 조회된 실제 `member.permissions`에서 계산한다.

## Figma 전체 카테고리 참고 화면 (2026-10-19)

### 실행과 화면 진입

- `pnpm dev:https` 실행 후 `https://local.mate-bid.com:3000/preview`에서 00~13 카테고리로 진입한다. 인증서와 origin 구성은 `docs/local-https.md`를 따른다. HTTP localhost의 다른 포트는 API의 CORS/쿠키 계약과 다르므로 실제 API 검증 주소로 사용하지 않는다.
- `/preview/**`는 로그인 없이 기획 화면의 정상·편집·모달·빈 상태를 조작하는 경로다. 하단에 `가상 데이터 · 실제 저장 없음`을 표시하며 회사 등록, 초대 메일, 회사 통합, 계정 탈퇴 등 실제 mutation을 호출하지 않는다. 새로고침하면 예시 상태가 초기화된다.
- `/preview/**`, `/my/preview`, `/fixtures/**`는 개발 서버(`next dev`)에만 있고 운영 빌드에서는 404다. 파일 이름을 `page.preview.tsx`, `route.preview.ts`로 끝내면 `next.config.ts`가 운영 빌드의 경로에서 뺀다. 목 화면이 쓰는 샘플 파일은 `public`이 아니라 `src/data/reference-preview/files`에 둔다.
- 각 카드의 `API 연결 화면`은 실제 인증 및 권한 guard와 기존 Backend client를 사용한다. 조회 실패 시 예시 데이터로 대체하지 않는다. FAQ는 정적 문구를 표시하고 소식은 공개 API에서 목록과 상세를 읽는다.
- 공통 마이페이지 틀, 회사 정보·실적 편집, 등록 단계, 공고 상세, 공고 알림, 설정, 서류 카드와 모달을 재사용한다. Backend가 제공하지 않는 값과 화면 동작은 아래 범위를 따른다.

| 카테고리 | 기획 확인 경로 | 실제 API 연결 및 상태 |
| --- | --- | --- |
| 00 메인 | `/preview/home` | `/`의 공개 공고 카드는 실제 목록 조회. CTA는 가입·공고 탐색으로 이동 |
| 01 입찰공고 리스트 | `/preview/bids` | `/bids`의 공개 목록·검색·필터·개인 필터 저장/import/reset 유지. 미리보기는 전체·마감·개찰·맞춤과 빈 검색 결과 제공 |
| 02 입찰공고 상세 | `/preview/bids/1` | `/bids/{id}` 기본/분류/품목/금액/결과/첨부/관련공고 조회 유지. 참여업체 페이지, 순위, 낙찰업체 상세와 개인 공고 알림 연결. 정정 비교·자연어 자격 예시는 미리보기에서 제공 |
| 03 나의 회사 등록 | `/preview/auth/company` | 번호 조회·서류 업로드/OCR·회사 등록·소속 신청 유지. 직접 입력한 실적·인증의 등록 후 저장 연결 추가. 미리보기 상단에서 실패·거절·초대·처리 중 상태 선택 가능 |
| 04 회사 정보·최근 업데이트 | `/preview/my`, `/preview/my/company/edit` | `/my`, `/my/company`, `/my/company/edit`: 기본/시공능력/인증/선호금액 조회, 연락처·실적·인증·선호금액 저장, 최신정보 수집 및 변경 제안 수락/거절 |
| 05 서류함 | `/preview/my/documents` | `/my/documents`: 카드 목록, 상세/버전, 원본 보기·다운로드·교체·삭제 연결. 10월21일 실제 컴포넌트+목 응답의 PDF 저장·원본 해시 일치와 교체/삭제 실패 재시도 확인. 독립 신규 서류 추가와 문서명 변경은 미리보기만 저장. 실제 서버 저장소 E2E는 별도 미검증 |
| 06 함께하는 팀원 | `/preview/my/team` | `/my/team`: 실제 팀원·초대·합류 신청·직급·권한 및 동의 요청 계약 유지. 미리보기에서 초대 대기/재전송/취소·팀원 편집·신청 승인/거절 제공 |
| 07 나의 회사 통합 | `/preview/my/company-merge` | 기존 merge case API와 3단계 검토 유지. 실제 요청/대기·문의·검토창 보정. 승인/거절 실패 시 창과 입력을 유지하고 성공 후 닫음. 대표자→팀원 변경은 직급 선택 후 승인. 33개 관련 테스트 통과, 수정 후 브라우저 재촬영 대기. 요청 취소 API는 없음 |
| 08 공고 알림 | `/preview/my/alerts` | `/my/alerts`: 분류별 목록, 개별 등록/해제, 편집 모드의 선택 해제·전체 해제(일괄 해제 API 한 번). 전체 탭은 일반·정정·마감·개찰 완료·취소 다섯 분류를 합쳐 중복 제거하고, 해제 뒤 배지는 응답 counts로 바로 바꾼다. 전체 탭에서 모두 불러온 1,000건 이내 목록은 해제 버튼으로 선택한 번호만 보낸다. 분류 탭이나 나머지 목록은 계정 전체 해제를 따로 제공한다. 갱신 안내와 변경 제안 안내에는 모두 회사 정보 조회 권한이 필요하다. 갱신 요청 권한이 있으면 연중 회사 기본 정보와 실적을 조회한다. 인증된 회사에 실적이 한 건 이상 있고 모든 실적의 평가연도가 응답 시점의 서울 기준 올해보다 이전이면 갱신을 먼저 안내한다. 변경 제안 검토 권한이 있으면 연중 제안을 조회한다. 실적 조회 실패 등으로 갱신 안내가 없을 때는 검토 대기 중인 제안이 있으면 변경 제안을 안내한다. 일반 미리보기의 상세와 목록은 같은 상태를 쓰고 시안별 미리보기는 각 화면의 예시로 시작한다. |
| 09 설정과 관리 | `/preview/my/settings` | `/my/settings/**`: 기존 수신 이메일 인증, 맞춤 공고 이메일과 상세·야간 알림 GET/PATCH, 의견 접수, 실제 로그아웃과 회원 탈퇴 연결. 정책 예시는 미리보기 또는 명시적 미연결 안내 |
| 10 알림 | `/preview/alarms` | `/alarms`: 실제 목록/읽음/미읽음 수/실시간 갱신 유지. 헤더 최근 알림 팝오버와 공고 알림 내부 이동 추가. 선택/계정 전체 삭제는 MAT-254 계약에 연결하고 격리 Backend 검증 완료. 공유 Backend 반영은 별도 |
| 11 자주 묻는 질문 | `/qna` | 질문 펼치기, 알림 설정 이동, 설정 화면과 같은 의견 접수 폼 |
| 12 메이트 소식 | `/news` | 공개 API로 전체·업데이트·공지사항 목록과 `/news/{articleId}` 상세를 조회한다. 실제 글과 미리보기 예시 모두 CommonMark로 제목·안내 상자·목록·링크를 표시한다. HTML 태그는 렌더링하지 않고 본문의 이미지에는 대체 텍스트를 표시한다. |
| 13 가입 | `/preview/auth/signup` | `/auth`의 기존 Google OAuth·callback·signup 계약 유지. 미리보기는 로그인→프로필/약관→회사 등록/둘러보기 및 초대 계정 불일치 상태 제공 |
| 약관·개인정보 처리방침 | 없음(실제 화면만) | `/legal/terms`, `/legal/privacy`: 로그인 없이 공개 API로 현재 약관의 제목·버전·전문을 조회 |

### 이번에 연결한 API와 사용 필드

- 회사 정보: `GET /api/v1/companies/{companyId}`, `/construction-capability-assessments`, `/public-certifications`, `/bid-notice-preferences`, `/profile-change-proposals?page=0&size=2`(마지막 페이지까지 조회). 대표 실적은 응답의 `representativeAssessmentId`를 사용하며 여러 업종 실적을 합산하지 않는다.
- 회사 편집: `PATCH /contact-information`, `PATCH /construction-capability-assessments/{assessmentId}`, `POST /construction-capability-assessments`, `PATCH /public-certifications/{type}`, `PATCH /bid-notice-preferences`. 실적과 인증은 최신 `expectedVersion`을 전송한다. 각 성공 응답의 version을 갱신하고 후속 실패는 부분 저장 사실을 표시한다. 409는 최신값 재조회 후 다시 확인하도록 안내한다.
- 최신 정보: `POST /profile-enrichment-runs` 및 `GET /profile-enrichment-runs/{runId}` polling. 변경 제안 `POST /profile-change-proposals/{proposalId}/decisions`는 항목의 `itemId`, `expectedVersion`, `ACCEPT/REJECT`를 전송하고 `conflictReason`이 있으면 성공으로 표시하지 않는다.
- 공고 알림: `GET /api/v1/me/bid-notice-alerts?category=GENERAL|CORRECTED|CLOSED|RESULT_COMPLETED|CANCELLED&page=0&size=20`, `GET/PUT/DELETE /api/v1/me/bid-notice-alerts/{bidNoticeId}`, `POST /api/v1/me/bid-notice-alert-releases`(`{"scope":"SELECTED","bidNoticeIds":[...]}` 1~1,000개 또는 `{"scope":"ALL"}`, 응답 `releasedCount`·`counts`). 날짜·분류·상태는 응답을 사용한다. 취소 건수는 `counts.cancelled`로 표시한다. 개찰 결과가 있는 취소 공고는 개찰 완료에만 포함된다. 목록 해제가 실패하면(400은 1,000개 초과 안내) 카드를 그대로 두고 확인 창에서 다시 시도한다.
- 수신 설정: `GET/PATCH /api/v1/me/matched-bid-notice-email-settings`의 `enabled`. 아직 조회하지 못한 상태에서는 저장할 수 없다. 기존 대체 이메일 OTP 계약은 유지한다.
- 서류: 목록/상세/버전 API와 `POST /api/v1/company-documents/{documentId}/versions/{versionId}/access-tickets`의 `PREVIEW`/`DOWNLOAD`, 기존 교체용 업로드 세션·전송·완료 API, `DELETE /api/v1/company-documents/{documentId}`를 사용한다. 교체 시 동일 업로드 시도 키와 완료된 단계를 보존한다.
- 서류 삭제 확인은 상세 응답의 `verificationEvidence`를 따른다. 최신 판본의 상태와 별개로 과거 판본이 인증 근거일 수 있다. 삭제 성공 응답의 `verificationRevoked`가 true일 때만 서류함에서 미인증 전환을 안내한다. 회사 정보는 다시 조회하며 미인증 상태에서도 기존 개업일을 표시한다. 기본 정보 수정은 기존대로 개업일을 null로 보내고 서버가 기존 날짜를 유지한다. 통합 검토 중(`COMPANY_MERGE_COMPANY_CHANGE_LOCKED`)과 사업자 인증 충돌(`C007`)이면 서류를 유지한다.
- PDF/이미지는 허용된 CORS 파일 응답을 읽는다. PDF는 지연 로딩되는 `pdfjs-dist`로 페이지 이동·확대/축소와 함께 canvas에 표시한다. API 서버의 iframe 제한을 바꾸지 않는다. blob URL과 PDF worker는 화면 종료 시 정리한다. HTML/SVG 등 허용하지 않은 형식은 실행하지 않는다.
- 최근 알림 팝오버는 `GET /api/v1/me/notifications`와 `PATCH /notifications/{id}/read`를 사용한다. 서버 actionPath는 내부 경로와 resource identity를 검증한 뒤 이동한다.

### 등록 중 직접 입력한 실적·인증 저장

1. 기존 회사 등록 요청에는 기존 DTO 필드만 보낸다. 직접 입력값을 등록 API의 알 수 없는 필드로 넣지 않는다.
2. 등록 성공에서 받은 `companyId`로 최신 시공능력과 인증을 읽고, 등록 중 선택한 업종의 대표/단일 실적을 찾아 변경한다. 생성 분기는 `industry.assessments.length === 0`을 전제로 하지만 현재 Backend는 기존 실적만 업종별로 묶어 반환하므로 이 분기에 필요한 빈 업종을 주지 않는다. 외부 실적 없는 신규 회사는 저장 오류가 남으며, 이후 인증 저장도 중단된다. 2026-10-19 감사에서 확인한 미완료 항목이다.
3. 입력하지 않은 `UNKNOWN`/null을 임의의 `false`로 바꾸지 않는다. 금액은 문자열로 전달하고 비교는 정규화하여 선행 0 때문에 같은 실적을 중복 생성하지 않는다.
4. 실적→인증 순으로 저장하며 완료 전에는 등록 완료 화면의 다음 이동 버튼을 노출하지 않는다. 일부 실패 시 회사 재등록 없이 최신값을 다시 읽고 남은 변경만 재시도한다. React StrictMode의 effect probe나 access token 갱신으로 같은 저장을 추가 실행하지 않는다.
5. 이 재시도 초안은 현재 화면 메모리에 있다. 브라우저 새로고침·이탈 이후까지 초안을 보관하는 영속 복구는 포함하지 않는다. 이미 저장된 회사/실적은 회사 정보 화면에서 확인할 수 있다.

### 약관과 개인정보 처리방침

- `/legal/terms`는 `TERMS_OF_SERVICE`, `/legal/privacy`는 `PRIVACY_POLICY`를 보여 준다. 그 밖의 이름은 404다. 서버에서 `GET /api/v1/agreement-terms`를 로그인 정보 없이 읽고 `code`가 맞는 항목의 `title`·`version`·`content`를 쓴다.
- `content`는 일반 텍스트다. HTML이나 Markdown으로 해석하지 않고 줄바꿈만 유지한다. `null`이면 전문 미제공을 알린다. 조회가 실패하거나 해당 약관이 응답에 없으면 다시 시도 버튼을 보여 준다.
- 홈 맨 아래와 설정의 "서비스 이용안내" 창에서 연결한다. 개인정보처리방침 링크만 굵게 한다. `/preview/**`에서는 기존 링크와 창을 그대로 둔다.

### 의견 보내기

- `/my/settings`와 `/qna`에서 로그인한 계정으로 `POST /api/v1/feedback`을 호출한다. `message`는 앞뒤 공백을 제외한 유니코드 코드 포인트 1~2,000자다.
- HTTP 201과 `isSuccess: true`를 함께 확인해야 초안을 비운다. 응답이 불확실하면 초안을 유지하고, 같은 내용으로 재시도할 때 같은 `Idempotency-Key`를 사용한다. 계정이 바뀌면 초안을 지운다.
- 정적 미리보기에서는 입력만 가능하다. `/preview/live`는 메모리에서 응답을 재현하며 실제 서버에 전송하지 않는다.

### 알림 설정

- `/my/settings/notifications`는 `GET /api/v1/me/notification-settings`로 상세·야간 설정을 함께 읽는다. 같은 경로에 바꾼 항목만 `PATCH`하고 응답의 `detailAlertsEnabled`와 `nightAlertsEnabled`를 적용한다. 저장 결과가 불분명하면 다시 조회한다.
- 맞춤 공고는 `/api/v1/me/matched-bid-notice-email-settings`의 `enabled`로 이메일 수신 여부를 정한다. 발송 예정 시각은 매일 한국 시간 오전 8시 30분이다. 맞춤 공고는 `changedAt`, 상세는 `detailAlertsChangedAt`, 야간은 `nightAlertsChangedAt`으로 각 항목의 마지막 변경 시각을 표시한다.
- 두 API 모두 응답에 담긴 시각만 한국 시간 `yyyy.MM.dd HH:mm:ss`로 표시한다. 이력을 알 수 없는 항목은 비워 둔다. 저장과 재조회가 모두 실패한 경우 해당 설정과 시각을 마지막으로 받은 값으로 유지하고 다시 읽을 때까지 해당 스위치를 잠근다.

### 회원 탈퇴

- 로그인한 회원이 `/my/settings/account`에서 안내에 동의하고 “확인했어요”를 정확히 입력한 뒤 탈퇴하기를 눌러야 `POST /api/v1/me/withdrawal`에 `acknowledged`와 `confirmation`을 보낸다. 취소·닫기·계속 이용하기와 정적 미리보기에서는 요청하지 않는다.
- 회사에 다른 팀원이 있는 마지막 관리자에게는 권한 인계를 안내한다. 소속 충돌, 통합 검토 잠금, 입력·인증 오류와 결과를 알 수 없는 실패를 구분한다.
- 서버가 HTTP 200과 `isSuccess: true`를 반환하면 해당 회원의 로그인 상태와 탭에 남은 본인 문서 등록 상태를 비운다. 서버에서 모든 세션을 폐기하므로 추가 로그아웃 요청은 보내지 않는다. 완료 안내를 닫으면 공개 홈으로 이동한다.

### Backend가 없는 동작의 처리

- 회사 사진, 업종/주소/설립 연월 편집 중 API 계약이 없는 항목은 실제 저장 성공으로 표시하지 않는다. 미리보기에서는 로컬 화면 상태에 반영한다.
- 회사 서류함의 독립 신규 추가·문서명 편집, 알림 삭제, 소식 게시물 관리는 실제 API를 임의 생성하지 않는다. 기획 UI는 미리보기에서 조작할 수 있다.
- 가입 기획의 추가 프로필 입력값을 현재 signup DTO에 임의 추가하지 않는다. 기존 OAuth와 초대 인계의 보안 경계를 유지한다.
- 실제 회사 등록·초대·통합·삭제·탈퇴를 화면 검증 목적으로 실행하지 않았다. 인증 계정의 실제 mutation E2E는 별도 검증이 필요하다.

### 검증 기록

- 전체 Node/React 테스트 226개 통과 (`--test-concurrency=4`). 기존 팀원 상세 테스트는 새 카드 레이아웃에 맞추되, 저장 전 역할 유지와 변경 후 최신 version으로 다음 요청을 보내는 검증을 유지했다.
- 등록 후 실적·인증 저장, 일부 실패 후 재시도, 대표 업종 식별, 선행 0, StrictMode 중복 저장 방지, 공고 알림 HTTP 계약 회귀 테스트를 추가했다.
- 14개 카테고리 주요 화면을 데스크톱 브라우저에서 열어 이미지 누락과 페이지 전체 가로 넘침을 확인했다. 검색 빈 결과→초기화, 공고 알림, 개찰 업체 상세, 가입→회사 등록→직접 실적 42억 반영, 서류 삭제→빈 상태, 팀원 가상 초대→대기, 통합 3단계→2명 이전 완료, 이메일 가상 인증, 알림 전체 삭제→빈 상태를 확인했다.
- 실제 HTTPS 공개 API에서는 `KDB AI 거버넌스 수립 컨설팅` 목록/상세와 첨부 3건 조회, PDF 4페이지 문서의 표시·2페이지 이동·125% 확대를 확인했다. 백엔드 데이터가 없는 품목/개찰 결과는 실제 빈/미제공 상태를 유지한다.
- 최종 PDF.js 추가 후에도 전체 226/226, TypeScript `--noEmit`, 전체 ESLint, `next build` 모두 통과했다. 브라우저는 PDF 페이지 렌더링·페이지 전환·확대와 FAQ 펼치기를 추가 확인했다.


## Figma 전체 프레임 대조 (2026-10-19, 과거 preview 한정 기록)

> 아래 수치와 완료 표현은 당시 기록이며 현재 전체 프론트의 검증 상태가 아닙니다. 수정 후 실제 API 화면 재촬영·동작 검증은 미완료입니다.

- 대상은 Figma 기획 페이지 `05.v0.1.1` (`1988:57312`)의 00~13 카테고리다. 같은 URL의 모달·오류·편집·빈 상태도 각각 원본 프레임 ID로 센다.
- 원본 302개, 개별 상태 구현 302개, 원본/브라우저 화면 대조 302개. `/preview/frames/{node-id}`로 각 상태를 직접 열 수 있다.
- 1920×1080 기준으로 전체 화면을 촬영하고 긴 원본은 전체 높이를 비교했다. 수정된 공통 컴포넌트는 영향을 받는 상태를 다시 촬영했다. 깨진 이미지 0건.
- 폰트 크기·굵기·색상·줄높이, 문구/띄어쓰기, SVG/PNG 아이콘, 버튼 폭과 높이, 파일 행, 배너, 경로 표시, 테이블과 권한 패널을 수정했다. Figma의 화면별 표기 차이를 임의로 통일하지 않았다. 예를 들어 결과 요약의 `165,000,000억 원`은 원본 표기를 기획 미리보기에 그대로 보존하며, 실제 API 금액 변환 규칙을 바꾸지 않는다.
- 캡처 비교는 ICC 색상 프로파일을 sRGB로 통일한다. 색상 프로파일과 안티앨리어싱, 숨긴 Figma 변형, 텍스트 상자와 글자 자체의 경계 차이는 실제 누락이나 레이아웃 차이와 구분한다.
- Tailwind가 캡처/진단 파일을 소스로 읽지 않도록 검색 범위를 `src`로 제한했다. 이미지도 초기 캡처/화면에 필요한 경우 즉시 로드한다.

| 카테고리 | 원본 | 개별 상태 구현 | 화면별 대조 |
| --- | ---: | ---: | ---: |
| 00_메인 | 2 | 2 | 2 |
| 01_입찰공고리스트 | 40 | 40 | 40 |
| 02_입찰공고상세 | 42 | 42 | 42 |
| 03_마이페이지(나의회사정보) | 32 | 32 | 32 |
| 04_마이페이지(최근업데이트) | 25 | 25 | 25 |
| 05_마이페이지(서류함) | 26 | 26 | 26 |
| 06_마이페이지(함께하는 팀원) | 24 | 24 | 24 |
| 07_마이페이지(나의회사 통합) | 23 | 23 | 23 |
| 08_마이페이지(공고알림) | 7 | 7 | 7 |
| 09_마이페이지(설정과 관리) | 16 | 16 | 16 |
| 10_알림 | 11 | 11 | 11 |
| 11_자주묻는질문 | 2 | 2 | 2 |
| 12_공지사항 | 4 | 4 | 4 |
| 13_가입 | 48 | 48 | 48 |
| 합계 | 302 | 302 | 302 |

- 최종 반복 대조: 텍스트 13,171건의 크기·굵기·문구·줄높이 차이 0건, 자간 13,739건의 차이 0건, 깨진 이미지 0건. 확인된 시각 차이는 수정했고, 자동 후보는 숨긴 변형·마스크·opacity·목록 들여쓰기를 원본 PNG로 판독했다.
- 공통 아이콘 30종과 서류·팀원·축하·빈 알림·소셜 로고를 Figma 원본에서 직접 내보냈다. `src/data/reference-preview/figma-asset-sources.json`에 출처 노드를 기록했다.
- 픽셀 파일의 바이트 동일성을 디자인 대조 결과로 혼동하지 않는다. `pixelIdenticalCertified`는 `false`다. 당시의 “미해결 시각 차이0건” 판정은 철회했으며 현재 남은 차이는 `FIGMA_REVALIDATION.md`와 개별 검증 기록을 따른다.
- 원본과 구현 PNG/JPEG, DOM 좌표, 비교 시트, 속성 대조와 검사 로그는 `work/fidelity/`에 있다. 최신 판독과 범위는 `work/fidelity/FINAL_AUDIT.md`와 `reviewed-candidates-goal-final.json`을 참고한다.
- 최신 전체 Node/React 테스트 226/226 통과. TypeScript·전체 ESLint·production build도 통과했고 `work/fidelity/*-goal-final.log`에 기록했다.
- 마지막 이메일 지우기 버튼의 표시·위치는 실제 브라우저 캡처로 대조했다. X 클릭 후 입력값 초기화·인증번호 보내기 비활성화 동작은 2026-10-19 사용자 직접 확인으로 검증을 마쳤다. 이 단일 버튼 확인으로 전체 실제 API 화면의 필수 검증을 완료한 것은 아니다.
- 기존 Backend 연결 계약을 유지했다. 기획 미리보기 조작을 실제 Backend 저장 성공으로 집계하지 않는다. 실제 인증 계정의 등록·통합·삭제·탈퇴 변경 E2E는 이번 시각 대조 범위에 포함하지 않았다.


## 실제 컴포넌트 목 API 검증 (2026-10-20)

- 진입: `/preview/live`. 대표 시나리오와 지원하는 실제 경로를 목록으로 제공한다. 정적 Figma 프레임 카탈로그 `/preview/frames/**`와 별도다.
- 실제 화면 컴포넌트·클라이언트·DTO mapper를 재사용하고 `/preview/live/**` 안에서만 HTTP 응답을 메모리 fixture로 처리한다. 모르는 endpoint는501이며 실제 서버로 넘기지 않는다.
- 화면 왼쪽 아래에서 요청 기록, 실시간 갱신 재현, 목 상태 초기화를 사용할 수 있다. 새로고침으로 메모리 상태가 초기화된다. 이메일 확인용 목 OTP는1234다.
- 회사 등록, 실적/인증 별도PATCH, 팀원 승인·초대 재발송·직급 변경, 회사 통합, 알림 pagination/read retry, 이메일 변경, PDF 미리보기를 브라우저로 확인했다. 실제 서버 저장·발송 검증과 구분한다.
- 실제 지원하지 않는 알림 삭제와 수신 정책은 목 성공으로 위장하지 않는다. 최신 비교 결과·남은 차이는 `FIGMA_REVALIDATION.md`와 `work/figma-revalidation-2026-10-20/mock-browser-validation.json`을 참조한다.

## 2026-10-21 팀원 재대조 인수인계

24개 팀원 원본·preview와 관련 실제 목 상태를 다시 비교했다. 표 정렬·빈 신청 배치·상세 간격·경로 문구·입력 X를 수정했으며, 실제 목 로그아웃은 `/preview/live/home`을 유지한다. 직급 삭제는 `ReferenceDialog` 확인 후 기존 DELETE에 `expectedVersion`을 보내고, 버전 충돌이면 최신 목록을 다시 받은 뒤 재확인한다. 관련38개 테스트와 타입·lint 통과. 이후 목 브라우저에서 삭제 취소/성공과 expectedVersion2 DELETE200·행 제거까지 확인했다. CP004/CP005 브라우저 재현은 남아 있다.

현재 집계는 부분 대조296개, 참고 UI 확인6개, 미착수0개이며 실제 서버 화면 전체 완료0개다. 가입48개와 홈2개 대조도 반영했다. 미착수0개는 전체 수정·동작 검증 완료를 뜻하지 않는다. 회사 정보25개·회사 통합23개·입찰 목록40개·입찰 상세42개 원본/preview 대조와 실제 컴포넌트의 목 저장·재조회, 팀원 직급 삭제의 목 취소·성공 동작을 추가 확인했다. 이 수치와 [입찰 상세 검증 기록](work/figma-revalidation-2026-10-20/detail-current-verification.json), [입찰 목록 검증 기록](work/figma-revalidation-2026-10-20/bid-list-current-verification.json), [회사 정보 검증 기록](work/figma-revalidation-2026-10-20/company-profile-verification.json), [팀원 검증 기록](work/figma-revalidation-2026-10-20/team-verification.json)이 위 과거 preview 완료 주장보다 우선한다. 프레임별 근거와 남은 차이는 [재검증 문서](FIGMA_REVALIDATION.md)를 따른다.

## 2026-10-21 회사 통합 재대조 인수인계

23개 preview 원본 비교와 실제 컴포넌트의 목 요청·개별 승인/거절·회사 정보 제외·공동대표 동의·최종화·전체 거절을 확인했다. 비활성 버튼/최종 탭 투명도, 권한 창 그림자, 원본별 문의·페이지 표시·거절 요약을 수정했다. 67개 선택 텍스트의 크기/굵기 일치와 시작점0.5px 이내를 확인했으며 전체 픽셀 일치 판정은 아니다. 관련33개 테스트와 최종 타입·lint 검사 통과. 상세 범위와 Backend/기획 차이는 [회사 통합 재검증](work/figma-revalidation-2026-10-20/merge-current-verification.json)을 따른다.

## 2026-10-21 입찰 상세 재대조 인수인계

42개 preview 원본 대조와 실제 컴포넌트의 목 알림 설정/해제·금액 단위 전환·물품/참여업체 펼치기·낙찰업체 정보 표시를 확인했다. 상세 상단과 관련 공고 카드, 물품 6열 표, 정정 이력창을 수정했다. 제공된 수량/단가만 안전 범위 내에서 합계를 계산한다. 원본과 API의 의미가 다른 계약방법·사업금액·공고일·1순위/최종 낙찰업체는 임의로 바꿔 채우지 않는다. 과거 공고 본문과 공고 첨부 다운로드의 실제 연결·서버 검증은 남아 있다. 관련25개 테스트와 타입·lint 검사 통과. [입찰 상세 재검증](work/figma-revalidation-2026-10-20/detail-current-verification.json)에 확인 범위와 남은 차이를 기록했다.


## 2026-10-21 회사 등록·찾기 재대조 인수인계

32개 원본/preview 본문을 부분 대조하고 실제 시작 카드·회사 검색·신청·대기·거절 화면을 수정했다. 소속 신청의 대표자/기존 직급ID/신규 직급명 계약을 유지하며, 신청context API의 이름·이메일을 대기 화면에서도 조회한다. 새 목 시나리오 `onboarding-pending`, `onboarding-rejected`로 재조회·재검색을 확인했다. 관련32개 테스트·타입·lint 통과. 취소 후 회사 미등록 화면 연결과 실제 등록 중간/완료 상태 재대조, 최초 실적 업종ID 계약 등은 [회사 등록 재검증](work/figma-revalidation-2026-10-20/registration-current-verification.json)에 남겼다. 목 성공과 실제 서버 검증을 구분한다.

최신 Backend 소스 재확인에서 누락된 `PENDING_INVITATION_EXISTS` 응답을 추가했다. 기존 초대가 있으면 초대 이메일 확인 안내를 보여주고 중복 신청을 보내지 않는다. 알 수 없는 새 상태의 빈 안내도 방지했다. 목 브라우저에서 안내/검색 결과 복귀와GET-only 요청 기록을 확인했다.

## 2026-10-21 가입·홈 재대조 인수인계

가입48개 preview 본문을 대조하고 실제 약관 선택·초대 확인/완료/계정 불일치·소속 대기 UI를 수정했다. 목 가입·초대 수락/거절·이동과 관련23개 테스트, 타입·lint를 확인했다. 약관 전문/주소와 네이버 API, 실제 가입 완료 뒤로가기와 등록 중간/완료 상태 대조는 남는다. [가입 기록](work/figma-revalidation-2026-10-20/signup-current-verification.json)을 따른다.

홈2개는 전체 높이를 비교했다. 원본 일러스트3개를 수정 없이 교체하고, 버튼·배지·카드 간격과 누락된 상단 버튼을 수정했다. 실제 홈은 기존 API가 준 공고 중 최대9개를 표시하며 임의의 예시를 보충하지 않는다. 목9개/빈 상태·로그인별 CTA와 실제 서버1개 카드의 상세 이동, 관련14개 테스트와 타입·lint를 확인했다. [홈 기록](work/figma-revalidation-2026-10-20/home-current-verification.json)은 실제 서버 검증 범위와 서브픽셀·반응형 등 남은 차이를 구분한다.


## 2026-10-21 회사 등록 중간 단계와 완료 화면

실제 등록 컴포넌트9개 상태를 원본과 비교했다. `CompanyRegistrationStep`은 my에서 내부621px 스크롤과 y873 하단 버튼을 유지하고, signup에서는 내용 높이에 맞춘 카드를 사용한다. `CompanyRegistrationComplete`의 my 신규 등록 화면은 직접 입력값 저장이 끝나야 완료·이동을 표시한다. 기존 전환/충돌 안내는 유지한다. 번호 등록 목POST→평가액/인증PATCH→마이페이지 재조회와 관련32개 테스트·타입·lint를 확인했다. 최종 대표자·직급·희망 금액은 뒤로가기 후에도 유지되도록 수정하고 목 브라우저에서 확인했다. 가입 사용자 이름과 서류 등록의 전체 예외는 남는다. 가입 완료 전환은 아래 후속 검증 기록을 따른다. [상세 근거와 차이](work/figma-revalidation-2026-10-20/registration-steps-verification.json)를 다음 작업의 기준으로 사용한다.

### 서류 등록 화면 재검증 (2026-10-21)

`CompanyDocumentRegistration`의 첨부/오류/대기를 원본 등록 UI에 맞췄다. `CompanyRegistrationStep`의 `back` 슬롯은 `PendingAwareBackLink`를 유지하며 서류 대기 중 우회 이동 정책을 보존한다. my 업로드만 본문620px, 다른 등록 단계621px이다. 파일형식/크기 오류는 `ReferenceDialog`에서 처리하고 업로드 상태·세션·멱등 재시도 흐름은 유지한다.

GET `/api/v1/company-documents/{documentId}`의 `extractedFields`에는 Backend 계약대로 회사명과 사업장 주소가 포함된다. OCR 단계는 스캔 문구, 이후 확인 단계는 실제 회사명으로 표시한다. 서류/공개정보의 출처는 기본정보 카드의 설명에 유지한다. `/preview/live`에 `onboarding-document-ocr`, `onboarding-document-verification`을 추가해 실제 컴포넌트의 대기를 재현한다.

#### 끊긴 서류 이어 하기 (2026-12-24)

- 진행 중 서류의 번호는 탭의 `sessionStorage`에만 있다. 창을 닫거나 기기를 바꾸면 GET `/api/v1/company-documents/in-progress`로 찾는다. 서버는 계정마다 하나만 허용한다.
- 부르는 때: 등록 화면에 들어왔는데 탭에 기록이 없을 때, POST `/api/v1/company-documents`가 `409 COMPANY_DOCUMENT_VERSION_CONFLICT`로 거절될 때.
- `204`: 진행 중 서류가 없다. 들어올 때면 새로 올리고, 거절된 뒤면 대기 상태를 풀고 다시 고르게 한다.
- `200` + `UPLOAD_READY`: 업로드 URL을 다시 받을 수 없어 새 파일로 교체한다. 그 밖의 상태는 판독 대기, 회사 확인, 실패 안내로 이어진다.
- 교체 요청의 `replacesVersionId`: `current`가 true면 그 `versionId`, false면 GET `/api/v1/company-documents/{documentId}/versions`에서 `current`가 true인 판본이다.
- 교체가 `409`면 서류를 다시 읽는다. 현재 판본이 아닌 `UPLOAD_READY`면 업로드 기한(최대 30분)이 남은 것이라 기다리라고 안내하고, 아니면 현재 서류를 확인하게 한다.
- 서버에서 찾은 서류는 처음 올린 파일을 모르므로 같은 파일을 요구하지 않는다. 다시 읽은 판본이 탭의 기록과 다르면 교체할 판본을 새로 정한다.

[서류 등록 검증 기록](work/figma-revalidation-2026-10-20/registration-document-verification.json)에 13개 실제 상태·6개 preview,39개 테스트,데이터 차이와 미검증 범위를 기록했다. 서류 등록 후 최초 평가액의 업종ID,실제 서버 업로드/OCR/등록 및 전체 예외는 별도 남은 작업이다. 가입 완료 목적지는 아래 후속 검증에서 확인했다.


### 2026-10-21 팀원 실제 상세·인원 후속 보정

`TeamSectionTabs`는 조회 권한이 있을 때 기존 members API를 page0/size1로 조회해 totalElements를 표시한다. 계정·회사·토큰이 달라진 이전 응답은 버리며 오류를0명으로 표시하지 않는다. `MemberPermissionPreviewConnected fullPage`는 기존 상세 응답으로 이름 경로까지 렌더해 중복 상세 요청을 만들지 않는다. 직급 저장은 편집 후 하단에 나타나고 권한 저장/동의 요청/대표자 본인 강등의 기존 계약을 유지한다. 알려진 권한은 Figma 순서로 표시하되 코드·미지의 권한을 보존한다. 일반 상세의 기본/펼침 좌표와 조회전용 제어, 목 API 권한/직급 저장·목록 반영 및32개 회귀 테스트를 확인했다. [근거와 남은 차이](work/figma-revalidation-2026-10-20/team-detail-current-verification.json).

### 2026-10-21 신청 취소 후 이동·직급 삭제 오류 확인

`CompanyMembershipApplicationClient`는 `entry=my`에서 기존 버전 포함 DELETE가 성공한 뒤 전역 toast와 `/my` 이동을 실행한다. 가입 진입의 검색 복귀와 실패 시 대기 화면은 유지한다. `GET /company-membership-requests/me`는 가장 최근 종료 이력도 주므로 CANCELED만 검색 초기 상태로 처리한다. 미등록 My는 기존 `CompanyOnboardingNavigation`의 로그아웃을 재사용한다. 공통 toast의 Pretendard·줄 높이·배경색·수평 중앙 정렬을 수정했다.

`team-position-conflict`는 직급 삭제 CP005→최신 이름/버전 재조회→재확인→새 버전 삭제를 재현하며 사용 중 직급 CP004도 확인했다. 동일 fixture handler의 요청 로그는 페이지 이동 후에도 유지되고, 이전 세션 지연 응답은 새 세션 로그에 섞이지 않는다. 실제 컴포넌트의 목 브라우저 흐름·46개 테스트·타입·lint 근거를 [후속 보고서](work/figma-revalidation-2026-10-20/cancel-position-current-verification.json)에 남겼다. 이 근거가 이전의 취소 후 이동·CP004/CP005 브라우저 미검증 기록을 대체한다. 실제 서버 변경 및 전체 화면 완전 일치는 계속 미검증이다.

초대 생성·재발송·취소도 목 브라우저에서 다시 실행하고 화면 이동 뒤 전체 요청 로그를 확보했다. 빈 신청 상태의 불필요한 목록 grid를 렌더링하지 않아24px 추가 여백과 스크롤을 제거했고, 초대 버튼 줄 높이를22px로 맞췄다. 초대 통합 테스트5개와 최종 캡처는 [초대 후속 보고서](work/figma-revalidation-2026-10-20/team-invitation-log-verification.json)를 따른다. 실제 메일 전송을 실행한 결과가 아니다.


### 2026-10-21 가입 완료·회사 인증 갱신 후 저장 순서

`CompanyRegistrationComplete`는 등록 결과의 companyId와 현재 인증 companyContext가 같고 부모의 갱신 요청이 끝났을 때만 `RegistrationManualSave`를 실행한다. 번호/서류 등록 부모에서 갱신 실패 시 조기 리다이렉트를 제거해 등록 결과·직접 입력 draft를 보존하고 재확인 버튼을 제공한다. 수동 저장 실패의 기존 재시도를 유지하며 신규 가입 진입은 저장 완료 후 한 번 `/bids`로 이동한다. `entry=my`는 완료 화면과 `/my` 버튼을 유지한다. 인증 만료로 상위 화면 자체가 해제되는 모든 복구를 보장하는 변경은 아니다.

`showOnboardingWelcome`는 회사 없이 시작과 신규 가입 회사 등록 완료에서 공통으로 사용한다. Pretendard18/700, 원본 축하 아이콘32px, bottom44px·5초 표시다. 일반 toast 기본 아이콘/위치는 유지한다. 목 브라우저4개 성공 경로와 오류·재시도를 포함한19개 회귀 테스트, 타입/lint를 [후속 기록](work/figma-revalidation-2026-10-20/signup-finish-current-verification.json)에 남겼다. 실제 Backend 저장·신규 서류의 최초 평가액 업종ID 문제·가입 완료 뒤로가기 정책은 별도 남는다.


### 2026-10-21 실제 공고 필터 표시 및 요청 취소 후 재연결

`BidFilterToolbar`는 선택된 industryCodes가 있을 때 기존 `searchBidIndustries("", signal)`로 전체 active 메타데이터를 읽어 이름을 표시한다. Backend keyword는 이름 검색이므로 코드 검색어로 오용하지 않는다. 조회 실패/미제공 코드는 보존하며 필터 저장을 수행하지 않는다. 날짜·상한/하한 칩은 표시만 바꾸고 실제 필터 값을 유지한다. 공고 경로의 메뉴 공백, 기본 필터 text box와 구분선도 Figma에 맞췄다.

`createBidsFixtureHandler`는 runtime의 현재 회사 소속을 callback으로 읽어 canImportCompany를 응답한다. 가입 전 회사 없음→미인증 신규 등록→소속 제거 때 조건이 갱신되며, 회사 인증 여부로 가져오기를 차단하지 않는다. 이는 현재 Backend `PersonalBidNoticeFilterService.currentCompanySource` 계약을 따른 목 수정이다.

`PersonalBidFilterController.applyCommitted`는 query가 같아도 loading 상태의 요청이 abort되거나 사라졌으면 다시 조회한다. 살아 있는 동일 요청은 합치고, 폐기된 이전 응답은 기존 revision 검사로 무시한다. 개발 StrictMode의 effect cleanup→재연결 및 URL 직접 진입에서 관찰한 무한 대기를 수정했다. [검증 보고서](work/figma-revalidation-2026-10-20/bid-toolbar-current-verification.json)에 실패 재현 로그,브라우저 요청,선택 좌표와43개 테스트를 기록했다. 실제 Backend 저장과 모든 표시/오류 조합은 별도 미검증이다.


### 2026-10-21 실제 공고 상세의 빈 섹션과 금액 단위

`BidDetailItemSection`은 시공능력 조회 성공의 빈 limits를 별도 카드로 만들지 않는다. 구매품목은 status=NO_ROWS, 수집 SUCCEEDED/CURRENT, items·totalElements·summary.itemCount 모두0일 때만 숨긴다. 수집 오류나 미확인 상태를 정상 빈 데이터로 취급하지 않는다. 용역 목 응답도 NO_ROWS로 수정했다. 제한값이 있는 응답과 재시도는 유지하며 Backend 계약 변경은 없다.

품목 단가 범위와 `단가(원)`/`합계(원)` 열은 `formatNumber`를 사용해 원 단위를 고정한다. `BidMoneyAmount`는 전체 금액 표시 전환에 사용한다. 수량·단가 미제공이나 안전 범위를 넘는 합계는 기존대로 대시다. 공사·용역·물품의 기본 인증 상태를 최신 Figma와 비교했고,23개 회귀 테스트·타입/lint 결과와 나머지 차이를 [검증 기록](work/figma-revalidation-2026-10-20/detail-actual-current-verification.json)에 남겼다. 전체42개 상세 상태·실제 서버·반응형까지 완료한 변경은 아니다.


### 2026-10-21 상세 알림과 원본 데이터 본문 검증

`BidDeadlineCountdown`를 실제 상세와 기획 미리보기에서 공유하고, 실제 타이머는 hydration 다음 첫 tick에 바로 계산한다. 알림 설정 dialog의 토글·글머리표·아이콘을 원본에 맞췄다. `company-unverified-inactive`처럼 복합 목 상태도 회사 미인증을 보존한다. 설정/해제·취소·실패·키보드 닫기의 목 브라우저 증거는 [알림 후속 기록](work/figma-revalidation-2026-10-20/detail-alert-current-verification.json)에 있다.

`/preview/live/bids/{1|3|4}?state=detail-source-inactive`는 실제 `BidDetailView`에 Figma 기본 상세 예시값을 기존 DTO로 주입한다. 용역/물품의 원 단위 표시는 화면에서 직접 전환했다. 일반 목 및 실제 서버 응답은 유지한다. 자격 본문·담당부서·계약체결형태처럼 없는 필드를 추가하지 않는다. 실제 결정방법의 부가 설명 누락을 수정하고 나라장터 설명 간격·담당자 색상을 보정했다. [45개 테스트 및 본문 비교 기록](work/figma-revalidation-2026-10-20/detail-source-current-verification.json)에 선택 영역의 일치와 남은 차이를 구분했다.
