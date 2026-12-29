# Mate Web Reference

Mate의 운영 화면입니다. `mate-frontend`의 화면 구조에서 시작했고, 2026-12-25부터 [mate-bid.com](https://mate-bid.com)으로 공개하고 있습니다.

| 브랜치 | 화면 | 연결하는 Backend |
| --- | --- | --- |
| `dev` | 테스트 화면 | `https://api-test.mate-bid.com` |
| `main` | 운영 화면 `https://mate-bid.com` | `https://api.mate-bid.com` |

작업 PR은 `dev`로 보내고, 테스트 화면에서 확인한 뒤 `dev`를 `main`으로 합쳐 운영에 배포합니다. 배포는 `mate-infra`의 `ops/web/deploy-web.sh`로 합니다. 합치기만 해서는 배포되지 않습니다.

- 기준 원본: `mate-pjt/mate-frontend`
- 기준 commit: `71a109975f12a38ddf6e84a118389308c3321241`
- 원본 remote: fetch 전용 `upstream`
- 변경 remote: `mate-pjt/mate-web-reference`

작업 목적과 페이지별 인수인계 기준은 [REFERENCE_IMPLEMENTATION.md](REFERENCE_IMPLEMENTATION.md)를 참고하세요.
