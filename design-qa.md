# 공고 목록 디자인 QA

**Findings**

- [P1, 프론트 수정·서비스 연동 미검증] 개찰 목록의 1순위 업체명·투찰률은 확정 계약 `resultSummary.openingFirstPlace`에서 읽고, 낙찰금액은 별도의 최종 낙찰금액을 유지한다. RESULT 낙찰금액 범위와 업체명 검색을 요청에 연결했다. fixture에서 확인했으며 백엔드 코드는 완료되어 실행 테스트 중이고, 서비스에는 미배포라 실제 서비스 연동 검증은 남았다.
- [P1, 수정] RESULT 임시 낙찰금액 또는 키워드만 초기화할 때 개인 필터 reset API가 호출되던 문제를 수정했다. 공통 개인 조건이 활성화된 경우에는 기존 reset API 동작을 유지한다. stub 기반 controller 테스트 23개와 해당 파일 eslint 통과. 변경 전 원본은 `/private/tmp/mate-reset-before/`.
- [P2, 수정] 전체 목록 업종 팝오버: Figma `2074:63648` 초기 상태에는 검색창만 있지만 구현에는 대분류와 첫 업종이 바로 표시되었다. 검색창을 선택하면 대분류와 목록을 열도록 바꾸어 초기 화면을 맞추고 검색어 없는 대분류 선택을 유지했다. 수정 후 비교: `/private/tmp/mate-bids-industry-final-comparison.png` (왼쪽 Figma, 오른쪽 실제 컴포넌트 fixture).
- [미판정] 전체 기본 Figma `2048:58606`에는 표 일부와 페이지 번호가 주황색으로 표시된다. 다른 전체 필터 프레임에서는 같은 표가 회색/검정으로 표시되어 이 색상의 의도는 확인되지 않았다. Figma는 마지막 페이지 `999`, fixture는 2,719건에서 계산된 `272`를 표시한다. 임의 데이터를 실제 API에 주입하지 않았다.

**비교 증거**

- Figma 파일 메이트 v0.1, 페이지 `1988:57312`, 섹션 `2201:18147`. 원본: `/private/tmp/mate-bids-figma/2048-58606.png`, `/private/tmp/mate-bids-figma/2105-72919.png`, `/private/tmp/mate-bids-figma/2105-73460.png`, `/private/tmp/mate-bids-figma/3003-47410.png`.
- 전체 기본 및 업종·지역 팝오버: CSS viewport 1920 × 1262, Figma 1920 × 1262 PNG 1배, Chrome 캡처 1920 × 1262 JPEG. 밀도 조정 없음. 실제 `/bids`와 같은 `BidListClient`를 쓰는 `/preview/live/bids?state=figma&bidTypes=CONSTRUCTION`을 사용했다.
- 전체 기본 나란히: `/private/tmp/mate-bids-default-comparison.jpg`. 구현 원본: `/private/tmp/mate-bids-default-actual.jpg`. fixture 전용 하단 배지와 Chrome 확장 아이콘은 제품 UI가 아니다.
- 지역 팝오버 확대 나란히: `/private/tmp/mate-bids-region-comparison.png`. Figma `2075:63269`와 구현 `/private/tmp/mate-bids-region-actual.jpg`의 같은 영역. 패널 구조·크기·선택 버튼은 대체로 비슷하며 선택 상자의 세로 위치가 약 2px 다르다.
- 업종 팝오버 수정 후 확대 나란히: `/private/tmp/mate-bids-industry-final-comparison.png`. Figma `2074:63648`, 구현 `/private/tmp/mate-bids-industry-final.jpg`. 검색 전 상태의 글꼴, 검색창, 패널 크기와 버튼 위치를 확인했다.
- Figma 원본에서 공사·계약방법·기간·금액 팝오버를 열어보고 브라우저에서 공사·지역·업종·금액 팝오버를 확인했다. 금액 빈 상태는 Figma `0원 ~ 0원`, 구현 `0원 ~ 상한 없음`으로 다르며 실제 조건 의미를 보존했다.
- 전체 기본 배치·서체·색상·아이콘·문구를 확인했으나 주황색 및 데이터 차이 때문에 완전 일치로 판정하지 않았다. 업종 패널은 위 확대 비교에서 해당 항목들을 확인했다.
- 마감 기본: 같은 비로그인 상태의 `/private/tmp/mate-bids-closing-guest-comparison.jpg` (1920 × 1262 양쪽, 왼쪽 Figma). 기본 구성은 비슷하며 페이지 수는 Figma 999와 fixture 계산값 272로 다르다. `/private/tmp/mate-bids-closing-comparison.jpg`는 로그인 상태가 달라 판정에 사용하지 않는다.
- 맞춤 기본: `/private/tmp/mate-bids-matched-comparison.jpg` (1920 × 1080 양쪽). 원본은 2,719건을 표시하면서 3행만 그렸고 fixture는 실제 페이지 크기 10행을 반환하므로 행 수는 같은 조건이 아니다. 요청 데이터를 임의로 줄이지 않았다.
- 개찰 기본: `/private/tmp/mate-bids-result-comparison.jpg` (1920 × 1262 양쪽). 원본은 비로그인, 구현은 로그인 상태여서 헤더·내 맞춤 버튼은 동등 비교가 아니다. 표의 1순위·투찰률·낙찰금액은 fixture 계약 값이다.
- 검색 입력 확대: `/private/tmp/mate-bids-search-typing-comparison.png` (1920 × 1080 원본에서 같은 영역 자름). Figma는 `실내` 자동완성 세 항목을 표시하지만 구현은 실제 검색 기록만 표시한다. 기존 API에 자동완성 계약이 없어 예시 단어를 하드코딩하지 않았다. 필터 및 표시 행 수는 동등 상태가 아니므로 검색창 영역만 비교했다.

**검증과 남은 범위**

- 총괄 후속 확인(앞선 Chrome 중단 기록 이후): IAB에서 실제 `/bids`와 같은 공유 컴포넌트 fixture를 1920 × 1262로 확인했다. 원본과 같은 비로그인 개찰 비교는 `/private/tmp/mate-bids-result-guest-final-comparison.png`, 계약방법 비교는 `/private/tmp/mate-bids-contract-final-comparison.png`에 있다. 이전 로그인 상태가 다른 개찰 이미지는 이 후속 비교로 대체한다. 샘플의 계약방법 값·페이지 수 등 데이터 차이는 별도로 남아 있으며 실제 데이터를 변경하지 않았다.
- 기간 프리셋 P2 수정 후 실제 1개월 클릭에서 버튼의 primary 배경·테두리·글자 강조와 날짜 범위, 저장 활성화를 확인했다. `/private/tmp/mate-bids-date-final-comparison.png`는 왼쪽 Figma·오른쪽 수정 후 구현이다. 원본 예시 날짜와 현재 날짜 기준 계산값은 다르다. 독립 React 테스트 12/12 및 재리뷰에서 확인했다.
- 같은 격리 fixture에서 개찰 금액 preset 적용 후 `successfulBidAmountMax=99999999`, 초기화 후 해당 조건 제거, page=2 이동, 업체명 검색어 `파인`의 URL·목록 반영을 확인했다. 해당 화면 콘솔 error 0건이었다. 초기 금액 범위·검색 기록·페이지 이동 캡처는 `/private/tmp/mate-bids-award-amount-final.png`, `/private/tmp/mate-bids-search-history-final.png`, `/private/tmp/mate-bids-page2-final.png`다. 이 결과는 실제 미배포 Backend 연동을 증명하지 않는다.
- 독립 리뷰에서 개찰 임시 조건의 전체 초기화가 개인 필터 mutation을 호출하는 P1을 찾아 수정했다. 수정 후 controller 23/23 독립 재검증, 별도 재리뷰에서 해결을 확인했다. 기간 프리셋 P2도 수정 후 독립 toolbar 12/12와 재리뷰를 통과했다. 중복 실행 횟수를 고유 테스트 수에 합산하지 않는다.
- 전체 완전 일치는 아직 판정하지 않는다. 실시간 자동완성 제안 API가 없어 검색 기록 제안을 사용하며, 원본의 예시 행 수·마지막 페이지 수·일부 색상 의도가 실제 데이터/상태와 다르다. Backend 집중 검사는 첫 컴파일 OOM과 사용자 중단 후 재개 점검 중이다. 병합·서비스 배포·실제 계정 변경은 하지 않았다.

- Chrome CUA에서 업종 팝오버 초기 상태, 검색 입력, 빈 검색창 포커스 후 대분류와 업종 목록 표시를 확인했다. 검색어 없는 대분류 요청 등 관련 테스트 11개 통과. 해당 컴포넌트 lint 통과.
- 기간 팝오버는 원본의 예시 날짜와 구현의 미선택 값이 달라 완전한 동등 상태 비교가 아니다. 금액 팝오버의 빈 범위 표현 차이는 위에 기록했다. 계약방법·기간 및 활성/empty·검색 history/result·pagination 전 상태의 동등 비교와 콘솔 검사는 아직 수행하지 않았다. 수정 후 전체 독립 리뷰도 남았다.
- RESULT fixture에서 1억 미만 적용 시 URL의 `successfulBidAmountMax=99999999`와 빈 결과, 전체 초기화 후 조건 제거를 브라우저에서 확인했다. 지역·기간·기초/추정금액은 기존 URL→쿼리 직렬화로 전달한다. 맞춤 진입은 개인 필터 GET의 snapshot으로 목록 쿼리를 구성해 서버 목록을 재요청하며, 기존 controller 테스트에서 확인했다.
- 검증: `node --experimental-strip-types --test src/data/bids/query.test.mjs src/data/bids/api-mapper.test.mjs src/components/bids/bid-list-presentation.test.mjs src/features/reference-preview/live-fixtures/bids.test.mjs` 30개, `node --experimental-strip-types --test src/components/bids/bid-filter-toolbar-react.test.mjs src/features/bids/personal-filter-state.test.mjs` 23개, 초기화 수정 후 `node --experimental-strip-types --test src/features/bids/personal-filter-controller.test.mjs` 23개 통과. 서로 다른 7개 파일에서 합계 76개이며, 앞서 실행한 11개·20개 및 독립 테스트의 중복 실행은 합산하지 않는다. `pnpm exec tsc --noEmit --pretty false` 및 수정 파일 eslint 통과. TypeScript 검사는 초기화 수정 전 실행했고, 이후 변경은 controller 단위 테스트와 eslint로 확인했다.
- RESULT 연동 전 변경 파일 원본: `/private/tmp/mate-result-before/`. 코드 단위는 검토를 위해 동결했다.
- 이번 추가 비교 시도에서 비로그인 개찰 목록은 실제 fixture의 접근성 상태로 표시된 것을 확인했으나, 스크린샷 저장 전에 Chrome 연결이 끊겼다. 따라서 기존 `/private/tmp/mate-bids-result-comparison.jpg`는 로그인 상태 차이가 있는 참고 자료이며 guest 원본과의 시각 비교 완료 증거가 아니다. 계약방법·기간·개찰 낙찰금액의 동일 선택값 캡처, 실제 검색기록·검색완료·다음 페이지와 해당 콘솔 오류 확인도 이번 시도에서 완료하지 못했다.
- 초기화 수정 전→후 SHA-256: `personal-filter-controller.ts` `fab093e05ce5a8f6c900a5f284fc3cb4266b3337de7754f9dd558ea1a6f500f0` → `5c91ab1fe3893615a825eca7700179cabc5b4723858b96e1372fb3171d66b21a`; 테스트 파일 `30b96e56d8d59e784bd0ddafdc3080d1e3943ffc72b7595ef5c09533b983c253` → `87c2ea864cad9674ae90ac68dd2d24eabbf4d35a1fbecd12ef7e852b48b9b473` (독립 테스터의 RESULT 전환 사례 포함).
- 이번 CUA 재연결 시도는 Chrome surface 접근 시간 초과로 끝났다. 추가 페이지 콘솔·리소스 오류는 확인하지 못했으며 오류가 없다고 판정하지 않았다. 변경 파일 목록은 `/private/tmp/mate-bids-implementation-files.txt`에 있다.
- 기존 변경 보존: 시작 시 tracked diff `/private/tmp/mate-bids-baseline.diff`, 해시 `/private/tmp/mate-bids-baseline.sha256`, 수정 전 컴포넌트 원본 `/private/tmp/mate-bids-before/src/components/bids/bid-filter-toolbar.tsx`.

**Implementation Checklist**

1. 백엔드 실행 테스트 이후 배포된 서비스와 실제 개찰 목록의 연동을 확인한다.
2. 미확인 상태의 동일 viewport 및 확대 비교를 수행하고 P0/P1/P2 차이를 수정한다.
3. 관련 최소 검증과 독립 리뷰 후 최종 판정한다.

final result: blocked
