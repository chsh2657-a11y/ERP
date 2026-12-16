import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "DreamERP — 프리랜서·소상공인 ERP",
    short_name: "DreamERP",
    description: "견적서·청구서·계약서·세금계산서와 거래처·수금·지출·부가세를 한 곳에서",
    lang: "ko",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#1f5fbf",
    categories: ["business", "finance", "productivity"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "새 청구서", url: "/documents/new?type=invoice" },
      { name: "새 견적서", url: "/documents/new?type=quote" },
      { name: "미수금 현황", url: "/receivables" },
    ],
  };
}
