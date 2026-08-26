# MAT-152 사용자 공고 목록 API 연결·필터 UX

status: approved
readiness: ready
linear_issue: MAT-152
repository: mate-web-reference
baseline: origin/main@b592172
dependency: MAT-151 동시 배포

## 목적

Figma `01_03_bidlist` 화면을 기존 Mate Web Reference 구조로 구현하고 MAT-151의 실제 공개 목록·개인 필터 API에 연결한다. 이 저장소는 제품 Frontend를 수정하지 않는 실행 가능한 참고 구현이다.

## 화면 계약

- 탭은 전체 입찰공고, 곧 마감되는 입찰공고, 개찰 발표 입찰공고를 제공한다.
- 추천 탭은 표시·호출하지 않는다.
- 데스크톱 Figma의 표, 검색, 필터 popover, pagination을 기존 UI primitive로 구성한다.
- page size는 10/20/30이며 기본은 10이다.
- Backend 0-based page와 화면 1-based page 변환은 data adapter 한 곳에서 처리한다.
- 모든 목록 호출에 `ALL`, `CLOSING_SOON`, `RESULT` 중 현재 목록 종류를 명시해 분류 행 계약을 요청한다.

## 데이터 접근

- Page와 UI가 Backend DTO 또는 mock을 직접 읽지 않는다.
- 실제 DTO, mapper, HTTP reader를 `src/data/bids` 경계에 둔다.
- 지역 선택지는 MAT-151의 공개 지역 metadata에서 받은 실제 code/name/parent/depth로 구성한다. mock 지역명을 code로 사용하지 않는다.
- 서버 초기 조회와 브라우저 필터 변경에서 같은 query 직렬화 규칙을 사용한다.
- 인증된 사용자는 먼저 개인 필터를 조회해 URL에 명시되지 않은 필터 초기값으로 사용한다.
- 비로그인 사용자는 URL query만으로 공개 목록을 사용할 수 있다.
- Backend 오류, 로딩, 빈 결과, 부분 수집 상태를 실제 계약대로 표시한다.

## 필터 UX

- 공고 유형, 지역, 업종, 계약방법, 기간, 금액, 공동도급을 제공한다.
- 지역은 시·도/시·군·구와 `지역 업체만`을 제공한다.
- 공동도급은 전체/의무/가능을 제공한다.
- 기간은 입찰개시일/참가마감/입찰마감과 1·3·6개월/1년/직접 입력을 제공한다.
- 금액은 기초금액/추정가격과 회사 구간 preset 및 직접 입력을 제공한다.
- 필터 저장은 전체 snapshot을 Backend에 저장한다.
- `필터 초기화`는 모든 저장 필터를 비우고 즉시 빈 조건으로 다시 조회한다.
- 회사가 있으면 `회사 정보로 필터 가져오기`를 제공하고, 실행 시 현재 회사 기본값으로 덮어쓴 뒤 즉시 다시 조회한다.
- 회사가 없으면 가져오기 action을 숨긴다.
- 회사 정보 가져오기는 공동도급, 계약방법, 기간, 지역 업체만을 자동 선택하지 않는다.
- 검색어, tab, sort, page, size는 URL 상태로만 유지하고 개인 필터에 저장하지 않는다.
- 검색어가 바뀌면 page를 1로 되돌린다.

## 표 계약

### 전체·곧 마감

- 공고번호와 차수
- 공고명
- 참가가능지역
- 발주기관
- 업종
- 계약방법
- 공고일
- 입찰마감
- 분류 행 기초금액
- 추정가격

### 개찰 발표

- 일반 식별·참가 정보
- 개찰일
- 낙찰업체 또는 결과 상태
- 실제 낙찰률
- 실제 낙찰금액

### 표시 규칙

- 공사와 0분류는 한 행이다.
- 1분류는 제목 접미사가 없다.
- 2개 이상이면 Backend의 분류번호로 `[N분류]`를 붙인다.
- 행 detail 링크에 `bidClsfcNo`를 포함하고 현재 목록 URL을 `returnTo`로 보존한다.
- 지역·업종은 제한 없음, 대표값 외 N개, 확인 중, 확인 필요를 Backend collection state로 표시한다.
- 결과 금액·낙찰률을 프론트에서 계산하지 않는다.
- nullable 날짜·기관·금액은 `-`로 표시한다.

## 책임 분리

- HTTP reader: query 직렬화, 인증 fetch, 공통 응답/error 판별.
- API mapper: Backend enum·nullable·page·분류 행을 프론트 내부 모델로 변환.
- 개인 필터 state: URL에 저장할 값과 Backend에 저장할 값을 구분하고 reset/import 이후 재조회 흐름을 조정.
- UI component: 필터 입력과 표시만 담당하며 회사 정보나 업종 허용 관계를 계산하지 않는다.
- table: 받은 행과 상태를 표시하며 분류를 새로 펼치거나 금액을 추론하지 않는다.

## 오류와 상태

- 개인 필터 조회 실패와 공고 목록 실패를 구분해 재시도할 수 있게 한다.
- 회사 정보 가져오기 실패 시 기존 개인 필터와 현재 목록을 유지한다.
- 저장 실패 시 성공한 것처럼 화면 상태를 확정하지 않는다.
- query 전환 중 이전 요청의 늦은 응답이 최신 화면을 덮지 않게 한다.
- URL 새로고침과 뒤로가기로 같은 tab, 검색, page, size, 명시 query를 복원한다.

## 제외 범위

- 추천 목록·추천 점수
- 회사 프로필 편집
- Admin 화면 변경
- `mate-frontend` 변경
- 모바일 전용 레이아웃
- 새 UI 라이브러리 도입

## 완료 조건

- 세 목록 탭이 실제 Backend query와 표 계약으로 동작한다.
- 저장 필터 없음, 회사 기본값, 명시적 초기화, 사용자 수정, 회사 정보 가져오기를 새로고침 후에도 구분한다.
- 0/1/2+ 분류 제목과 상세 링크가 Admin과 같은 규칙으로 표시된다.
- 지역·업종 수집 상태와 결과 상태를 임의 추론 없이 표시한다.
- URL 뒤로가기·새로고침으로 tab, 검색, page, size와 명시 필터가 복원된다.
- loading, empty, error와 저장/import 실패에서 기존 성공 화면을 잘못 확정하지 않는다.
- lint, build, 관련 test와 실제 Backend E2E가 통과한다.

## 허용 변경 경로

- `implementation_plan.md`
- `src/app/**/bids/**` 및 현재 공고 목록 route의 직접 관련 page
- `src/data/bids/**`
- `src/features/bids/**`
- 기존 공고 목록이 사용하는 `src/components/**`의 직접 관련 파일과 test/story
- `src/types/bid.ts`, `REFERENCE_IMPLEMENTATION.md`, 관련 문서

새 dependency, 공통 디자인 체계 변경, 인증 flow 변경은 포함하지 않는다. 필요한 기존 경로가 다르면 구현 전략에서 실제 import 관계를 근거로 최소 범위를 먼저 제시한다.

## 위험 검산

- 화면이 Backend 분류 행을 다시 펼치거나 결과 금액을 계산하지 않는가.
- URL 상태와 저장 개인 필터가 서로 덮어써 새로고침 결과가 달라지지 않는가.
- 명시적 빈 필터를 회사 기본값으로 다시 바꾸지 않는가.
- import/save 실패 후 성공 toast나 새 필터 상태를 확정하지 않는가.
- 늦게 끝난 이전 목록 요청이 최신 tab/query 결과를 덮지 않는가.
- 인증 없는 공개 목록에서 개인 필터 endpoint 실패가 전체 목록을 막지 않는가.
- Figma를 따르면서 기존 component/data access 경계를 우회하지 않는가.

## 검증 명령

```bash
pnpm test
pnpm lint
pnpm build
git diff --check
```

공유 UI story를 변경한 경우에만 `pnpm build-storybook`을 추가한다. 마지막으로 실제 Backend와 브라우저 E2E를 수행한다.

## Coding steps

### `mat152-step1-api-boundary`

실제 Backend DTO, mapper, HTTP reader와 query/page 변환을 완성한다. 기존 Page/UI가 mock이나 API 응답 형태를 직접 알지 않게 유지하며 mapper와 reader의 focused test를 포함한다.

### `mat152-step2-personal-filter-ux`

개인 필터 초기값, 수정 저장, 명시적 초기화, 회사 정보 가져오기와 URL 전용 상태를 연결한다. 회사 없음, 저장/import 실패, 뒤로가기와 요청 경합을 검증한다.

### `mat152-step3-classification-tables`

세 목록 탭, 일반/결과 표, 분류 제목과 detail link, 지역·업종·결과 상태 표시를 실제 API 행에 연결한다. loading, empty, error, pagination을 Figma와 기존 design guide에 맞춘다.

## 검증

- 관련 Node 단위 테스트
- `pnpm lint`
- `pnpm build`
- 실제 Backend와 브라우저 E2E: 개인 필터 없음/회사 기본값/초기화/import, 0·1·2+ 분류, 세 탭, page 경계, 상세 복귀
- 마지막 inspect에서 페이지 endpoint·주요 DTO·상태 분기를 `REFERENCE_IMPLEMENTATION.md` 또는 동등한 인수인계 문서에 짧게 남긴다.

## 승인 gate

MAT-151 전체 계약과 함께 2026-08-26 사용자 승인을 받았다. Backend와 동시에 배포·검증하며 Backend에 없는 값을 mock으로 추론해 화면을 통과시키지 않는다.
