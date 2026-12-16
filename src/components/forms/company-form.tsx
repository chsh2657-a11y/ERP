"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { SignatureField } from "@/components/signature-pad";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { companySchema } from "@/lib/validators";
import { updateCompany } from "@/data/actions";
import { Field } from "./entity-dialog";

type In = z.input<typeof companySchema>;
type Out = z.output<typeof companySchema>;

export function CompanyForm({ defaultValues }: { defaultValues: Record<keyof In, string | null | undefined> }) {
  const [pending, startTransition] = useTransition();
  const clean = Object.fromEntries(Object.entries(defaultValues).map(([k, v]) => [k, v ?? ""])) as In;
  const { register, handleSubmit, control, formState } = useForm<In, unknown, Out>({
    resolver: zodResolver(companySchema),
    defaultValues: clean,
  });
  const e = formState.errors;
  return (
    <form
      className="space-y-6"
      onSubmit={handleSubmit((values) =>
        startTransition(async () => {
          const res = await updateCompany(values);
          if (!res.ok) return void toast.error(res.error);
          toast.success("사업자 정보를 저장했습니다.");
        }),
      )}
    >
      <Card>
        <CardHeader>
          <CardTitle className="text-base">사업자 정보</CardTitle>
          <CardDescription>모든 문서의 ‘공급자’ 란과 세금계산서에 표시됩니다.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="상호 *" htmlFor="s-name" error={e.name?.message}>
            <Input id="s-name" {...register("name")} />
          </Field>
          <Field label="사업자등록번호" htmlFor="s-bizno" error={e.bizNo?.message}>
            <Input id="s-bizno" {...register("bizNo")} placeholder="123-45-67890" inputMode="numeric" />
          </Field>
          <Field label="대표자" htmlFor="s-ceo">
            <Input id="s-ceo" {...register("ceoName")} />
          </Field>
          <Field label="연락처" htmlFor="s-phone">
            <Input id="s-phone" {...register("phone")} />
          </Field>
          <Field label="이메일" htmlFor="s-email" error={e.email?.message}>
            <Input id="s-email" type="email" {...register("email")} />
          </Field>
          <Field label="주소" htmlFor="s-addr">
            <Input id="s-addr" {...register("address")} />
          </Field>
          <Field label="업태" htmlFor="s-type">
            <Input id="s-type" {...register("bizType")} placeholder="서비스업" />
          </Field>
          <Field label="종목" htmlFor="s-item">
            <Input id="s-item" {...register("bizItem")} placeholder="소프트웨어 개발·디자인" />
          </Field>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">입금 계좌</CardTitle>
          <CardDescription>청구서의 ‘입금 안내’에 자동으로 들어갑니다.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <Field label="은행" htmlFor="s-bank">
            <Input id="s-bank" {...register("bankName")} placeholder="국민은행" />
          </Field>
          <Field label="계좌번호" htmlFor="s-account">
            <Input id="s-account" {...register("bankAccount")} />
          </Field>
          <Field label="예금주" htmlFor="s-holder">
            <Input id="s-holder" {...register("bankHolder")} />
          </Field>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">기본 서명·직인</CardTitle>
          <CardDescription>새 문서의 공급자 서명으로 자동 입력됩니다.</CardDescription>
        </CardHeader>
        <CardContent>
          <Controller
            control={control}
            name="signature"
            render={({ field }) => <SignatureField label="기본" value={field.value} onChange={field.onChange} />}
          />
        </CardContent>
      </Card>
      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {pending ? "저장 중…" : "저장"}
        </Button>
      </div>
    </form>
  );
}
