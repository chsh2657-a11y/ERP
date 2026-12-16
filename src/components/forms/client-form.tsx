"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { clientSchema } from "@/lib/validators";
import { saveClient } from "@/server/actions/master";
import { Field } from "./entity-dialog";

type Input = z.input<typeof clientSchema>;
type Output = z.output<typeof clientSchema>;

export function ClientForm({
  id,
  defaultValues,
  onDone,
}: {
  id?: string;
  defaultValues?: Partial<Record<keyof Input, string | null>>;
  onDone: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const clean = Object.fromEntries(Object.entries(defaultValues ?? {}).map(([k, v]) => [k, v ?? ""])) as Input;
  const { register, handleSubmit, formState } = useForm<Input, unknown, Output>({
    resolver: zodResolver(clientSchema),
    defaultValues: { ...clean, name: clean.name ?? "" },
  });
  const e = formState.errors;
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={handleSubmit((values) =>
        startTransition(async () => {
          const res = await saveClient(id ?? null, values);
          if (!res.ok) return void toast.error(res.error);
          toast.success(id ? "거래처를 수정했습니다." : "거래처를 등록했습니다.");
          onDone();
        }),
      )}
    >
      <Field label="거래처명 *" htmlFor="c-name" error={e.name?.message} className="sm:col-span-2">
        <Input id="c-name" {...register("name")} placeholder="(주)드림커머스" />
      </Field>
      <Field label="사업자등록번호" htmlFor="c-bizno" error={e.bizNo?.message}>
        <Input id="c-bizno" {...register("bizNo")} placeholder="123-45-67890" inputMode="numeric" />
      </Field>
      <Field label="대표자" htmlFor="c-ceo">
        <Input id="c-ceo" {...register("ceoName")} />
      </Field>
      <Field label="담당자" htmlFor="c-contact">
        <Input id="c-contact" {...register("contactName")} />
      </Field>
      <Field label="연락처" htmlFor="c-phone">
        <Input id="c-phone" {...register("phone")} placeholder="010-0000-0000" />
      </Field>
      <Field label="이메일" htmlFor="c-email" error={e.email?.message} className="sm:col-span-2">
        <Input id="c-email" type="email" {...register("email")} />
      </Field>
      <Field label="주소" htmlFor="c-addr" className="sm:col-span-2">
        <Input id="c-addr" {...register("address")} />
      </Field>
      <Field label="업태" htmlFor="c-type">
        <Input id="c-type" {...register("bizType")} placeholder="서비스업" />
      </Field>
      <Field label="종목" htmlFor="c-item">
        <Input id="c-item" {...register("bizItem")} placeholder="소프트웨어 개발" />
      </Field>
      <Field label="메모" htmlFor="c-memo" className="sm:col-span-2">
        <Textarea id="c-memo" rows={2} {...register("memo")} />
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
