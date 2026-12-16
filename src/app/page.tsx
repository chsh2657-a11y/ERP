import { redirect } from "next/navigation";

// 개인용(비공개) 앱이므로 소개 페이지 없이 바로 대시보드로 보냅니다.
// 로그인하지 않았다면 src/proxy.ts 가 로그인 화면으로 보냅니다.
export default function Home() {
  redirect("/dashboard");
}
