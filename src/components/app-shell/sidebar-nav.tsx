"use client";

import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { NavList } from "./nav-list";

function ActiveNav({ onNavigate }: { onNavigate?: () => void }) {
  return <NavList pathname={usePathname()} onNavigate={onNavigate} />;
}

/**
 * Next.js 16.3+ (Cache Components · Instant Navigation): usePathname 은 동적 라우트에서 요청 시점 데이터이므로
 * Suspense 경계가 필요합니다. 정적 셸에는 활성 표시 없는 메뉴가 먼저 그려지고, 활성 상태가 스트리밍됩니다.
 */
export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Suspense fallback={<NavList pathname={null} onNavigate={onNavigate} />}>
      <ActiveNav onNavigate={onNavigate} />
    </Suspense>
  );
}
