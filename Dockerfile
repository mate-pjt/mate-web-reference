# 운영 화면 컨테이너. NEXT_PUBLIC_* 값은 빌드할 때 화면 코드에 박히므로 환경마다 이미지를 따로 만든다.
FROM node:22.20.0-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# 큰 바이너리 패키지를 받다 끊기지 않게 대기 시간을 늘린다.
RUN pnpm install --frozen-lockfile --fetch-timeout=300000 --fetch-retries=5
COPY . .
ARG NEXT_PUBLIC_MATE_API_BASE_URL
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_APP_VERSION=
# 값이 빠지면 localhost API나 예시 주소를 바라보는 화면이 만들어지므로 빌드를 멈춘다.
RUN test -n "$NEXT_PUBLIC_MATE_API_BASE_URL" && test -n "$NEXT_PUBLIC_SITE_URL"
RUN NEXT_PUBLIC_MATE_API_BASE_URL="$NEXT_PUBLIC_MATE_API_BASE_URL" \
    NEXT_PUBLIC_SITE_URL="$NEXT_PUBLIC_SITE_URL" \
    NEXT_PUBLIC_APP_VERSION="$NEXT_PUBLIC_APP_VERSION" \
    pnpm build

FROM node:22.20.0-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
# /qna는 백엔드를 부르지 않는 정적 화면이라, 백엔드가 멈춰도 화면 서버 상태만 확인한다.
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:3000/qna').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "server.js"]
