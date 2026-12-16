"use client";

import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next");
  const target = next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const onSubmit = (formData: FormData) => {
    const email = String(formData.get("email") ?? "");
    const password = String(formData.get("password") ?? "");
    const name = String(formData.get("name") ?? "");
    setError(null);
    startTransition(async () => {
      const res =
        mode === "sign-in"
          ? await authClient.signIn.email({ email, password })
          : await authClient.signUp.email({ email, password, name });
      if (res.error) {
        setError(res.error.message ?? "요청을 처리하지 못했습니다.");
        return;
      }
      toast.success(mode === "sign-in" ? "로그인했습니다." : "가입을 환영합니다! 사업자 정보를 먼저 입력해 주세요.");
      router.push(mode === "sign-up" ? "/settings" : target);
      router.refresh();
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">{mode === "sign-in" ? "로그인" : "무료로 시작하기"}</CardTitle>
        <CardDescription>
          {mode === "sign-in" ? "이메일과 비밀번호로 로그인하세요." : "1분이면 첫 견적서를 만들 수 있어요."}
        </CardDescription>
      </CardHeader>
      <form action={onSubmit}>
        <CardContent className="space-y-4">
          {mode === "sign-up" ? (
            <div className="space-y-1.5">
              <Label htmlFor="name">이름</Label>
              <Input id="name" name="name" required autoComplete="name" placeholder="홍길동" />
            </div>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="email">이메일</Label>
            <Input id="email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">비밀번호</Label>
            <Input
              id="password"
              name="password"
              type="password"
              required
              minLength={8}
              autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
              placeholder="8자 이상"
            />
          </div>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </CardContent>
        <CardFooter className="mt-6 flex flex-col gap-3">
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? <LoaderCircle className="animate-spin" /> : null}
            {mode === "sign-in" ? "로그인" : "가입하기"}
          </Button>
          <p className="text-sm text-muted-foreground">
            {mode === "sign-in" ? (
              <>
                계정이 없나요?{" "}
                <Link href="/sign-up" className="font-medium text-primary underline-offset-4 hover:underline">
                  회원가입
                </Link>
              </>
            ) : (
              <>
                이미 계정이 있나요?{" "}
                <Link href="/sign-in" className="font-medium text-primary underline-offset-4 hover:underline">
                  로그인
                </Link>
              </>
            )}
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
