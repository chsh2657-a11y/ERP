import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/auth-form";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "로그인" };

export default function SignInPage() {
  return (
    <div className="space-y-4">
      {/* useSearchParams 를 쓰는 클라이언트 폼은 Suspense 경계 안에 둡니다 (Cache Components). */}
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <AuthForm mode="sign-in" />
      </Suspense>
      {/* 데모 계정 안내는 개발 서버에서만 보여 줍니다. 배포 환경에는 데모 계정을 만들지 마세요. */}
      {process.env.NODE_ENV === "development" ? (
        <p className="rounded-md border bg-background px-3 py-2 text-center text-xs text-muted-foreground">
          데모 계정{" "}
          <span className="font-medium text-foreground">demo@dreamerp.kr</span>{" "}
          / <span className="font-medium text-foreground">demo1234!</span>
          <br />(<code>npm run db:seed</code> 실행 시 생성)
        </p>
      ) : null}
    </div>
  );
}
