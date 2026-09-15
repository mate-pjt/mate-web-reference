# 테스트 Backend와 로컬 HTTPS 개발

프론트는 Mac에서 실행하고 브라우저는 `https://local.mate-bid.com:3000`으로 접속한다.
API는 `https://api-test.mate-bid.com`을 사용한다. 두 주소를 HTTPS의 같은 사이트로 맞춰
Backend의 host-only, HttpOnly, SameSite=Lax 쿠키 정책을 유지한다.

## 최초 설정

1. `brew install mkcert`로 도구를 설치한다.
2. `sudo nano /etc/hosts`로 기존 내용은 유지하고 `127.0.0.1 local.mate-bid.com`을 추가한다.
3. `mkcert -install`로 개발 CA를 신뢰하도록 등록한다. 관리자 비밀번호가 필요할 수 있다.
4. 프로젝트 루트에서 인증서를 생성한다.

```sh
mkdir -p .certificates
mkcert -key-file .certificates/local-key.pem -cert-file .certificates/local.pem local.mate-bid.com
chmod 600 .certificates/local-key.pem
```

인증서 개인키와 mkcert CA 개인키는 공유하거나 Git에 커밋하지 않는다.
팀원은 각자의 컴퓨터에서 인증서를 생성한다. hosts 설정은 해당 컴퓨터에만 적용된다.

`.env.local`에 다음 항목을 설정한다. `.env.example`은 실행 설정이 아니다.

```dotenv
NEXT_PUBLIC_MATE_API_BASE_URL=https://api-test.mate-bid.com
```

## 실행

기존 3000번 포트 개발 서버를 종료한 뒤 프로젝트 루트에서 실행한다.

```sh
pnpm dev:https
```

브라우저에서 `https://local.mate-bid.com:3000`으로 접속한다.
서버는 127.0.0.1에만 바인딩하므로 외부 기기에 공개되지 않는다.
코드 수정 시 개발 서버의 자동 갱신은 그대로 동작한다.

## Backend 설정 계약

- 테스트 `mate.auth.http.frontend-origin`: `https://local.mate-bid.com:3000`
- Google 콜백: `https://api-test.mate-bid.com/api/v1/auth/oauth/google/callback` (변경하지 않음)
- 테스트 S3 업로드 CORS에도 로컬 HTTPS origin을 허용한다.
- Backend의 frontend-origin은 복귀 주소와 credentials CORS 허용 주소에 함께 사용된다.
  공유 테스트 환경의 설정을 변경하면 다른 개발자에게도 영향을 준다.
- localhost와 API 도메인을 섞어 로그인하지 않는다. 주소 전환 뒤 로그인은 처음부터 다시 시작한다.

참고: [Next.js HTTPS 개발 실행](https://nextjs.org/docs/app/api-reference/cli/next),
[mkcert 사용 및 개인키 주의사항](https://github.com/FiloSottile/mkcert).
