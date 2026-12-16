import { formatCompactKRW } from "@/lib/format";

/** 단일 계열 가로 막대 목록 (범례 없음, 값은 막대 끝에 표시) */
export function BarList({ items }: { items: { name: string; amount: number }[] }) {
  const max = Math.max(...items.map((i) => i.amount), 1);
  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <li key={item.name} className="space-y-1" title={`${item.name}: ${item.amount.toLocaleString("ko-KR")}원`}>
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="truncate">{item.name}</span>
            <span className="num shrink-0 text-muted-foreground">{formatCompactKRW(item.amount)}</span>
          </div>
          <div className="h-2 w-full rounded-full bg-muted">
            <div
              className="h-2 rounded-full"
              style={{ width: `${Math.max((item.amount / max) * 100, 2)}%`, background: "var(--series-1)" }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
