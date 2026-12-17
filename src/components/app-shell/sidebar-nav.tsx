"use client";

import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { useNavHintValue } from "./nav-hint";
import { NavList } from "./nav-list";
import { QuickSearch } from "./quick-search";

function ActiveNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const hint = useNavHintValue();
  // 문서 화면은 그 문서 유형의 메뉴(견적서·세금계산서 …)를 활성으로 표시합니다.
  return <NavList pathname={hint && pathname.startsWith("/documents/") ? hint : pathname} onNavigate={onNavigate} />;
}

/**
 * Next.js 16.3+ (Cache Components · Instant Navigation): usePathname 은 동적 라우트에서 요청 시점 데이터이므로
 * Suspense 경계가 필요합니다. 정적 셸에는 활성 표시 없는 메뉴가 먼저 그려지고, 활성 상태가 스트리밍됩니다.
 */
export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <QuickSearch onNavigate={onNavigate} />
      <Suspense fallback={<NavList pathname={null} onNavigate={onNavigate} />}>
        <ActiveNav onNavigate={onNavigate} />
      </Suspense>
    </div>
  );
}
