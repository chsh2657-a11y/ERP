import type { MetadataRoute } from "next";

// 비공개 앱: 검색엔진 수집을 막습니다(페이지마다 noindex 메타 태그도 넣음).
export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
