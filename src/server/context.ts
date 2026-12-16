import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/** 요청 단위로 캐시되는 세션 조회 (React cache) */
export const getSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});

export const requireUser = cache(async () => {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  return session.user;
});

/** 로그인 사용자 + 사업자(Company). 최초 접근 시 기본 사업장을 만듭니다. */
export const requireCompany = cache(async () => {
  const user = await requireUser();
  let company = await prisma.company.findUnique({ where: { ownerId: user.id } });
  if (!company) {
    company = await prisma.company.create({
      data: { ownerId: user.id, name: `${user.name}의 사업장`, email: user.email },
    });
  }
  return { user, company };
});

/** 서버 액션용: 리다이렉트 대신 에러를 던집니다. */
export async function companyIdForAction() {
  const session = await getSession();
  if (!session) throw new Error("로그인이 필요합니다.");
  const company = await prisma.company.findUnique({
    where: { ownerId: session.user.id },
    select: { id: true },
  });
  if (!company) throw new Error("사업자 정보가 없습니다. 설정에서 먼저 등록해 주세요.");
  return company.id;
}
