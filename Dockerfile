# DreamERP — 자기 PC·NAS·서버에서 비공개로 실행하기 위한 이미지
# 기본 베이스: Node.js 26 (2026-10 부터 Active LTS), Debian 13(trixie) slim
ARG NODE_IMAGE=node:26-trixie-slim

# 1) 의존성 설치 (postinstall 에서 prisma generate 실행)
FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json prisma7.config.ts ./
COPY prisma ./prisma
RUN npm ci

# 2) 빌드
FROM ${NODE_IMAGE} AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# 빌드 중 페이지 정보 수집 단계가 lib/auth.ts 를 불러오므로 값이 있어야 합니다.
# DB 에 접속하지 않는 빌드 전용 임시 값이라 이 명령에만 넘기고 이미지에는 남기지 않습니다.
RUN npx prisma generate && \
    DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build \
    BETTER_AUTH_SECRET="$(node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("base64"))')" \
    BETTER_AUTH_URL=http://localhost:3000 \
    npx next build

# 3) 실행: 시작할 때 DB 마이그레이션을 적용한 뒤 서버를 띄웁니다.
FROM ${NODE_IMAGE} AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    NPM_CONFIG_UPDATE_NOTIFIER=false \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app ./
USER node
EXPOSE 3000
CMD ["sh", "-c", "npx prisma migrate deploy && exec npx next start -p \"$PORT\" -H \"$HOSTNAME\""]
