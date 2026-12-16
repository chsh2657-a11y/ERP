import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { prisma } from "./prisma";

// Auth.js(NextAuth) 팀이 2025-09 Better Auth 에 합류했고, 신규 프로젝트에는 Better Auth 를 권장합니다.
// 비공개(개인용) 모드: 첫 번째로 가입한 계정만 사용할 수 있고, 그 뒤의 회원가입은 거절합니다.
// 여러 사람이 각자 가입해 쓰게 하려면 ALLOW_PUBLIC_SIGNUP=true 로 설정하세요.
const allowPublicSignup = process.env.ALLOW_PUBLIC_SIGNUP === "true";

// Vercel 에서는 BETTER_AUTH_URL 을 따로 넣지 않아도 프로덕션 도메인을 쓰도록 합니다.
const baseURL =
  process.env.BETTER_AUTH_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : undefined);

export const auth = betterAuth({
  appName: "DreamERP",
  baseURL,
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 14, // 14일
    updateAge: 60 * 60 * 24, // 하루마다 갱신
  },
  databaseHooks: {
    user: {
      create: {
        before: async () => {
          if (allowPublicSignup) return;
          if ((await prisma.user.count()) > 0) {
            throw new APIError("FORBIDDEN", {
              message: "비공개 모드입니다. 이미 소유자 계정이 있어 새 회원가입을 받지 않습니다.",
            });
          }
        },
      },
    },
  },
  // nextCookies 는 반드시 마지막 플러그인이어야 합니다 (서버 액션에서 Set-Cookie 처리).
  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
