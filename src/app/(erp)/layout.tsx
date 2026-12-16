import { Suspense } from "react";
import { Brand } from "@/components/app-shell/brand";
import { MobileNav } from "@/components/app-shell/mobile-nav";
import { SidebarNav } from "@/components/app-shell/sidebar-nav";
import { ThemeToggle } from "@/components/app-shell/theme-toggle";
import { UserMenu } from "@/components/app-shell/user-menu";
import { Skeleton } from "@/components/ui/skeleton";

// Cache Components: 정적인 셸(사이드바)은 미리 렌더링되고,
// 세션에 의존하는 사용자 메뉴만 <Suspense> 안에서 요청 시점에 스트리밍됩니다.
export default function ErpLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-svh">
      <aside className="sticky top-0 hidden h-svh w-60 shrink-0 flex-col border-r bg-sidebar px-3 py-4 lg:flex">
        <div className="flex items-center justify-between px-2 pb-6">
          <Brand />
          <ThemeToggle />
        </div>
        <div className="flex-1 overflow-y-auto">
          <SidebarNav />
        </div>
        <div className="border-t pt-3">
          <Suspense fallback={<Skeleton className="h-12 w-full" />}>
            <UserMenu />
          </Suspense>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/90 px-3 backdrop-blur lg:hidden">
          <MobileNav />
          <Brand />
          <div className="ml-auto">
            <ThemeToggle />
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
