import type { DocumentStatus, DocumentType, PaymentMethod, ProjectStatus, VatMode } from "@/lib/enums";

// 브라우저에 저장하는 장부 데이터. 날짜만 있는 값은 "YYYY-MM-DD", 시각은 ISO 문자열입니다.
// 모든 레코드는 updatedAt 을 가지며, 두 기기의 변경을 합칠 때 더 늦게 바뀐 쪽을 씁니다.

export interface Stamp {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export interface Company {
  name: string;
  bizNo?: string | null;
  ceoName?: string | null;
  address?: string | null;
  bizType?: string | null;
  bizItem?: string | null;
  phone?: string | null;
  email?: string | null;
  bankName?: string | null;
  bankAccount?: string | null;
  bankHolder?: string | null;
  /** 기본 공급자 서명/직인 (data URL) */
  signature?: string | null;
  updatedAt: string;
}

export interface Client extends Stamp {
  name: string;
  bizNo?: string | null;
  ceoName?: string | null;
  contactName?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  bizType?: string | null;
  bizItem?: string | null;
  memo?: string | null;
}

export interface Project extends Stamp {
  clientId?: string | null;
  name: string;
  status: ProjectStatus;
  startDate?: string | null;
  endDate?: string | null;
  budget?: number | null;
  description?: string | null;
}

export interface Item extends Stamp {
  name: string;
  spec?: string | null;
  unit?: string | null;
  unitPrice: number;
  memo?: string | null;
}

export interface DocumentLine {
  itemId?: string | null;
  name: string;
  spec?: string | null;
  quantity: number;
  unitPrice: number;
  supplyAmount: number;
  vatAmount: number;
  note?: string | null;
}

export interface PartySnapshot {
  name: string;
  bizNo?: string | null;
  ceoName?: string | null;
  address?: string | null;
  bizType?: string | null;
  bizItem?: string | null;
  phone?: string | null;
  email?: string | null;
  contactName?: string | null;
  bankName?: string | null;
  bankAccount?: string | null;
  bankHolder?: string | null;
}

export interface ErpDocument extends Stamp {
  type: DocumentType;
  number: string;
  title: string;
  status: DocumentStatus;
  clientId?: string | null;
  projectId?: string | null;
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
  /** 발행 시점의 공급자·거래처 정보 (발행 뒤 거래처 정보를 바꿔도 문서는 그대로) */
  supplierSnapshot?: PartySnapshot | null;
  clientSnapshot?: PartySnapshot | null;
  /** 전환 원본 (견적서 → 청구서 등) */
  sourceId?: string | null;
  issuedAt?: string | null;
  lines: DocumentLine[];
}

export interface Payment extends Stamp {
  documentId: string;
  amount: number;
  paidAt: string;
  method: PaymentMethod;
  memo?: string | null;
}

export interface Expense extends Stamp {
  projectId?: string | null;
  vendorId?: string | null;
  category: string;
  description: string;
  spentAt: string;
  supplyAmount: number;
  vatAmount: number;
  totalAmount: number;
  hasTaxInvoice: boolean;
  memo?: string | null;
}

export const COLLECTIONS = ["clients", "projects", "items", "documents", "payments", "expenses"] as const;
export type CollectionName = (typeof COLLECTIONS)[number];

export interface Dataset {
  format: 1;
  company: Company;
  clients: Client[];
  projects: Project[];
  items: Item[];
  documents: ErpDocument[];
  payments: Payment[];
  expenses: Expense[];
  /** 삭제 기록: id → 삭제 시각. 다른 기기와 합칠 때 지운 레코드가 되살아나지 않게 합니다. */
  deleted: Record<string, string>;
}

export function emptyDataset(now = new Date().toISOString()): Dataset {
  return {
    format: 1,
    company: { name: "내 사업장", updatedAt: now },
    clients: [],
    projects: [],
    items: [],
    documents: [],
    payments: [],
    expenses: [],
    deleted: {},
  };
}
