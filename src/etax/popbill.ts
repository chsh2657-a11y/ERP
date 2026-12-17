import { fromBase64, randomBytes, toBase64 } from "@/data/crypto";
import { supplierSnapshot } from "@/data/dto";
import type { Company, Dataset, ErpDocument, EtaxState, PartySnapshot, RelayPending } from "@/data/types";

// 팝빌 전자세금계산서 중계.
// 브라우저 앱은 팝빌 비밀키를 갖지 않습니다. 대신 '발행 요청 파일'을 암호화해 비공개 데이터 저장소의
// dreamerp/relay/outbox/ 에 올리면, 그 저장소의 GitHub Actions(dreamerp-etax.yml)가 팝빌 SDK 로 발행하고
// 결과를 dreamerp/relay/inbox/ 에 암호화해 올립니다. 앱은 다음 동기화 때 결과를 읽어 문서에 반영합니다.
//
// 필드 이름과 값은 팝빌 공식 SDK(npm popbill 1.64.2, Maven kr.co.linkhub:popbill-sdk 1.71.4)와
// 공식 예제(linkhub-sdk/popbill.example.django TaxinvoiceExample)를 기준으로 했습니다 (2026-12 확인).

export const RELAY_DIR = "dreamerp/relay";
export const RELAY_SCRIPT_PATH = `${RELAY_DIR}/popbill-relay.mjs`;
export const RELAY_WORKFLOW_PATH = ".github/workflows/dreamerp-etax.yml";
export const POPBILL_SDK_VERSION = "1.64.2";
export const outboxPath = (id: string) => `${RELAY_DIR}/outbox/${id}.json`;
export const inboxPath = (id: string) => `${RELAY_DIR}/inbox/${id}.json`;
export const isInboxPath = (path: string) => path.startsWith(`${RELAY_DIR}/inbox/`) && path.endsWith(".json");
export const isOutboxPath = (path: string) => path.startsWith(`${RELAY_DIR}/outbox/`) && path.endsWith(".json");
export const relayIdFromPath = (path: string) => path.slice(path.lastIndexOf("/") + 1, -".json".length);

/** 팝빌 Taxinvoice 객체 (SDK 필드 이름 그대로) */
export interface PopbillTaxinvoice {
  writeDate: string;
  chargeDirection: "정과금";
  issueType: "정발행";
  purposeType: "영수" | "청구";
  taxType: "과세";
  invoicerCorpNum: string;
  invoicerMgtKey: string;
  invoicerCorpName: string;
  invoicerCEOName: string;
  invoicerAddr: string;
  invoicerBizType: string;
  invoicerBizClass: string;
  invoicerContactName: string;
  invoicerTEL: string;
  invoicerHP: string;
  invoicerEmail: string;
  invoicerSMSSendYN: boolean;
  invoiceeType: "사업자";
  invoiceeCorpNum: string;
  invoiceeCorpName: string;
  invoiceeCEOName: string;
  invoiceeAddr: string;
  invoiceeBizType: string;
  invoiceeBizClass: string;
  invoiceeContactName1: string;
  invoiceeTEL1: string;
  invoiceeHP1: string;
  invoiceeEmail1: string;
  invoiceeSMSSendYN: boolean;
  supplyCostTotal: string;
  taxTotal: string;
  totalAmount: string;
  remark1: string;
  businessLicenseYN: boolean;
  bankBookYN: boolean;
  detailList: {
    serialNum: number;
    purchaseDT: string;
    itemName: string;
    spec: string;
    qty: string;
    unitCost: string;
    supplyCost: string;
    tax: string;
    remark: string;
  }[];
}

export type RelayRequest =
  | { v: 1; id: string; kind: "issue"; test: boolean; corpNum: string; userId: string; mgtKey: string; invoice: PopbillTaxinvoice; sendToNts: boolean; forceIssue: boolean; at: string }
  | { v: 1; id: string; kind: "status"; test: boolean; corpNum: string; userId: string; mgtKey: string; at: string }
  | { v: 1; id: string; kind: "email"; test: boolean; corpNum: string; userId: string; mgtKey: string; email: string; at: string }
  | { v: 1; id: string; kind: "check"; test: boolean; corpNum: string; userId: string; at: string };

/** 팝빌 getInfo 결과에서 앱이 쓰는 값 */
export interface PopbillInfo {
  stateCode?: number | null;
  stateDT?: string | null;
  issueDT?: string | null;
  ntsconfirmNum?: string | null;
  ntsresult?: string | null;
  ntssendDT?: string | null;
  ntsresultDT?: string | null;
  ntssendErrCode?: string | null;
}

export interface RelayResult {
  v: 1;
  id: string;
  kind: RelayRequest["kind"];
  ok: boolean;
  test: boolean;
  at: string;
  mgtKey?: string;
  code?: number | null;
  message?: string | null;
  /** issue: 이번에 새로 발행했는지(false 면 이미 발행돼 있던 것) */
  issued?: boolean;
  sentToNts?: boolean;
  ntsMessage?: string | null;
  email?: string | null;
  info?: PopbillInfo | null;
  balance?: number | null;
  unitCost?: number | null;
  cert?: string | null;
}

// ── 요청·결과 파일 암호화 (AES-256-GCM, 추가 인증 데이터 = 파일 경로) ─────────────
export interface RelayEnvelope {
  v: 1;
  iv: string;
  ct: string;
}

export function newRelayKey() {
  return toBase64(randomBytes(32));
}

async function importRelayKey(keyB64: string) {
  const raw = fromBase64(keyB64);
  if (raw.length !== 32) throw new Error("중계 키가 올바르지 않습니다.");
  return crypto.subtle.importKey("raw", raw as BufferSource, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function sealRelay(keyB64: string, value: unknown, path: string): Promise<RelayEnvelope> {
  const key = await importRelayKey(keyB64);
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv as BufferSource, additionalData: new TextEncoder().encode(path) },
    key,
    new TextEncoder().encode(JSON.stringify(value)),
  );
  return { v: 1, iv: toBase64(iv), ct: toBase64(new Uint8Array(ct)) };
}

export async function openRelay<T>(keyB64: string, env: RelayEnvelope, path: string): Promise<T> {
  const key = await importRelayKey(keyB64);
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64(env.iv) as BufferSource, additionalData: new TextEncoder().encode(path) },
    key,
    fromBase64(env.ct) as BufferSource,
  );
  return JSON.parse(new TextDecoder().decode(plain)) as T;
}

// ── 문서 → 팝빌 세금계산서 ─────────────────────────────────────
const digits = (v?: string | null) => (v ?? "").replace(/\D/g, "");
const ymd = (iso: string) => iso.slice(0, 10).replace(/-/g, "");
const text = (v?: string | null, max = 200) => (v ?? "").trim().slice(0, max);
const num = (v: number) => String(Math.round(v * 10_000) / 10_000);

export class EtaxValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EtaxValidationError";
  }
}

/** 팝빌 문서번호(MgtKey): 영문·숫자·'-'·'_' 1~24자, 사업자별로 겹치지 않아야 합니다. */
export function mgtKeyFor(doc: ErpDocument) {
  const key = doc.number.replace(/[^A-Za-z0-9_-]/g, "");
  if (!key || key.length > 24) throw new EtaxValidationError(`문서번호 ${doc.number} 는 팝빌 문서번호 규칙(영문·숫자·-·_ 24자 이내)에 맞지 않습니다.`);
  return key;
}

export function popbillCorpNum(company: Pick<Company, "bizNo">) {
  const corp = digits(company.bizNo);
  if (corp.length !== 10) throw new EtaxValidationError("설정에서 내 사업자등록번호(10자리)를 먼저 입력하세요.");
  return corp;
}

/**
 * 발행된 세금계산서를 팝빌 Taxinvoice 로 바꿉니다. 발행 시점의 공급자·거래처 정보(스냅숏)를 씁니다.
 * 필수값이 빠졌으면 EtaxValidationError 로 무엇을 채워야 하는지 알려 줍니다.
 */
export function buildTaxinvoice(doc: ErpDocument, company: Company, client: PartySnapshot | null | undefined): PopbillTaxinvoice {
  if (doc.type !== "TAX_INVOICE") throw new EtaxValidationError("세금계산서만 국세청에 발행할 수 있습니다.");
  if (doc.status !== "ISSUED") throw new EtaxValidationError("먼저 앱에서 세금계산서를 발행(확정)하세요.");
  if (doc.vatMode === "EXEMPT") {
    throw new EtaxValidationError("면세 계산서는 지원하지 않습니다. 홈택스나 팝빌 화면에서 직접 발급하세요.");
  }
  const supplier: PartySnapshot = doc.supplierSnapshot ?? supplierSnapshot(company);
  const buyer = doc.clientSnapshot ?? client;
  const corpNum = digits(supplier.bizNo);
  if (corpNum.length !== 10) throw new EtaxValidationError("공급자 사업자등록번호(10자리)가 없습니다. 설정에서 입력한 뒤 문서를 다시 발행하세요.");
  if (!text(supplier.ceoName)) throw new EtaxValidationError("공급자 대표자 이름이 없습니다.");
  if (!buyer) throw new EtaxValidationError("거래처가 지정되지 않았습니다.");
  const buyerNum = digits(buyer.bizNo);
  if (buyerNum.length !== 10) {
    throw new EtaxValidationError("거래처 사업자등록번호(10자리)가 필요합니다. 개인·외국인에게는 홈택스나 팝빌 화면에서 발급하세요.");
  }
  if (!text(buyer.ceoName)) throw new EtaxValidationError("거래처 대표자 이름이 없습니다. 거래처 정보를 채운 뒤 다시 시도하세요.");
  if (!doc.lines.length) throw new EtaxValidationError("품목이 없습니다.");
  if (doc.lines.length > 99) throw new EtaxValidationError("팝빌 세금계산서 품목은 99줄까지입니다.");
  const writeDate = ymd(doc.issueDate);
  return {
    writeDate,
    chargeDirection: "정과금",
    issueType: "정발행",
    purposeType: doc.receiptType ? "영수" : "청구",
    taxType: "과세",
    invoicerCorpNum: corpNum,
    invoicerMgtKey: mgtKeyFor(doc),
    invoicerCorpName: text(supplier.name, 200),
    invoicerCEOName: text(supplier.ceoName, 100),
    invoicerAddr: text(supplier.address, 300),
    invoicerBizType: text(supplier.bizType, 100),
    invoicerBizClass: text(supplier.bizItem, 100),
    invoicerContactName: text(supplier.contactName || supplier.ceoName, 100),
    invoicerTEL: text(supplier.phone, 20),
    invoicerHP: "",
    invoicerEmail: text(supplier.email, 100),
    invoicerSMSSendYN: false,
    invoiceeType: "사업자",
    invoiceeCorpNum: buyerNum,
    invoiceeCorpName: text(buyer.name, 200),
    invoiceeCEOName: text(buyer.ceoName, 100),
    invoiceeAddr: text(buyer.address, 300),
    invoiceeBizType: text(buyer.bizType, 100),
    invoiceeBizClass: text(buyer.bizItem, 100),
    invoiceeContactName1: text(buyer.contactName || buyer.ceoName, 100),
    invoiceeTEL1: text(buyer.phone, 20),
    invoiceeHP1: "",
    invoiceeEmail1: text(buyer.email, 100),
    invoiceeSMSSendYN: false,
    supplyCostTotal: num(doc.supplyAmount),
    taxTotal: num(doc.vatAmount),
    totalAmount: num(doc.totalAmount),
    remark1: text(doc.title, 150),
    businessLicenseYN: false,
    bankBookYN: false,
    detailList: doc.lines.map((l, i) => ({
      serialNum: i + 1,
      purchaseDT: writeDate,
      itemName: text(l.name, 100),
      spec: text(l.spec, 60),
      qty: num(l.quantity),
      unitCost: num(l.unitPrice),
      supplyCost: num(l.supplyAmount),
      tax: num(l.vatAmount),
      remark: text(l.note, 100),
    })),
  };
}

/** 세금계산서를 받을 메일 주소 (팝빌이 발행 즉시 '발행 안내' 메일을 보냅니다) */
export function etaxRecipient(doc: ErpDocument, client: PartySnapshot | null | undefined) {
  return text((doc.clientSnapshot ?? client)?.email, 100) || null;
}

// ── 데이터셋 ↔ 중계 요청·결과 ────────────────────────────────────
/** 아직 결과를 받지 않은 요청을 파일로 만듭니다(같은 id 는 같은 경로라 중복으로 올라가지 않음). */
export function pendingRelayRequests(db: Dataset): RelayRequest[] {
  const pb = db.company.popbill;
  if (!pb?.enabled) return [];
  const out: RelayRequest[] = [];
  const corpNum = (() => {
    try {
      return popbillCorpNum(db.company);
    } catch {
      return "";
    }
  })();
  const userId = pb.userId?.trim() ?? "";
  if (pb.pendingCheck && corpNum) out.push({ v: 1, id: pb.pendingCheck.id, kind: "check", test: pb.test, corpNum, userId, at: pb.pendingCheck.at });
  const clients = new Map(db.clients.map((c) => [c.id, c]));
  for (const doc of db.documents) {
    const p = doc.etax?.pending;
    if (!p) continue;
    const client = doc.clientId ? clients.get(doc.clientId) : undefined;
    try {
      const mgtKey = mgtKeyFor(doc);
      const docCorp = digits((doc.supplierSnapshot ?? db.company).bizNo);
      const base = { v: 1 as const, id: p.id, test: doc.etax!.test, corpNum: docCorp, userId, mgtKey, at: p.at };
      if (p.kind === "issue") {
        out.push({ ...base, kind: "issue", invoice: buildTaxinvoice(doc, db.company, client as PartySnapshot | undefined), sendToNts: pb.sendToNts, forceIssue: !!p.forceIssue });
      } else if (p.kind === "email") {
        if (p.email) out.push({ ...base, kind: "email", email: p.email });
      } else {
        out.push({ ...base, kind: "status" });
      }
    } catch {
      // 요청할 때 이미 검사했으므로 여기서 실패하는 일은 드뭅니다. 다음 결과 반영 때 실패로 표시됩니다.
    }
  }
  return out;
}

function infoToState(info: PopbillInfo | null | undefined): Partial<EtaxState> {
  if (!info) return {};
  return {
    stateCode: info.stateCode ?? null,
    ntsConfirmNum: info.ntsconfirmNum || null,
    ntsResult: info.ntsresult || null,
    ntsSendAt: info.ntssendDT || null,
  };
}

/** 중계 결과를 데이터에 반영합니다. 반영한 결과 id 목록을 함께 돌려줍니다. */
export function applyRelayResults(db: Dataset, results: RelayResult[], now = new Date().toISOString()) {
  let next = db;
  const applied: string[] = [];
  for (const r of results) {
    const pb = next.company.popbill;
    if (r.kind === "check") {
      if (pb) {
        next = {
          ...next,
          company: {
            ...next.company,
            popbill: {
              ...pb,
              pendingCheck: pb.pendingCheck?.id === r.id ? null : (pb.pendingCheck ?? null),
              lastCheck: { ok: r.ok, message: r.message ?? (r.ok ? "연결 정상" : "실패"), at: r.at, test: r.test, balance: r.balance ?? null, unitCost: r.unitCost ?? null, cert: r.cert ?? null },
            },
            updatedAt: now,
          },
        };
      }
      applied.push(r.id);
      continue;
    }
    const doc = next.documents.find((d) => d.etax?.pending?.id === r.id) ?? next.documents.find((d) => d.etax?.requestId === r.id);
    applied.push(r.id);
    if (!doc?.etax) continue;
    const prev = doc.etax;
    let etax: EtaxState = { ...prev, pending: prev.pending?.id === r.id ? null : (prev.pending ?? null), processedAt: r.at };
    if (r.kind === "issue") {
      etax = r.ok
        ? { ...etax, state: "issued", sentToNts: r.sentToNts ?? prev.sentToNts, message: r.ntsMessage ?? r.message ?? null, ...infoToState(r.info) }
        : { ...etax, state: "failed", message: `${r.message ?? "발행 실패"}${r.code ? ` (${r.code})` : ""}` };
    } else if (r.kind === "status") {
      etax = r.ok
        ? { ...etax, state: etax.state === "failed" && r.info ? "issued" : etax.state, message: null, ...infoToState(r.info) }
        : { ...etax, message: `상태 조회 실패: ${r.message ?? ""}${r.code ? ` (${r.code})` : ""}` };
    } else if (r.kind === "email") {
      etax = r.ok
        ? { ...etax, emailTo: r.email ?? etax.emailTo, message: `${r.email ?? ""} 로 메일을 다시 보냈습니다.` }
        : { ...etax, message: `메일 재전송 실패: ${r.message ?? ""}${r.code ? ` (${r.code})` : ""}` };
    }
    next = { ...next, documents: next.documents.map((d) => (d.id === doc.id ? { ...d, etax, updatedAt: now } : d)) };
  }
  return { db: next, applied };
}

export function hasPendingRelay(db: Dataset | null) {
  if (!db?.company.popbill?.enabled) return false;
  return Boolean(db.company.popbill.pendingCheck) || db.documents.some((d) => d.etax?.pending);
}

export type { RelayPending };
