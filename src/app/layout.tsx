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

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: {
    default: "DreamERP — 프리랜서·소상공인 ERP",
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
      <body className="min-h-full font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
