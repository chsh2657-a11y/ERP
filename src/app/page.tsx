"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// 개인용 앱이므로 소개 페이지 없이 바로 대시보드(잠겨 있으면 잠금 화면)로 보냅니다.
export default function Home() {
  const router = useRouter();
  useEffect(() => router.replace("/dashboard"), [router]);
  return null;
}
