import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

// Next.js 16: middleware → proxy (Node.js 런타임 고정).
// 여기서는 세션 쿠키 존재 여부만 빠르게 확인해 낙관적으로 리다이렉트하고,
// 실제 권한 검사는 각 페이지/서버 액션의 requireCompany()에서 수행합니다.
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    const url = new URL("/sign-in", request.url);
    url.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/documents/:path*",
    "/clients/:path*",
    "/projects/:path*",
    "/items/:path*",
    "/receivables/:path*",
    "/expenses/:path*",
    "/reports/:path*",
    "/settings/:path*",
  ],
};
