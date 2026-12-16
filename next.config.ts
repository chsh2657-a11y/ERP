import type { NextConfig } from "next";

// GitHub Pages(정적 호스팅)용 설정.
// - output: "export" → `next build` 가 out/ 폴더에 HTML·JS·CSS 만 만듭니다(서버 없음).
// - basePath: 저장소 이름 경로(예: /ERP). GitHub Actions 의 configure-pages 가 알려 준 값을 씁니다.
// - Cache Components·Partial Prefetching 은 정적 내보내기에서 아직 지원되지 않아 끕니다.
const basePath = process.env.BASE_PATH ?? "";

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  reactCompiler: true,
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
