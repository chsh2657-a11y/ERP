"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { itemSchema } from "@/lib/validators";
import { saveItem } from "@/server/actions/master";
import { Field } from "./entity-dialog";

type In = z.input<typeof itemSchema>;
type Out = z.output<typeof itemSchema>;

export function ItemForm({
  id,
  defaultValues,
  onDone,
}: {
  id?: string;
  defaultValues?: { name: string; spec: string | null; unit: string | null; unitPrice: number; memo: string | null };
  onDone: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const { register, handleSubmit, formState } = useForm<In, unknown, Out>({
    resolver: zodResolver(itemSchema),
    defaultValues: {
      name: defaultValues?.name ?? "",
      spec: defaultValues?.spec ?? "",
      unit: defaultValues?.unit ?? "",
      unitPrice: defaultValues?.unitPrice ?? 0,
      memo: defaultValues?.memo ?? "",
    },
  });
  const e = formState.errors;
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={handleSubmit((values) =>
        startTransition(async () => {
          const res = await saveItem(id ?? null, values);
          if (!res.ok) return void toast.error(res.error);
          toast.success(id ? "품목을 수정했습니다." : "품목을 등록했습니다.");
          onDone();
        }),
      )}
    >
      <Field label="품목명 *" htmlFor="i-name" error={e.name?.message} className="sm:col-span-2">
        <Input id="i-name" {...register("name")} placeholder="웹사이트 디자인" />
      </Field>
      <Field label="규격" htmlFor="i-spec">
        <Input id="i-spec" {...register("spec")} placeholder="반응형 10p" />
      </Field>
      <Field label="단위" htmlFor="i-unit">
        <Input id="i-unit" {...register("unit")} placeholder="식 / 개 / M/M" />
      </Field>
      <Field label="단가(원) *" htmlFor="i-price" error={e.unitPrice?.message}>
        <Input id="i-price" type="number" min="0" {...register("unitPrice")} />
      </Field>
      <Field label="메모" htmlFor="i-memo">
        <Input id="i-memo" {...register("memo")} />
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
