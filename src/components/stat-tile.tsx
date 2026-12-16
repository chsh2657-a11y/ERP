import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function StatTile({
  label,
  value,
  hint,
  delta,
  upIsGood = true,
  icon,
  className,
}: {
  label: string;
  value: string;
  hint?: React.ReactNode;
  /** 전기 대비 변화율 (0.12 = +12%) */
  delta?: number | null;
  upIsGood?: boolean;
  icon?: React.ReactNode;
  className?: string;
}) {
  const hasDelta = delta != null && Number.isFinite(delta);
  const up = (delta ?? 0) >= 0;
  const good = up === upIsGood;
  return (
    <Card className={cn("gap-2 p-5", className)}>
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>{label}</span>
        {icon}
      </div>
      <div className="text-2xl font-semibold tracking-tight">{value}</div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        {hasDelta ? (
          <span
            className="inline-flex items-center gap-0.5 font-medium"
            style={{ color: good ? "var(--delta-up)" : "var(--status-critical)" }}
          >
            {up ? <ArrowUpRight className="size-3.5" aria-hidden /> : <ArrowDownRight className="size-3.5" aria-hidden />}
            {up ? "+" : ""}
            {Math.round((delta ?? 0) * 100)}%
          </span>
        ) : null}
        {hint}
      </div>
    </Card>
  );
}
