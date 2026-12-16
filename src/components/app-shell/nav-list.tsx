import Link from "next/link";
import { cn } from "@/lib/utils";
import { NAV_GROUPS } from "./nav-items";

/**
 * 메뉴 목록 (훅을 쓰지 않는 순수 컴포넌트).
 * pathname 이 null 이면 활성 표시 없이 그려서, Cache Components 의 정적 셸(Suspense fallback)로 사용합니다.
 */
export function NavList({ pathname, onNavigate }: { pathname: string | null; onNavigate?: () => void }) {
  return (
    <nav className="flex flex-col gap-5" aria-label="주 메뉴">
      {NAV_GROUPS.map((group) => (
        <div key={group.label} className="flex flex-col gap-0.5">
          <p className="px-3 pb-1 text-xs font-medium text-muted-foreground">{group.label}</p>
          {group.items.map((item) => {
            const active = pathname !== null && (pathname === item.href || pathname.startsWith(`${item.href}/`));
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors",
                  active
                    ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                    : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                )}
              >
                <Icon className="size-4" aria-hidden />
                {item.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
