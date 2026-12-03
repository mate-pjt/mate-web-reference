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
- `POST /api/v1/account-business-connections`와 `GET /api/v1/account-business-connections/current`로 사업자번호 기반 보강 진행률을 조회한다. 다른 번호로 바꿀 때는 `DELETE /current`로 현재 연결을 먼저 해제한다.
- `GET /api/v1/company-permission-definitions`의 `categories[].permissions[]`와 `presets[]`를 권한 이름·설명·최소 집합의 단일 원천으로 사용한다.
- `GET/POST /api/v1/companies/{companyId}/positions`, `PATCH/DELETE /api/v1/companies/{companyId}/positions/{positionId}`로 회사 직급을 관리한다. 이름 변경·삭제에는 화면이 보유한 최신 `expectedVersion`을 전송하고 성공 응답의 새 version을 반영한다.
- 보호 API는 메모리의 access token을 `Authorization: Bearer`로 전달한다. presigned object PUT에는 Mate cookie나 access token을 보내지 않는다.

### 상태와 의도적인 비활성 경계

- 업로드 안내는 발급기관을 제한하지 않고 정확한 `사업자등록증명`, 30일 이내 발급을 요구한다. `사업자등록증`은 허용 문서로 안내하지 않는다.
- MAT-141이 추가할 정확한 문서 종류와 발급일은 현재 DTO의 optional 확장 경계에만 정의했다. Backend가 실제 반환하기 전에는 성공 판단에 사용하지 않는다.
- verified proposal 확인 뒤 최종 등록은 MAT-144의 `representative`·`positionName` 계약이 적용되기 전까지 비활성이다. 사용자 선택을 버리고 기존 API를 호출하지 않는다.
- 번호-only 응답은 현재 회사명·대표자·주소·전화번호를 제공하지 않는다. 제공된 사업자번호와 주력업종만 표시하고, 미인증 회사 생성 endpoint가 생길 때까지 확정 버튼을 비활성화한다.
- 기존 회사 검색·소속 신청, 팀원 초대·목록·변경, 승인·알림 API는 추측하지 않는다.
- 팀원 목록 fixture만 `src/features/team-preview/preview-contract.ts`에 격리한다. 권한 정의와 직급은 `src/data/company-team`의 실제 HTTP client를 사용하고, 팀원 초대와 저장은 endpoint가 생길 때까지 구현하지 않는다.
- 문서 생성 POST를 보내기 전에 탭 범위 `sessionStorage`에 현재 account ID가 귀속된 `PENDING` intent를 기록한다. 최초 생성은 멱등 key와 업로드 metadata의 SHA-256 digest만, 교체 생성은 document UUID·교체 기준 version UUID·멱등 key·digest만 보존한다. 응답이 유실되면 같은 파일의 digest를 확인하고 같은 멱등 key·URL·body로 정확히 replay한 뒤, 응답을 받았을 때만 document/version UUID를 가진 `RESOLVED` session으로 승격한다. 로그인 계정이 바뀌면 다른 계정의 상태는 즉시 제거한다. 파일명 원문·추출값·presigned URL·access token은 저장하지 않는다. 공유 PC 영구 저장을 피하고 다른 탭의 별도 온보딩 흐름과 섞이지 않게 하려는 선택이다.
- pending 복구 상태는 GET 실패나 파일 digest 불일치만으로 삭제하지 않는다. 현재 Backend에는 commit 여부와 document/version을 별도로 확정할 API가 없으므로 새 요청 시작을 지원하지 않으며, 같은 파일로 같은 멱등 요청을 다시 확인하거나 나중에 재시도할 수 있다.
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
- 공개 목록은 `GET /api/v1/bid-notices`를 호출한다. `ALL`과 `CLOSING_SOON`은 `bidCloseAt,asc`, `RESULT`는 `openAt,desc`만 보내 Backend 정렬 계약과 일치시킨다.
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
- `GET /api/v1/bid-notices/{id}/base-amounts?bidClsfcNo=...`: 선택 분류 또는 공고 단위 기초금액 상세를 조회한다.
- `GET /api/v1/bid-notices/{id}/bid-results?bidClsfcNo=...`: 선택 분류의 개찰·낙찰 결과를 조회한다.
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
