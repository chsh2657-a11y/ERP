import { BILLABLE_TYPES, type PaymentState } from "@/lib/constants";
import type { DocumentStatus, DocumentType, VatMode } from "@/lib/enums";
import type { Client, Company, ErpDocument, PartySnapshot } from "./types";

export interface PartyInfo {
  name: string;
  bizNo?: string | null;
  ceoName?: string | null;
  address?: string | null;
  bizType?: string | null;
  bizItem?: string | null;
  phone?: string | null;
  email?: string | null;
  contactName?: string | null;
}

export interface BankInfo {
  bankName?: string | null;
  bankAccount?: string | null;
  bankHolder?: string | null;
}

export interface DocumentLineView {
  name: string;
  spec?: string | null;
  quantity: number;
  unitPrice: number;
  supplyAmount: number;
  vatAmount: number;
  note?: string | null;
}

/** 미리보기·PDF 에서 공통으로 쓰는 문서 표현 */
export interface DocumentView {
  id?: string;
  type: DocumentType;
  number: string;
  title: string;
  status: DocumentStatus;
  issueDate: string;
  dueDate?: string | null;
  validUntil?: string | null;
  vatMode: VatMode;
  supplyAmount: number;
  vatAmount: number;
  totalAmount: number;
  notes?: string | null;
  contractStart?: string | null;
  contractEnd?: string | null;
  terms?: string | null;
  supplierSignature?: string | null;
  clientSignature?: string | null;
  clientSignerName?: string | null;
  clientSignedAt?: string | null;
  receiptType: boolean;
  /** 구매내역서: 매입 세금계산서 수취 여부 */
  taxInvoiceReceived?: boolean;
  /** 프로젝트 번호·이름 */
  project?: { code: string | null; name: string } | null;
  /**
   * 공급자 / 공급받는자.
   * 구매내역서는 거래처(매입처)가 공급자이고 내 사업장이 공급받는자입니다.
   */
  supplier: PartyInfo;
  client: PartyInfo | null;
  bank: BankInfo;
  lines: DocumentLineView[];
}

export function partyFromCompany(c: Company | PartySnapshot): PartyInfo {
  return {
    name: c.name,
    bizNo: c.bizNo,
    ceoName: c.ceoName,
    address: c.address,
    bizType: c.bizType,
    bizItem: c.bizItem,
    phone: c.phone,
    email: c.email,
  };
}

export function partyFromClient(c: Client | PartySnapshot | null | undefined): PartyInfo | null {
  if (!c) return null;
  return {
    name: c.name,
    bizNo: c.bizNo,
    ceoName: c.ceoName,
    address: c.address,
    bizType: c.bizType,
    bizItem: c.bizItem,
    phone: c.phone,
    email: c.email,
    contactName: c.contactName,
  };
}

export function supplierSnapshot(company: Company): PartySnapshot {
  return {
    ...partyFromCompany(company),
    bankName: company.bankName,
    bankAccount: company.bankAccount,
    bankHolder: company.bankHolder,
  };
}

export function toDocumentView(
  doc: ErpDocument,
  company: Company,
  client: Client | null | undefined,
  project?: { code?: string | null; name: string } | null,
): DocumentView {
  const supplier = doc.supplierSnapshot ?? supplierSnapshot(company);
  const counterpart = doc.clientSnapshot ? partyFromClient(doc.clientSnapshot) : partyFromClient(client);
  const purchase = doc.type === "PURCHASE";
  return {
    id: doc.id,
    type: doc.type,
    number: doc.number,
    title: doc.title,
    status: doc.status,
    issueDate: doc.issueDate,
    dueDate: doc.dueDate,
    validUntil: doc.validUntil,
    vatMode: doc.vatMode,
    supplyAmount: doc.supplyAmount,
    vatAmount: doc.vatAmount,
    totalAmount: doc.totalAmount,
    notes: doc.notes,
    contractStart: doc.contractStart,
    contractEnd: doc.contractEnd,
    terms: doc.terms,
    supplierSignature: doc.supplierSignature,
    clientSignature: doc.clientSignature,
    clientSignerName: doc.clientSignerName,
    clientSignedAt: doc.clientSignedAt,
    receiptType: doc.receiptType,
    taxInvoiceReceived: doc.taxInvoiceReceived ?? false,
    project: project ? { code: project.code ?? null, name: project.name } : null,
    supplier: purchase ? (counterpart ?? { name: "(구매처 미지정)" }) : partyFromCompany(supplier),
    client: purchase ? partyFromCompany(supplier) : counterpart,
    bank: { bankName: supplier.bankName, bankAccount: supplier.bankAccount, bankHolder: supplier.bankHolder },
    lines: doc.lines.map((l) => ({
      name: l.name,
      spec: l.spec,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      supplyAmount: l.supplyAmount,
      vatAmount: l.vatAmount,
      note: l.note,
    })),
  };
}

/** 오늘 날짜 "YYYY-MM-DD" (사용자 기기의 현지 날짜) */
export function todayISO(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** 발행된 청구서에서 전환된 세금계산서인지 (수금은 원 청구서에서 관리) */
export function isLinkedTaxInvoice(
  doc: { type: DocumentType },
  source: { type: DocumentType; status: DocumentStatus } | null | undefined,
) {
  return doc.type === "TAX_INVOICE" && source?.type === "INVOICE" && source.status === "ISSUED";
}

export function paymentState(
  doc: {
    type: DocumentType;
    status: DocumentStatus;
    totalAmount: number;
    dueDate?: string | null;
    linkedToInvoice?: boolean;
  },
  paid: number,
  now = new Date(),
): PaymentState {
  if (!BILLABLE_TYPES.includes(doc.type) || doc.status !== "ISSUED" || doc.linkedToInvoice) return "NA";
  if (paid >= doc.totalAmount) return "PAID";
  if (doc.dueDate && doc.dueDate.slice(0, 10) < todayISO(now)) return "OVERDUE";
  return paid > 0 ? "PARTIAL" : "UNPAID";
}
