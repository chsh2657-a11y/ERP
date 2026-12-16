import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { DocumentStatus, DocumentType, VatMode } from "@/generated/prisma/enums";
import { BILLABLE_TYPES, type PaymentState } from "@/lib/constants";

// Prisma Decimal/Date 를 클라이언트로 넘길 수 있는 직렬화 가능한 값으로 변환합니다.
export const num = (value: Prisma.Decimal | number | null | undefined) =>
  value == null ? 0 : Number(value);

export const iso = (value: Date | null | undefined) => (value ? value.toISOString() : null);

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

/** 미리보기·PDF·공유 페이지에서 공통으로 쓰는 문서 표현 */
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
  supplier: PartyInfo;
  client: PartyInfo | null;
  bank: BankInfo;
  lines: DocumentLineView[];
}

type CompanyLike = PartyInfo & BankInfo;

export function partyFromCompany(c: CompanyLike): PartyInfo {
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

export function partyFromClient(c: PartyInfo | null | undefined): PartyInfo | null {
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

type DocumentWithRelations = Prisma.DocumentGetPayload<{
  include: { lines: true; client: true; company: true };
}>;

export function toDocumentView(doc: DocumentWithRelations): DocumentView {
  const supplierSnapshot = doc.supplierSnapshot as (PartyInfo & BankInfo) | null;
  const clientSnapshot = doc.clientSnapshot as PartyInfo | null;
  const supplierSource: CompanyLike = supplierSnapshot ?? doc.company;
  return {
    id: doc.id,
    type: doc.type,
    number: doc.number,
    title: doc.title,
    status: doc.status,
    issueDate: doc.issueDate.toISOString(),
    dueDate: iso(doc.dueDate),
    validUntil: iso(doc.validUntil),
    vatMode: doc.vatMode,
    supplyAmount: num(doc.supplyAmount),
    vatAmount: num(doc.vatAmount),
    totalAmount: num(doc.totalAmount),
    notes: doc.notes,
    contractStart: iso(doc.contractStart),
    contractEnd: iso(doc.contractEnd),
    terms: doc.terms,
    supplierSignature: doc.supplierSignature,
    clientSignature: doc.clientSignature,
    clientSignerName: doc.clientSignerName,
    clientSignedAt: iso(doc.clientSignedAt),
    receiptType: doc.receiptType,
    supplier: partyFromCompany(supplierSource),
    client: clientSnapshot ?? partyFromClient(doc.client),
    bank: {
      bankName: supplierSource.bankName,
      bankAccount: supplierSource.bankAccount,
      bankHolder: supplierSource.bankHolder,
    },
    lines: doc.lines
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((l) => ({
        name: l.name,
        spec: l.spec,
        quantity: num(l.quantity),
        unitPrice: num(l.unitPrice),
        supplyAmount: num(l.supplyAmount),
        vatAmount: num(l.vatAmount),
        note: l.note,
      })),
  };
}

/** 오늘 날짜(UTC 자정) — @db.Date 컬럼과 비교할 때 사용 */
export function todayUTC(now = new Date()) {
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

/** 발행된 청구서에서 전환된 세금계산서인지 (수금은 원 청구서에서 관리) */
export function isLinkedTaxInvoice(doc: {
  type: DocumentType;
  source?: { type: DocumentType; status: DocumentStatus } | null;
}) {
  return doc.type === "TAX_INVOICE" && doc.source?.type === "INVOICE" && doc.source.status === "ISSUED";
}

export function paymentState(
  doc: {
    type: DocumentType;
    status: DocumentStatus;
    totalAmount: number;
    dueDate?: Date | string | null;
    linkedToInvoice?: boolean;
  },
  paid: number,
  now = new Date(),
): PaymentState {
  if (!BILLABLE_TYPES.includes(doc.type) || doc.status !== "ISSUED" || doc.linkedToInvoice) return "NA";
  if (paid >= doc.totalAmount) return "PAID";
  const due = doc.dueDate ? new Date(doc.dueDate) : null;
  if (due && due < todayUTC(now)) return "OVERDUE";
  return paid > 0 ? "PARTIAL" : "UNPAID";
}
