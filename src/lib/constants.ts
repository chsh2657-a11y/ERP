import type {
  DocumentStatus,
  DocumentType,
  PaymentMethod,
  ProjectStatus,
  VatMode,
} from "@/lib/enums";

export const DOCUMENT_TYPES: DocumentType[] = ["QUOTE", "INVOICE", "CONTRACT", "TAX_INVOICE", "PURCHASE"];

/** 매출 쪽 문서 (내가 공급자) */
export const SALES_TYPES: DocumentType[] = ["QUOTE", "INVOICE", "CONTRACT", "TAX_INVOICE"];

export const DOCUMENT_TYPE_META: Record<
  DocumentType,
  { label: string; short: string; prefix: string; slug: string; route: string; description: string }
> = {
  QUOTE: {
    label: "견적서",
    short: "견적",
    prefix: "Q",
    slug: "quote",
    route: "/quotes",
    description: "유효기간과 함께 고객에게 금액을 제안합니다.",
  },
  INVOICE: {
    label: "청구서",
    short: "청구",
    prefix: "INV",
    slug: "invoice",
    route: "/invoices",
    description: "입금 계좌와 결제기한을 안내하고 수금을 추적합니다.",
  },
  CONTRACT: {
    label: "계약서",
    short: "계약",
    prefix: "CT",
    slug: "contract",
    route: "/contracts",
    description: "계약 조건과 공급자·수급자 전자 서명을 받습니다.",
  },
  TAX_INVOICE: {
    label: "세금계산서",
    short: "세금",
    prefix: "TAX",
    slug: "tax-invoice",
    route: "/tax-invoices",
    description: "사업자등록번호·업태·종목이 포함된 세금계산서 양식입니다.",
  },
  PURCHASE: {
    label: "구매내역서",
    short: "구매",
    prefix: "PUR",
    slug: "purchase",
    route: "/purchases",
    description: "매입처에서 산 자재·외주 내역을 품목별로 정리합니다. 확정하면 매입으로 집계됩니다.",
  },
};

export function documentTypeFromSlug(slug: string | undefined | null): DocumentType | undefined {
  if (!slug) return undefined;
  const upper = slug.toUpperCase().replace(/-/g, "_");
  return (DOCUMENT_TYPES as string[]).includes(upper) ? (upper as DocumentType) : undefined;
}

export const DOCUMENT_STATUS_LABEL: Record<DocumentStatus, string> = {
  DRAFT: "작성중",
  ISSUED: "발행",
  CANCELED: "취소",
};

/** 구매내역서는 '발행' 대신 '확정'이라고 부릅니다. */
export function documentStatusLabel(status: DocumentStatus, type?: DocumentType) {
  if (type === "PURCHASE" && status === "ISSUED") return "확정";
  return DOCUMENT_STATUS_LABEL[status];
}

/** 프로젝트 번호 형식: P-2026-001 */
export const PROJECT_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,23}$/;

/** 청구 성격의 문서(수금 대상) */
export const BILLABLE_TYPES: DocumentType[] = ["INVOICE", "TAX_INVOICE"];

export type PaymentState = "UNPAID" | "PARTIAL" | "PAID" | "OVERDUE" | "NA";

export const PAYMENT_STATE_LABEL: Record<PaymentState, string> = {
  UNPAID: "미수",
  PARTIAL: "부분입금",
  PAID: "입금완료",
  OVERDUE: "연체",
  NA: "-",
};

export const VAT_MODE_LABEL: Record<VatMode, string> = {
  EXCLUSIVE: "부가세 별도",
  INCLUSIVE: "부가세 포함",
  EXEMPT: "면세·영세",
};

export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = {
  IN_PROGRESS: "진행중",
  COMPLETED: "완료",
  ON_HOLD: "보류",
};

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  TRANSFER: "계좌이체",
  CARD: "카드",
  CASH: "현금",
  OTHER: "기타",
};

export const EXPENSE_CATEGORIES = [
  "외주비",
  "소프트웨어·구독",
  "장비·비품",
  "임차료",
  "교통·출장",
  "식대·접대",
  "광고·마케팅",
  "통신비",
  "기타",
] as const;

/** 거래처가 없을 때 쓰는 비어 있는 선택값 (Radix Select 는 빈 문자열 value 를 허용하지 않음) */
export const NONE = "__none__";
