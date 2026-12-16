import Link from "next/link";
import { cn } from "@/lib/utils";

/** 링크 기반 필터 탭 (서버 컴포넌트, 쿼리스트링으로 상태 유지) */
export function FilterTabs({
  items,
  active,
}: {
  items: { label: string; href: string; value: string; count?: number }[];
  active: string;
}) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-lg bg-muted p-1" role="tablist">
      {items.map((item) => (
        <Link
          key={item.value}
          href={item.href}
          role="tab"
          aria-selected={item.value === active}
          className={cn(
            "rounded-md px-3 py-1.5 text-sm transition-colors",
            item.value === active
              ? "bg-background font-medium text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {item.label}
          {item.count != null ? <span className="ml-1 text-xs text-muted-foreground">{item.count}</span> : null}
        </Link>
      ))}
    </div>
  );
}
