"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { NONE, PROJECT_STATUS_LABEL } from "@/lib/constants";
import { projectSchema } from "@/lib/validators";
import { saveProject } from "@/data/actions";
import { Field } from "./entity-dialog";

type In = z.input<typeof projectSchema>;
type Out = z.output<typeof projectSchema>;

export function ProjectForm({
  id,
  clients,
  defaultValues,
  onDone,
}: {
  id?: string;
  clients: { id: string; name: string }[];
  defaultValues?: {
    code?: string | null;
    name: string;
    clientId: string | null;
    status: "IN_PROGRESS" | "COMPLETED" | "ON_HOLD";
    startDate: string | null;
    endDate: string | null;
    budget: number | null;
    description: string | null;
  };
  onDone: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const d = (v: string | null | undefined) => (v ? v.slice(0, 10) : "");
  const { register, handleSubmit, control, formState } = useForm<In, unknown, Out>({
    resolver: zodResolver(projectSchema),
    defaultValues: {
      code: defaultValues?.code ?? "",
      name: defaultValues?.name ?? "",
      clientId: defaultValues?.clientId ?? NONE,
      status: defaultValues?.status ?? "IN_PROGRESS",
      startDate: d(defaultValues?.startDate),
      endDate: d(defaultValues?.endDate),
      budget: defaultValues?.budget ?? undefined,
      description: defaultValues?.description ?? "",
    },
  });
  const e = formState.errors;
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={handleSubmit((values) =>
        startTransition(async () => {
          const res = await saveProject(id ?? null, values);
          if (!res.ok) return void toast.error(res.error);
          toast.success(id ? "프로젝트를 수정했습니다." : "프로젝트를 등록했습니다.");
          onDone();
        }),
      )}
    >
      <Field label="프로젝트 번호" htmlFor="p-code" error={e.code?.message}>
        <Input id="p-code" placeholder="비우면 자동 (예: P-2026-001)" autoComplete="off" className="uppercase placeholder:normal-case" {...register("code")} />
      </Field>
      <Field label="프로젝트명 *" htmlFor="p-name" error={e.name?.message}>
        <Input id="p-name" {...register("name")} />
      </Field>
      <Field label="거래처">
        <Controller
          control={control}
          name="clientId"
          render={({ field }) => (
            <Select value={field.value ?? NONE} onValueChange={field.onChange}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>선택 안 함</SelectItem>
                {clients.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </Field>
      <Field label="상태">
        <Controller
          control={control}
          name="status"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(PROJECT_STATUS_LABEL) as (keyof typeof PROJECT_STATUS_LABEL)[]).map((s) => (
                  <SelectItem key={s} value={s}>
                    {PROJECT_STATUS_LABEL[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </Field>
      <Field label="시작일" htmlFor="p-start">
        <Input id="p-start" type="date" {...register("startDate")} />
      </Field>
      <Field label="종료일" htmlFor="p-end">
        <Input id="p-end" type="date" {...register("endDate")} />
      </Field>
      <Field label="예산(원)" htmlFor="p-budget" className="sm:col-span-2">
        <Input id="p-budget" type="number" min="0" {...register("budget")} />
      </Field>
      <Field label="설명" htmlFor="p-desc" className="sm:col-span-2">
        <Textarea id="p-desc" rows={3} {...register("description")} />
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
