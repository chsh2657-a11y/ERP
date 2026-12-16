import { Brand } from "@/components/app-shell/brand";
import { MobileNav } from "@/components/app-shell/mobile-nav";
import { SessionButtons, SessionMenu } from "@/components/app-shell/session-menu";
import { SidebarNav } from "@/components/app-shell/sidebar-nav";
import { ThemeToggle } from "@/components/app-shell/theme-toggle";
import { AppGate } from "@/components/vault/app-gate";

// GitHub Pages(정적 사이트) 판: 화면은 미리 만들어 두고, 장부는 잠금을 푼 뒤 브라우저 안에서만 읽습니다.
// 잠겨 있으면 AppGate 가 첫 화면(새로 시작·불러오기) 또는 잠금 화면을 대신 보여 줍니다.
export default function ErpLayout({ children }: LayoutProps<"/">) {
  return (
    <AppGate>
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
            <SessionMenu />
          </div>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/90 px-3 backdrop-blur lg:hidden">
            <MobileNav />
            <Brand />
            <div className="ml-auto flex items-center gap-1">
              <SessionButtons />
              <ThemeToggle />
            </div>
          </header>
          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-6 lg:px-8 lg:py-8">{children}</main>
        </div>
      </div>
    </AppGate>
  );
}
