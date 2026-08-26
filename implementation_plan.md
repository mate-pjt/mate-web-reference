# MAT-150 회사 검색·소속 신청·초대·승인 테스트 프론트

status: approved
readiness: ready
repository: mate-web-reference
linear_issue: MAT-153
backend_issue: MAT-150
baseline: origin/main@b405908

## 목적

Backend MAT-150 계약을 실제 브라우저에서 검증할 수 있도록 기존 회사 찾기와 팀원 화면을 동작하는 테스트 화면으로 연결한다. Figma에 없는 화면은 현재 프로젝트의 onboarding shell, team layout, typography, color와 form 패턴을 재사용한다.

## 범위

- `/auth/company/find`: 회사명·사업자번호 검색, 결과 pagination, 인증 상태, 소속 신청 form과 대기·취소 상태
- `/my/team`: 활성 팀원과 대기 초대 목록, `팀원 / 소속 신청 / 직급 관리` 구분
- 신청 검토: 요청 메시지와 요청값을 보고 그대로 승인, 수정 후 승인, 거절
- 팀원 초대: 이름·이메일·대표자 여부·직급·preset·추가 permission·메시지, 수정·취소·재발송
- 초대 수락: 최신 내용 확인, 만료·폐기·stale·Google 이메일 불일치 표시
- 기존 permission category/leaf checklist와 position API 재사용

## UI 규칙

- 대표자를 선택하면 직급·권한 입력을 숨기고 `대표자 + 관리자` 자동 적용을 설명한다.
- 일반 신청의 새 직급은 기존 직급 선택과 직접 입력 중 하나만 활성화한다.
- 승인 화면의 role 기본값은 VIEWER이고 permission checklist는 preset 최소 권한 위에 추가 권한을 보여준다.
- 대표자 신청을 비관리자가 승인하면 Backend 메시지 `대표자 승인 권한이 없습니다.`를 이해 가능한 오류로 표시한다.
- 초대 목록은 활성 팀원 목록과 함께 상태를 구분해 보여주며, 소속 신청은 별도 tab에서 처리한다.
- 기존 회사가 없을 때 MAT-147 회사 등록으로 이동한다.
- mock 결과로 성공을 꾸미지 않고 Backend 상태를 화면의 단일 원천으로 사용한다.

## Coding steps

1. `mat150-web-step1-search-application`: 회사 검색·신청·취소와 대기 상태
2. `mat150-web-step2-review`: 신청 목록·승인 편집·거절
3. `mat150-web-step3-invitations-team`: 초대 lifecycle과 실제 팀원 목록
4. `mat150-web-step4-e2e`: Backend·PostgreSQL·Mailpit을 사용한 브라우저 E2E

각 step은 기존 feature/data/component 경계를 유지하며 API client, 화면 상태, view component를 한 파일에 몰지 않는다. 최종 브라우저 E2E에서 Backend와 실제 연동되는 전체 흐름을 확인한다.

## 제외 범위

- mate-frontend 수정
- Figma 파일 수정
- 회사 합치기·이의제기·운영자 분쟁
- 완성된 알림 페이지와 알림 설정
