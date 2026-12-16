import type { MetadataRoute } from "next";

// 비공개 앱: 검색엔진 수집을 막습니다.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
