"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmAction } from "@/components/confirm-action";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { PaymentMethod } from "@/generated/prisma/enums";
import { PAYMENT_METHOD_LABEL } from "@/lib/constants";
import { formatDate, formatKRW } from "@/lib/format";
import { addPayment, deletePayment } from "@/server/actions/master";

export function PaymentPanel({
  documentId,
  total,
  paid,
  outstanding,
  payments,
  canAdd,
}: {
  documentId: string;
  total: number;
  paid: number;
  outstanding: number;
  payments: { id: string; amount: number; paidAt: string; method: PaymentMethod; memo: string | null }[];
  canAdd: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [amount, setAmount] = useState(String(outstanding));
  const [paidAt, setPaidAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [method, setMethod] = useState<PaymentMethod>("TRANSFER");
  const [memo, setMemo] = useState("");
  const ratio = total > 0 ? Math.min(paid / total, 1) : 0;

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">입금 {Math.round(ratio * 100)}%</span>
          <span className="num">
            {formatKRW(paid)} / {formatKRW(total)}
          </span>
        </div>
        <div
          className="h-2 w-full rounded-full"
          style={{ background: "color-mix(in oklab, var(--series-1) 18%, transparent)" }}
          role="meter"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={paid}
          aria-label="입금 진행률"
        >
          <div className="h-2 rounded-full" style={{ width: `${ratio * 100}%`, background: "var(--series-1)" }} />
        </div>
        <p className="text-sm">
          미수금 <strong className="num">{formatKRW(outstanding)}</strong>
        </p>
      </div>

      {canAdd && outstanding > 0 ? (
        <form
          className="grid gap-2 rounded-md border p-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(async () => {
              const res = await addPayment({ documentId, amount: Number(amount), paidAt, method, memo });
              if (!res.ok) return void toast.error(res.error);
              toast.success("입금을 등록했습니다.");
              setMemo("");
              setAmount("");
            });
          }}
        >
          <div className="space-y-1">
            <Label htmlFor="pay-amount">입금액</Label>
            <Input id="pay-amount" type="number" min="1" max={outstanding} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="pay-date">입금일</Label>
            <Input id="pay-date" type="date" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>결제수단</Label>
            <Select value={method} onValueChange={(v) => setMethod(v as PaymentMethod)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map((m) => (
                  <SelectItem key={m} value={m}>
                    {PAYMENT_METHOD_LABEL[m]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="pay-memo">메모</Label>
            <Input id="pay-memo" value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="예) 잔금" />
          </div>
          <div className="flex gap-2 sm:col-span-2">
            <Button type="submit" size="sm" disabled={pending}>
              <Plus /> 입금 등록
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setAmount(String(outstanding))}>
              잔액 전체
            </Button>
          </div>
        </form>
      ) : null}

      {payments.length ? (
        <ul className="divide-y rounded-md border">
          {payments.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
              <span>
                <span className="num font-medium">{formatKRW(p.amount)}</span>
                <span className="ml-2 text-muted-foreground">
                  {formatDate(p.paidAt)} · {PAYMENT_METHOD_LABEL[p.method]}
                  {p.memo ? ` · ${p.memo}` : ""}
                </span>
              </span>
              <ConfirmAction
                trigger={
                  <Button variant="ghost" size="icon-sm" aria-label="입금 내역 삭제">
                    <Trash2 />
                  </Button>
                }
                title="입금 내역을 삭제할까요?"
                destructive
                confirmLabel="삭제"
                action={() => deletePayment(p.id)}
                successMessage="입금 내역을 삭제했습니다."
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">등록된 입금 내역이 없습니다.</p>
      )}
    </div>
  );
}
