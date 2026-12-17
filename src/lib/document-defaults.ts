import type { DocumentType } from "@/lib/enums";
import { NONE } from "@/lib/constants";
import type { DocumentFormInput } from "@/lib/validators";

// 새 문서 페이지와 편집기에서 쓰는 기본값

/** 기기의 현지 날짜 "YYYY-MM-DD" */
export const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const addDays = (base: string, days: number) => {
  const [y, m, d] = (base || isoDay(new Date())).split("-").map(Number);
  return isoDay(new Date(y, m - 1, d + days));
};

export const CONTRACT_TERMS_TEMPLATE = `제1조 (목적) 본 계약은 공급자가 수급자에게 제공하는 용역의 범위와 조건을 정함을 목적으로 한다.
제2조 (계약금액 및 지급) 계약금액은 본 계약서의 합계금액으로 하며, 착수금 30%는 계약일로부터 7일 이내에, 잔금 70%는 검수 완료 후 14일 이내에 지급한다.
제3조 (납품 및 검수) 공급자는 계약기간 내에 결과물을 납품하고, 수급자는 납품일로부터 7일 이내에 검수 결과를 통보한다.
제4조 (지식재산권) 결과물의 저작재산권은 잔금 지급이 완료된 때에 수급자에게 이전된다.
제5조 (비밀유지) 양 당사자는 계약 이행 중 알게 된 상대방의 정보를 제3자에게 누설하지 않는다.
제6조 (계약 해지) 일방이 계약을 위반하고 서면 통지 후 14일 이내에 시정하지 않으면 상대방은 계약을 해지할 수 있다.
제7조 (분쟁 해결) 본 계약에 관한 분쟁은 상호 협의로 해결하며, 협의가 되지 않으면 관할 법원에서 해결한다.`;

export function defaultDocumentValues(type: DocumentType, opts: { supplierSignature?: string | null }, preset?: { clientId?: string; projectId?: string }): DocumentFormInput {
  const today = isoDay(new Date());
  return {
    type,
    title: "",
    clientId: preset?.clientId ?? NONE,
    projectId: preset?.projectId ?? NONE,
    issueDate: today,
    dueDate: type === "INVOICE" || type === "TAX_INVOICE" ? addDays(today, 14) : "",
    validUntil: type === "QUOTE" ? addDays(today, 30) : "",
    vatMode: "EXCLUSIVE",
    notes: type === "INVOICE" ? "입금 확인 후 세금계산서를 발행해 드립니다." : "",
    contractStart: type === "CONTRACT" ? today : "",
    contractEnd: type === "CONTRACT" ? addDays(today, 60) : "",
    terms: type === "CONTRACT" ? CONTRACT_TERMS_TEMPLATE : "",
    supplierSignature: type === "PURCHASE" ? "" : (opts.supplierSignature ?? ""),
    clientSignature: "",
    clientSignerName: "",
    receiptType: false,
    taxInvoiceReceived: type === "PURCHASE" ? true : undefined,
    lines: [{ itemId: NONE, name: "", spec: "", quantity: 1, unitPrice: 0, note: "" }],
  };
}

