import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { prisma } from "./prisma";

// Auth.js(NextAuth) 팀이 2025-09 Better Auth 에 합류했고, 신규 프로젝트에는 Better Auth 를 권장합니다.
export const auth = betterAuth({
  appName: "DreamERP",
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 14, // 14일
    updateAge: 60 * 60 * 24, // 하루마다 갱신
  },
  // nextCookies 는 반드시 마지막 플러그인이어야 합니다 (서버 액션에서 Set-Cookie 처리).
  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
