"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { FileCheck, Plus, Save, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { SignatureField } from "@/components/signature-pad";
import type { DocumentType } from "@/lib/enums";
import { useNavHint } from "@/components/app-shell/nav-hint";
import { calcLine, calcTotals } from "@/lib/calc";
import { DOCUMENT_TYPE_META, DOCUMENT_TYPES, NONE, VAT_MODE_LABEL } from "@/lib/constants";
import { formatKRW } from "@/lib/format";
import { documentSchema, type DocumentFormInput, type DocumentFormValues } from "@/lib/validators";
import { saveDocument } from "@/data/actions";
import type { DocumentView } from "@/data/dto";
import type { EditorOptions } from "@/data/queries";
import { DocumentPreview } from "./document-preview";
import { CONTRACT_TERMS_TEMPLATE, addDays, isoDay as iso } from "@/lib/document-defaults";

function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-xs text-destructive">{message}</p> : null;
}

export function DocumentEditor({
  documentId,
  number,
  status,
  initialValues,
  options,
}: {
  documentId?: string;
  number?: string;
  status?: "DRAFT" | "ISSUED" | "CANCELED";
  initialValues: DocumentFormInput;
  options: EditorOptions;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const form = useForm<DocumentFormInput, unknown, DocumentFormValues>({
    resolver: zodResolver(documentSchema),
    defaultValues: initialValues,
  });
  const { control, register, setValue, formState } = form;
  const { fields, append, remove } = useFieldArray({ control, name: "lines" });
  const values = useWatch({ control }) as DocumentFormInput;

  const type = (values.type ?? initialValues.type) as DocumentType;
  useNavHint(DOCUMENT_TYPE_META[type]?.route);
  const meta = DOCUMENT_TYPE_META[type];
  const vatMode = values.vatMode ?? "EXCLUSIVE";
  const lines = (values.lines ?? []).map((l) => ({
    quantity: Number(l?.quantity) || 0,
    unitPrice: Number(l?.unitPrice) || 0,
  }));
  const totals = calcTotals(lines, vatMode);
  const client = options.clients.find((c) => c.id === values.clientId) ?? null;
  const projects = options.projects.filter(
    (p) => !values.clientId || values.clientId === NONE || !p.clientId || p.clientId === values.clientId,
  );

  const preview: DocumentView = {
    type,
    number: number ?? `${meta.prefix}-${(values.issueDate ?? "").slice(0, 4)}-????`,
    title: values.title || "(제목 없음)",
    status: status ?? "DRAFT",
    issueDate: values.issueDate || iso(new Date()),
    dueDate: values.dueDate || null,
    validUntil: values.validUntil || null,
    vatMode,
    supplyAmount: totals.supplyAmount,
    vatAmount: totals.vatAmount,
    totalAmount: totals.totalAmount,
    notes: values.notes,
    contractStart: values.contractStart || null,
    contractEnd: values.contractEnd || null,
    terms: values.terms,
    supplierSignature: values.supplierSignature || null,
    clientSignature: values.clientSignature || null,
    clientSignerName: values.clientSignerName || null,
    clientSignedAt: null,
    receiptType: Boolean(values.receiptType),
    taxInvoiceReceived: Boolean(values.taxInvoiceReceived),
    project: (() => {
      const p = options.projects.find((x) => x.id === values.projectId);
      return p ? { code: p.code, name: p.name } : null;
    })(),
    // 구매내역서는 거래처(구매처)가 공급자, 내 사업장이 공급받는자입니다.
    supplier: type === "PURCHASE" ? (client ?? { name: "(구매처 미지정)" }) : options.supplier,
    client: type === "PURCHASE" ? options.supplier : client,
    bank: options.bank,
    lines: (values.lines ?? []).map((l, i) => {
      const r = calcLine(lines[i], vatMode);
      return {
        name: l?.name || "",
        spec: l?.spec,
        quantity: lines[i].quantity,
        unitPrice: lines[i].unitPrice,
        supplyAmount: r.supplyAmount,
        vatAmount: r.vatAmount,
        note: l?.note,
      };
    }),
  };

  const submit = (intent: "draft" | "issue") =>
    form.handleSubmit(
      (data) => {
        startTransition(async () => {
          const res = await saveDocument(documentId ?? null, data, intent);
          if (!res.ok) {
            toast.error(res.error);
            return;
          }
          toast.success(intent === "issue" ? (type === "PURCHASE" ? "구매내역서를 확정했습니다." : `${meta.label}를 발행했습니다.`) : "저장했습니다.");
          router.push(`/documents/view?id=${res.data.id}`);
        });
      },
      () => toast.error("입력값을 확인해 주세요."),
    )();

  const quickDate = (field: "validUntil" | "dueDate", days: number) =>
    setValue(field, addDays(values.issueDate ?? "", days), { shouldDirty: true });

  const formPanel = (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">기본 정보</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>문서 유형</Label>
            <Controller
              control={control}
              name="type"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange} disabled={Boolean(documentId)}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DOCUMENT_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {DOCUMENT_TYPE_META[t].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="issueDate">{type === "PURCHASE" ? "구매일" : "작성일"}</Label>
            <Input id="issueDate" type="date" {...register("issueDate")} />
            <FieldError message={formState.errors.issueDate?.message} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="title">건명</Label>
            <Input id="title" placeholder="예) 쇼핑몰 리뉴얼 디자인" {...register("title")} />
            <FieldError message={formState.errors.title?.message} />
          </div>
          <div className="space-y-1.5">
            <Label>{type === "PURCHASE" ? "구매처 (공급자)" : "거래처"}</Label>
            <Controller
              control={control}
              name="clientId"
              render={({ field }) => (
                <Select value={field.value ?? NONE} onValueChange={field.onChange}>
                  <SelectTrigger className="w-full" aria-label={type === "PURCHASE" ? "구매처" : "거래처"}>
                    <SelectValue placeholder={type === "PURCHASE" ? "구매처 선택" : "거래처 선택"} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>선택 안 함</SelectItem>
                    {options.clients.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>
          <div className="space-y-1.5">
            <Label>프로젝트</Label>
            <Controller
              control={control}
              name="projectId"
              render={({ field }) => (
                <Select value={field.value ?? NONE} onValueChange={field.onChange}>
                  <SelectTrigger className="w-full" aria-label="프로젝트">
                    <SelectValue placeholder="프로젝트 선택" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>선택 안 함</SelectItem>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.code ? `${p.code} · ` : ""}
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>

          {type === "QUOTE" ? (
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="validUntil">유효기간</Label>
              <div className="flex flex-wrap items-center gap-2">
                <Input id="validUntil" type="date" className="w-44" {...register("validUntil")} />
                {[7, 15, 30, 60].map((d) => (
                  <Button key={d} type="button" variant="outline" size="xs" onClick={() => quickDate("validUntil", d)}>
                    +{d}일
                  </Button>
                ))}
              </div>
            </div>
          ) : null}

          {type === "INVOICE" || type === "TAX_INVOICE" ? (
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="dueDate">결제기한</Label>
              <div className="flex flex-wrap items-center gap-2">
                <Input id="dueDate" type="date" className="w-44" {...register("dueDate")} />
                {[7, 14, 30].map((d) => (
                  <Button key={d} type="button" variant="outline" size="xs" onClick={() => quickDate("dueDate", d)}>
                    +{d}일
                  </Button>
                ))}
              </div>
            </div>
          ) : null}

          {type === "TAX_INVOICE" ? (
            <div className="flex items-center justify-between rounded-md border px-3 py-2 sm:col-span-2">
              <div>
                <p className="text-sm font-medium">영수 / 청구 구분</p>
                <p className="text-xs text-muted-foreground">이미 대금을 받았다면 ‘영수’, 받을 예정이면 ‘청구’</p>
              </div>
              <Controller
                control={control}
                name="receiptType"
                render={({ field }) => (
                  <div className="flex items-center gap-2 text-sm">
                    <span className={field.value ? "text-muted-foreground" : "font-medium"}>청구</span>
                    <Switch checked={Boolean(field.value)} onCheckedChange={field.onChange} aria-label="영수 여부" />
                    <span className={field.value ? "font-medium" : "text-muted-foreground"}>영수</span>
                  </div>
                )}
              />
            </div>
          ) : null}

          {type === "PURCHASE" ? (
            <div className="flex items-center justify-between rounded-md border px-3 py-2 sm:col-span-2">
              <div>
                <p className="text-sm font-medium">매입 세금계산서를 받았나요?</p>
                <p className="text-xs text-muted-foreground">받았으면 부가세 리포트에서 매입세액 공제로 계산합니다.</p>
              </div>
              <Controller
                control={control}
                name="taxInvoiceReceived"
                render={({ field }) => (
                  <Switch checked={Boolean(field.value)} onCheckedChange={field.onChange} aria-label="매입 세금계산서 수취" />
                )}
              />
            </div>
          ) : null}

          {type === "CONTRACT" ? (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="contractStart">계약 시작일</Label>
                <Input id="contractStart" type="date" {...register("contractStart")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="contractEnd">계약 종료일</Label>
                <Input id="contractEnd" type="date" {...register("contractEnd")} />
              </div>
            </>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="text-base">품목</CardTitle>
          <Controller
            control={control}
            name="vatMode"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger size="sm" className="w-36" aria-label="부가세 방식">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(["EXCLUSIVE", "INCLUSIVE", "EXEMPT"] as const).map((m) => (
                    <SelectItem key={m} value={m}>
                      {VAT_MODE_LABEL[m]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </CardHeader>
        <CardContent className="space-y-3">
          {fields.map((f, index) => {
            const r = calcLine(lines[index] ?? { quantity: 0, unitPrice: 0 }, vatMode);
            const lineErrors = formState.errors.lines?.[index];
            return (
              <div key={f.id} className="rounded-md border p-3">
                <div className="grid gap-2 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <Label className="sr-only">품목 불러오기</Label>
                    <Controller
                      control={control}
                      name={`lines.${index}.itemId`}
                      render={({ field }) => (
                        <Select
                          value={field.value ?? NONE}
                          onValueChange={(v) => {
                            field.onChange(v);
                            const item = options.items.find((i) => i.id === v);
                            if (item) {
                              setValue(`lines.${index}.name`, item.name);
                              setValue(`lines.${index}.spec`, item.spec ?? "");
                              setValue(`lines.${index}.unitPrice`, item.unitPrice);
                            }
                          }}
                        >
                          <SelectTrigger size="sm" className="w-full">
                            <SelectValue placeholder="품목 마스터에서 불러오기" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={NONE}>직접 입력</SelectItem>
                            {options.items.map((i) => (
                              <SelectItem key={i.id} value={i.id}>
                                {i.name} · {formatKRW(i.unitPrice)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>
                  <Input
                    className="sm:col-span-4"
                    placeholder="품목명"
                    aria-label="품목명"
                    {...register(`lines.${index}.name`)}
                  />
                  <Input className="sm:col-span-3" placeholder="규격" aria-label="규격" {...register(`lines.${index}.spec`)} />
                  <div className="sm:col-span-2">
                    <Input type="number" step="any" min="0" aria-label="수량" placeholder="수량" {...register(`lines.${index}.quantity`)} />
                  </div>
                  <div className="sm:col-span-3">
                    <Input type="number" step="1" min="0" aria-label="단가" placeholder="단가" {...register(`lines.${index}.unitPrice`)} />
                  </div>
                  <Input className="sm:col-span-4" placeholder="비고(선택)" aria-label="비고" {...register(`lines.${index}.note`)} />
                  <div className="flex items-center justify-end gap-2 sm:col-span-3">
                    <span className="num text-sm font-medium">{formatKRW(r.total)}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`${index + 1}번째 품목 삭제`}
                      disabled={fields.length === 1}
                      onClick={() => remove(index)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </div>
                <FieldError message={lineErrors?.name?.message ?? lineErrors?.quantity?.message ?? lineErrors?.unitPrice?.message} />
              </div>
            );
          })}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => append({ itemId: NONE, name: "", spec: "", quantity: 1, unitPrice: 0, note: "" })}
          >
            <Plus /> 품목 추가
          </Button>
          <dl className="ml-auto grid max-w-xs grid-cols-2 gap-y-1 pt-2 text-sm">
            <dt className="text-muted-foreground">공급가액</dt>
            <dd className="num text-right">{formatKRW(totals.supplyAmount)}</dd>
            <dt className="text-muted-foreground">부가세</dt>
            <dd className="num text-right">{formatKRW(totals.vatAmount)}</dd>
            <dt className="font-semibold">합계</dt>
            <dd className="num text-right font-semibold">{formatKRW(totals.totalAmount)}</dd>
          </dl>
        </CardContent>
      </Card>

      {type === "CONTRACT" ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">계약 조건 · 전자 서명</CardTitle>
            <Button type="button" variant="ghost" size="sm" onClick={() => setValue("terms", CONTRACT_TERMS_TEMPLATE)}>
              표준 조건 불러오기
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <Textarea rows={9} className="text-sm leading-relaxed" {...register("terms")} />
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>공급자 서명</Label>
                <Controller
                  control={control}
                  name="supplierSignature"
                  render={({ field }) => <SignatureField label="공급자" value={field.value} onChange={field.onChange} />}
                />
              </div>
              <div className="space-y-1.5">
                <Label>수급자 서명 (대면 서명 시)</Label>
                <Controller
                  control={control}
                  name="clientSignature"
                  render={({ field }) => <SignatureField label="수급자" value={field.value} onChange={field.onChange} />}
                />
                <Input placeholder="수급자 서명인 이름" aria-label="수급자 서명인 이름" {...register("clientSignerName")} />
                <p className="text-xs text-muted-foreground">발행 후 문서 화면의 ‘대면 서명 받기’로도 서명을 받을 수 있습니다.</p>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">비고</CardTitle>
        </CardHeader>
        <CardContent>
          <Textarea rows={3} placeholder="문서 하단에 표시할 안내 문구" {...register("notes")} />
        </CardContent>
      </Card>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="sticky top-14 z-20 -mx-4 flex flex-wrap items-center justify-between gap-2 border-b bg-background/90 px-4 py-3 backdrop-blur lg:top-0">
        <p className="text-sm text-muted-foreground">
          {meta.label} · <span className="num font-medium text-foreground">{formatKRW(totals.totalAmount)}</span>
        </p>
        <div className="flex gap-2">
          {status !== "ISSUED" ? (
            <Button type="button" variant="outline" disabled={pending} onClick={() => submit("draft")}>
              <Save /> 임시 저장
            </Button>
          ) : null}
          <Button type="button" disabled={pending} onClick={() => submit("issue")}>
            <FileCheck /> {status === "ISSUED" ? "저장" : type === "PURCHASE" ? "확정하기" : "발행하기"}
          </Button>
        </div>
      </div>

      {/* 데스크톱: 입력 + 실시간 미리보기 2단 / 모바일: 입력 아래에 미리보기 */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {formPanel}
        <section aria-label="실시간 미리보기" className="xl:sticky xl:top-20 xl:self-start xl:max-h-[calc(100svh-6rem)] xl:overflow-y-auto">
          <p className="mb-2 text-sm font-medium text-muted-foreground">실시간 미리보기</p>
          <div className="rounded-lg bg-muted/50 p-2 sm:p-4">
            <DocumentPreview doc={preview} className="shadow-md" />
          </div>
        </section>
      </div>
    </div>
  );
}
