// Prisma ORM 7.10+ 는 CLI 설정 파일 이름으로 prisma7.config.ts 를 사용합니다.
// (7.10 미만은 prisma.config.ts) — `prisma init` 이 생성한 파일을 기반으로 합니다.
import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // 마이그레이션은 커넥션 풀러를 거치지 않는 직접 연결(DIRECT_URL)을 우선 사용합니다 (예: Neon).
    // (Vercel 의 Neon 연동은 DATABASE_URL_UNPOOLED 이름으로 넣어 줍니다)
    url: process.env["DIRECT_URL"] ?? process.env["DATABASE_URL_UNPOOLED"] ?? process.env["DATABASE_URL"],
  },
});
