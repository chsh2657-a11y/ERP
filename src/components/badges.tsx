import { CircleCheck, CircleDashed, CircleX, Clock, Hourglass, Landmark, LoaderCircle, OctagonExclamationPoint, TriangleAlert } from "lucide-react";
import type { EtaxState } from "@/data/types";
import type { DocumentStatus, DocumentType, ProjectStatus } from "@/lib/enums";
import {
  DOCUMENT_TYPE_META,
  documentStatusLabel,
  PAYMENT_STATE_LABEL,
  PROJECT_STATUS_LABEL,
  type PaymentState,
} from "@/lib/constants";
import { cn } from "@/lib/utils";

const base = "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs font-medium whitespace-nowrap";

const TYPE_STYLE: Record<DocumentType, string> = {
  QUOTE: "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-200",
  INVOICE: "border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-900 dark:bg-indigo-950 dark:text-indigo-200",
  CONTRACT: "border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-900 dark:bg-violet-950 dark:text-violet-200",
  TAX_INVOICE: "border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-900 dark:bg-teal-950 dark:text-teal-200",
  PURCHASE: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200",
};

export function DocumentTypeBadge({ type }: { type: DocumentType }) {
  return <span className={cn(base, TYPE_STYLE[type])}>{DOCUMENT_TYPE_META[type].label}</span>;
}

export function DocumentStatusBadge({ status, type }: { status: DocumentStatus; type?: DocumentType }) {
  const Icon = status === "ISSUED" ? CircleCheck : status === "DRAFT" ? CircleDashed : CircleX;
  return (
    <span
      className={cn(
        base,
        status === "ISSUED" && "border-border bg-background text-foreground",
        status === "DRAFT" && "border-dashed border-border bg-muted text-muted-foreground",
        status === "CANCELED" && "border-border bg-muted text-muted-foreground line-through",
      )}
    >
      <Icon className="size-3" aria-hidden />
      {documentStatusLabel(status, type)}
    </span>
  );
}

// 결제 상태: 예약된 status 색 + 아이콘 + 라벨 (색만으로 의미를 전달하지 않음)
export function PaymentStateBadge({ state }: { state: PaymentState }) {
  if (state === "NA") return <span className="text-xs text-muted-foreground">-</span>;
  const config = {
    PAID: { icon: CircleCheck, color: "var(--status-good)" },
    PARTIAL: { icon: Hourglass, color: "var(--status-warning)" },
    UNPAID: { icon: Clock, color: "var(--status-serious)" },
    OVERDUE: { icon: OctagonExclamationPoint, color: "var(--status-critical)" },
  }[state];
  const Icon = config.icon;
  return (
    <span className={cn(base, "border-border bg-background text-foreground")}>
      <Icon className="size-3.5" style={{ color: config.color }} aria-hidden />
      {PAYMENT_STATE_LABEL[state]}
    </span>
  );
}

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  return (
    <span
      className={cn(
        base,
        status === "IN_PROGRESS" && "border-primary/30 bg-primary/10 text-primary",
        status === "COMPLETED" && "border-border bg-muted text-foreground",
        status === "ON_HOLD" && "border-dashed border-border bg-background text-muted-foreground",
      )}
    >
      {PROJECT_STATUS_LABEL[status]}
    </span>
  );
}

// 전자세금계산서(국세청) 처리 상태. 팝빌 중계를 거친 결과만 표시합니다.
export function EtaxBadge({ etax }: { etax?: EtaxState | null }) {
  if (!etax) return <span className="text-xs text-muted-foreground">미발행</span>;
  const test = etax.test ? " (시험)" : "";
  if (etax.state === "queued")
    return (
      <span className={cn(base, "border-dashed border-border bg-background text-foreground")}>
        <LoaderCircle className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden />
        처리 대기{test}
      </span>
    );
  if (etax.state === "failed")
    return (
      <span className={cn(base, "border-border bg-background text-foreground")}>
        <TriangleAlert className="size-3.5" style={{ color: "var(--status-critical)" }} aria-hidden />
        실패{test}
      </span>
    );
  const sent = Boolean(etax.ntsConfirmNum);
  return (
    <span className={cn(base, "border-border bg-background text-foreground")}>
      <Landmark className="size-3.5" style={{ color: sent ? "var(--status-good)" : "var(--status-warning)" }} aria-hidden />
      {sent ? "국세청 전송" : "발행 · 전송 대기"}
      {test}
    </span>
  );
}
