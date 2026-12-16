import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // create-next-app@16.5 기본값: Cache Components + Partial Prefetching + React Compiler
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // PDF 생성 라우트에서 fs 로 읽는 한글 폰트를 서버 번들에 포함
  outputFileTracingIncludes: {
    "/api/documents/[id]/pdf": ["./assets/fonts/**"],
    "/api/share/[token]/pdf": ["./assets/fonts/**"],
  },
};

export default nextConfig;
