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
    url: process.env["DATABASE_URL"],
  },
});
