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
