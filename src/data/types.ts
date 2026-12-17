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
  /** 전자세금계산서 발행(팝빌) 설정 */
  popbill?: PopbillSettings | null;
  updatedAt: string;
}

/**
 * 팝빌 연동 설정. 팝빌 링크아이디·비밀키는 여기 두지 않고 데이터 저장소의 GitHub Actions 비밀값에만 둡니다.
 * relayKey 는 앱과 GitHub Actions 사이에 주고받는 요청·결과 파일을 암호화하는 키입니다.
 */
export interface PopbillSettings {
  enabled: boolean;
  /** 팝빌 테스트 환경 사용 여부 */
  test: boolean;
  /** 팝빌 회원 아이디 (선택) */
  userId?: string | null;
  /** 발행 직후 국세청 즉시 전송 */
  sendToNts: boolean;
  relayKey: string;
  installedAt?: string | null;
  /** 연결 점검 요청(처리 대기) */
  pendingCheck?: { id: string; at: string } | null;
  lastCheck?: {
    ok: boolean;
    message: string;
    at: string;
    test: boolean;
    balance?: number | null;
    unitCost?: number | null;
    cert?: string | null;
  } | null;
}

/** GitHub Actions 중계에 보낸 요청 (결과가 오면 지웁니다) */
export interface RelayPending {
  id: string;
  kind: "issue" | "status" | "email";
  at: string;
  forceIssue?: boolean;
  email?: string | null;
}

/** 전자세금계산서(팝빌) 처리 상태 */
export interface EtaxState {
  provider: "popbill";
  /** queued: 요청을 보냄(처리 대기) · issued: 팝빌 발행 완료 · failed: 실패 */
  state: "queued" | "issued" | "failed";
  requestId: string;
  test: boolean;
  requestedAt: string;
  processedAt?: string | null;
  /** 국세청 즉시 전송을 요청했는지 */
  sentToNts?: boolean;
  ntsConfirmNum?: string | null;
  stateCode?: number | null;
  ntsResult?: string | null;
  ntsSendAt?: string | null;
  emailTo?: string | null;
  message?: string | null;
  /** 중계에 보낸 뒤 아직 결과가 오지 않은 요청 */
  pending?: RelayPending | null;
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
  /** 프로젝트 번호 (예: P-2026-001). 문서·지출을 이 번호로 찾습니다. */
  code?: string | null;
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
  /** 구매내역서: 매입 세금계산서를 받았는지 (매입세액 공제 대상) */
  taxInvoiceReceived?: boolean;
  /** 세금계산서: 팝빌 전자 발행 상태 */
  etax?: EtaxState | null;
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
