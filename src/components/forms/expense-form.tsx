"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { splitVat } from "@/lib/calc";
import { EXPENSE_CATEGORIES, NONE } from "@/lib/constants";
import { formatKRW } from "@/lib/format";
import { expenseSchema } from "@/lib/validators";
import { saveExpense } from "@/server/actions/master";
import { Field } from "./entity-dialog";

type In = z.input<typeof expenseSchema>;
type Out = z.output<typeof expenseSchema>;

export function ExpenseForm({
  id,
  projects,
  vendors,
  defaultValues,
  onDone,
}: {
  id?: string;
  projects: { id: string; name: string }[];
  vendors: { id: string; name: string }[];
  defaultValues?: Partial<In>;
  onDone: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const { register, handleSubmit, control, formState } = useForm<In, unknown, Out>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      category: "외주비",
      description: "",
      spentAt: new Date().toISOString().slice(0, 10),
      totalAmount: 0,
      hasTaxInvoice: true,
      projectId: NONE,
      vendorId: NONE,
      memo: "",
      ...defaultValues,
    },
  });
  const total = Number(useWatch({ control, name: "totalAmount" })) || 0;
  const hasTax = Boolean(useWatch({ control, name: "hasTaxInvoice" }));
  const split = splitVat(total, hasTax);
  const e = formState.errors;

  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={handleSubmit((values) =>
        startTransition(async () => {
          const res = await saveExpense(id ?? null, values);
          if (!res.ok) return void toast.error(res.error);
          toast.success(id ? "지출을 수정했습니다." : "지출을 등록했습니다.");
          onDone();
        }),
      )}
    >
      <Field label="분류 *">
        <Controller
          control={control}
          name="category"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EXPENSE_CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </Field>
      <Field label="지출일 *" htmlFor="e-date" error={e.spentAt?.message}>
        <Input id="e-date" type="date" {...register("spentAt")} />
      </Field>
      <Field label="내용 *" htmlFor="e-desc" error={e.description?.message} className="sm:col-span-2">
        <Input id="e-desc" {...register("description")} placeholder="예) 디자인 외주 1차" />
      </Field>
      <Field label="합계 금액(원, 부가세 포함) *" htmlFor="e-total" error={e.totalAmount?.message}>
        <Input id="e-total" type="number" min="0" {...register("totalAmount")} />
      </Field>
      <Field label="세금계산서 수취(매입세액 공제)">
        <Controller
          control={control}
          name="hasTaxInvoice"
          render={({ field }) => (
            <div className="flex h-9 items-center gap-2">
              <Switch checked={Boolean(field.value)} onCheckedChange={field.onChange} aria-label="세금계산서 수취 여부" />
              <span className="text-xs text-muted-foreground">
                공급가액 {formatKRW(split.supplyAmount)} · 세액 {formatKRW(split.vatAmount)}
              </span>
            </div>
          )}
        />
      </Field>
      <Field label="프로젝트">
        <Controller
          control={control}
          name="projectId"
          render={({ field }) => (
            <Select value={field.value ?? NONE} onValueChange={field.onChange}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>선택 안 함</SelectItem>
                {projects.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </Field>
      <Field label="거래처(매입처)">
        <Controller
          control={control}
          name="vendorId"
          render={({ field }) => (
            <Select value={field.value ?? NONE} onValueChange={field.onChange}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>선택 안 함</SelectItem>
                {vendors.map((v) => (
                  <SelectItem key={v.id} value={v.id}>
                    {v.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </Field>
      <Field label="메모" htmlFor="e-memo" className="sm:col-span-2">
        <Input id="e-memo" {...register("memo")} />
      </Field>
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button type="button" variant="ghost" onClick={onDone}>
          취소
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "저장 중…" : "저장"}
        </Button>
      </div>
    </form>
  );
}
