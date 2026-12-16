import type { MetadataRoute } from "next";

// 정적 내보내기에서도 manifest.webmanifest 로 만들어집니다. GitHub Pages 의 저장소 경로(basePath)를 붙입니다.
export const dynamic = "force-static";

const base = process.env.BASE_PATH ?? "";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "DreamERP — 나만 쓰는 장부",
    short_name: "DreamERP",
    description: "견적서·청구서·계약서·세금계산서와 거래처·수금·지출·부가세를 암호화된 개인 장부로",
    lang: "ko",
    start_url: `${base}/dashboard/`,
    scope: `${base}/`,
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#1f5fbf",
    categories: ["business", "finance", "productivity"],
    icons: [
      { src: `${base}/icon-192.png`, sizes: "192x192", type: "image/png" },
      { src: `${base}/icon-512.png`, sizes: "512x512", type: "image/png" },
      { src: `${base}/icon-maskable-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "새 청구서", url: `${base}/documents/new/?type=invoice` },
      { name: "새 견적서", url: `${base}/documents/new/?type=quote` },
      { name: "미수금 현황", url: `${base}/receivables/` },
    ],
  };
}
