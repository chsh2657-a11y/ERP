"use client";

import { Table2 } from "lucide-react";
import { useState } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { formatCompactKRW, formatKRW } from "@/lib/format";

type Month = { key: string; label: string; revenue: number; collected: number; expense: number };

// 카테고리 색은 고정 순서(슬롯 1~3)로 배정 — 필터와 무관하게 항목별 색이 유지됩니다.
const SERIES = [
  { key: "revenue", name: "매출(공급가액)", color: "var(--series-1)", kind: "bar" },
  { key: "expense", name: "지출(공급가액)", color: "var(--series-2)", kind: "bar" },
  { key: "collected", name: "수금액", color: "var(--series-3)", kind: "line" },
] as const;

function Legend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="범례">
      {SERIES.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5">
          {s.kind === "bar" ? (
            <span className="inline-block size-2.5 rounded-[3px]" style={{ background: s.color }} aria-hidden />
          ) : (
            <span className="inline-block h-0.5 w-3.5 rounded-full" style={{ background: s.color }} aria-hidden />
          )}
          {s.name}
        </li>
      ))}
    </ul>
  );
}

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: readonly { dataKey?: unknown; value?: unknown }[]; label?: unknown }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-44 rounded-md border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
      <p className="mb-1 font-medium">{String(label)}</p>
      {SERIES.map((s) => {
        const item = payload.find((p) => p.dataKey === s.key);
        return (
          <div key={s.key} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span className="inline-block size-2 rounded-full" style={{ background: s.color }} aria-hidden />
              {s.name}
            </span>
            <span className="num font-medium">{formatKRW(Number(item?.value ?? 0))}</span>
          </div>
        );
      })}
    </div>
  );
}

export function RevenueChart({ data }: { data: Month[] }) {
  const [showTable, setShowTable] = useState(false);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Legend />
        <Button variant="ghost" size="xs" onClick={() => setShowTable((v) => !v)} aria-pressed={showTable}>
          <Table2 /> {showTable ? "차트로 보기" : "표로 보기"}
        </Button>
      </div>
      {showTable ? (
        <div className="max-h-72 overflow-auto rounded-md border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-medium">월</th>
                {SERIES.map((s) => (
                  <th key={s.key} className="px-3 py-2 text-right font-medium">
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((m) => (
                <tr key={m.key} className="border-t">
                  <td className="px-3 py-1.5">{m.key}</td>
                  <td className="num px-3 py-1.5 text-right">{formatKRW(m.revenue)}</td>
                  <td className="num px-3 py-1.5 text-right">{formatKRW(m.expense)}</td>
                  <td className="num px-3 py-1.5 text-right">{formatKRW(m.collected)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="h-80 w-full xl:h-96" role="img" aria-label="최근 12개월 매출·지출·수금 추이 차트">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2} barCategoryGap="28%">
              <CartesianGrid vertical={false} stroke="var(--viz-grid)" strokeWidth={1} />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={{ stroke: "var(--viz-axis)" }}
                tick={{ fill: "var(--viz-text)", fontSize: 12 }}
              />
              <YAxis
                width={56}
                tickLine={false}
                axisLine={false}
                tick={{ fill: "var(--viz-text)", fontSize: 12 }}
                tickFormatter={(v: number) => formatCompactKRW(v)}
              />
              <Tooltip
                cursor={{ fill: "var(--muted)", opacity: 0.6 }}
                content={(props) => (
                  <ChartTooltip
                    active={props.active}
                    payload={props.payload as readonly { dataKey?: unknown; value?: unknown }[] | undefined}
                    label={props.label}
                  />
                )}
              />
              <Bar dataKey="revenue" name="매출" fill="var(--series-1)" radius={[4, 4, 0, 0]} maxBarSize={16} />
              <Bar dataKey="expense" name="지출" fill="var(--series-2)" radius={[4, 4, 0, 0]} maxBarSize={16} />
              <Line
                dataKey="collected"
                name="수금"
                type="monotone"
                stroke="var(--series-3)"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                dot={false}
                activeDot={{ r: 4, stroke: "var(--card)", strokeWidth: 2, fill: "var(--series-3)" }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
