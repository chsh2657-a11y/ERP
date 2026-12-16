import type { Metadata, Viewport } from "next";
import { Noto_Sans_KR } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

const notoSansKr = Noto_Sans_KR({
  variable: "--font-noto-sans-kr",
  weight: ["400", "500", "600", "700"],
  preload: false,
  display: "swap",
});

// 콘텐츠 보안 정책: 이 사이트의 파일과 GitHub API 말고는 어디에도 연결하지 못하게 막습니다.
// (장부·토큰이 다른 곳으로 새어 나가는 것을 브라우저가 차단) 개발 서버에서는 Hot Reload 를 위해 끕니다.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  // data: 는 PDF 엔진이 내장 WebAssembly 를 읽을 때만 씁니다(밖으로 보내는 연결이 아님).
  "connect-src 'self' data: https://api.github.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join("; ");

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  manifest: `${process.env.BASE_PATH ?? ""}/manifest.webmanifest`,
  title: {
    default: "DreamERP — 나만 쓰는 장부",
    template: "%s · DreamERP",
  },
  description:
    "견적서·청구서·계약서·세금계산서부터 거래처·프로젝트·수금·지출·부가세 리포트까지 한 곳에서 관리하는 웹 ERP",
  applicationName: "DreamERP",
  appleWebApp: { capable: true, title: "DreamERP", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#16171c" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${notoSansKr.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        {process.env.NODE_ENV === "production" ? <meta httpEquiv="Content-Security-Policy" content={CSP} /> : null}
        <meta name="referrer" content="no-referrer" />
      </head>
      <body className="min-h-full font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
