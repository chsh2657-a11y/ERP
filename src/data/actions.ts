import type { z } from "zod";
import { calcLine, splitVat } from "@/lib/calc";
import type { DocumentType } from "@/lib/enums";
import { addDays, isoDay } from "@/lib/document-defaults";
import {
  clientSchema,
  companySchema,
  documentSchema,
  expenseSchema,
  itemSchema,
  paymentSchema,
  projectSchema,
  signatureSchema,
  type DocumentFormInput,
} from "@/lib/validators";
import { isLinkedTaxInvoice, partyFromClient, supplierSnapshot } from "./dto";
import { nextDocumentNumber } from "./merge";
import { commit, getDataset } from "./session";
import type { CollectionName, Dataset, ErpDocument } from "./types";

// 서버판의 Server Actions 를 브라우저 안의 장부 변경으로 옮겼습니다.
// 금액은 저장할 때 다시 계산하고, 입력값은 같은 zod 스키마로 검증합니다.

export type ActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? object : { data: T }))
  | { ok: false; error: string };

function errorMessage(error: unknown) {
  if (error && typeof error === "object" && "issues" in error) {
    const issues = (error as { issues: { message: string }[] }).issues;
    if (issues?.[0]?.message) return issues[0].message;
  }
  if (error instanceof Error) return error.message;
  return "알 수 없는 오류가 발생했습니다.";
}

async function run<T>(fn: () => T): Promise<ActionResult<T>> {
  try {
    const data = fn();
    return (data === undefined ? { ok: true } : { ok: true, data }) as ActionResult<T>;
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

const newId = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const day = (v?: string | null) => (v ? v.slice(0, 10) : null);

function upsert<T extends { id: string }>(rows: T[], row: T) {
  const i = rows.findIndex((r) => r.id === row.id);
  if (i < 0) return [...rows, row];
  const next = [...rows];
  next[i] = row;
  return next;
}

function remove(draft: Dataset, name: CollectionName, ids: string[]) {
  const set = new Set(ids);
  const at = now();
  (draft[name] as { id: string }[]) = (draft[name] as { id: string }[]).filter((r) => !set.has(r.id));
  for (const id of ids) draft.deleted[id] = at;
}

function find<T extends { id: string }>(rows: T[], id: string, label: string) {
  const row = rows.find((r) => r.id === id);
  if (!row) throw new Error(`${label}을(를) 찾을 수 없습니다.`);
  return row;
}

function snapshots(db: Dataset, clientId?: string | null) {
  const client = clientId ? db.clients.find((c) => c.id === clientId) : null;
  return {
    supplierSnapshot: supplierSnapshot(db.company),
    clientSnapshot: client ? partyFromClient(client) : null,
  };
}

// ── 문서 ─────────────────────────────────────────────────────
export function saveDocument(id: string | null, input: DocumentFormInput, intent: "draft" | "issue") {
  return run(() => {
    const v = documentSchema.parse(input);
    const db = getDataset();
    const clientId = v.clientId && v.clientId !== "__none__" ? v.clientId : null;
    const projectId = v.projectId && v.projectId !== "__none__" ? v.projectId : null;
    if (clientId) find(db.clients, clientId, "거래처");
    if (projectId) find(db.projects, projectId, "프로젝트");

    const lines = v.lines.map((l) => {
      const amounts = calcLine(l, v.vatMode);
      return {
        itemId: l.itemId && l.itemId !== "__none__" ? l.itemId : null,
        name: l.name,
        spec: l.spec || null,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        supplyAmount: amounts.supplyAmount,
        vatAmount: amounts.vatAmount,
        note: l.note || null,
      };
    });
    const supplyAmount = lines.reduce((s, l) => s + l.supplyAmount, 0);
    const vatAmount = lines.reduce((s, l) => s + l.vatAmount, 0);
    const at = now();
    const fields = {
      title: v.title,
      clientId,
      projectId,
      issueDate: day(v.issueDate)!,
      dueDate: day(v.dueDate),
      validUntil: day(v.validUntil),
      vatMode: v.vatMode,
      supplyAmount,
      vatAmount,
      totalAmount: supplyAmount + vatAmount,
      notes: v.notes || null,
      contractStart: day(v.contractStart),
      contractEnd: day(v.contractEnd),
      terms: v.terms || null,
      supplierSignature: v.supplierSignature || null,
      clientSignature: v.clientSignature || null,
      clientSignerName: v.clientSignerName || null,
      receiptType: v.receiptType,
      lines,
    };

    let saved: ErpDocument;
    if (id) {
      const existing = find(db.documents, id, "문서");
      if (existing.status === "CANCELED") throw new Error("취소된 문서는 수정할 수 없습니다.");
      const willBeIssued = intent === "issue" || existing.status === "ISSUED";
      saved = {
        ...existing,
        ...fields,
        ...(willBeIssued ? snapshots(db, clientId) : {}),
        status: willBeIssued ? "ISSUED" : "DRAFT",
        issuedAt: willBeIssued ? (existing.issuedAt ?? at) : null,
        clientSignedAt: fields.clientSignature && !existing.clientSignedAt ? at : (existing.clientSignedAt ?? null),
        updatedAt: at,
      };
    } else {
      saved = {
        ...fields,
        id: newId(),
        type: v.type,
        number: nextDocumentNumber(db, v.type, fields.issueDate),
        status: intent === "issue" ? "ISSUED" : "DRAFT",
        issuedAt: intent === "issue" ? at : null,
        clientSignedAt: fields.clientSignature ? at : null,
        ...(intent === "issue" ? snapshots(db, clientId) : {}),
        sourceId: null,
        createdAt: at,
        updatedAt: at,
      };
    }
    commit((draft) => {
      draft.documents = upsert(draft.documents, saved);
    });
    return { id: saved.id };
  });
}

export function issueDocument(id: string) {
  return run(() => {
    const db = getDataset();
    const doc = find(db.documents, id, "문서");
    if (doc.status !== "DRAFT") throw new Error("작성중인 문서만 발행할 수 있습니다.");
    const at = now();
    commit((draft) => {
      draft.documents = upsert(draft.documents, { ...doc, ...snapshots(db, doc.clientId), status: "ISSUED", issuedAt: at, updatedAt: at });
    });
  });
}

export function cancelDocument(id: string) {
  return run(() => {
    const doc = find(getDataset().documents, id, "문서");
    if (doc.status === "CANCELED") throw new Error("이미 취소된 문서입니다.");
    commit((draft) => {
      draft.documents = upsert(draft.documents, { ...doc, status: "CANCELED", updatedAt: now() });
    });
  });
}

export function deleteDocument(id: string) {
  return run(() => {
    const db = getDataset();
    const doc = find(db.documents, id, "문서");
    if (doc.status === "ISSUED") throw new Error("발행된 문서는 먼저 취소한 뒤 삭제할 수 있습니다.");
    if (db.payments.some((p) => p.documentId === id)) throw new Error("수금 내역이 있는 문서는 삭제할 수 없습니다.");
    commit((draft) => {
      remove(draft, "documents", [id]);
      // 이 문서에서 전환된 문서의 원본 표시는 지웁니다.
      const at = now();
      draft.documents = draft.documents.map((d) => (d.sourceId === id ? { ...d, sourceId: null, updatedAt: at } : d));
    });
  });
}

/** 복제 및 유형 전환(견적서 → 청구서/계약서/세금계산서) */
export function copyDocument(id: string, targetType?: DocumentType) {
  return run(() => {
    const db = getDataset();
    const src = find(db.documents, id, "문서");
    const type = targetType ?? src.type;
    const issueDate = isoDay(new Date());
    const at = now();
    const created: ErpDocument = {
      id: newId(),
      type,
      number: nextDocumentNumber(db, type, issueDate),
      title: src.title,
      status: "DRAFT",
      clientId: src.clientId ?? null,
      projectId: src.projectId ?? null,
      issueDate,
      dueDate: type === "INVOICE" || type === "TAX_INVOICE" ? addDays(issueDate, 14) : null,
      validUntil: type === "QUOTE" ? addDays(issueDate, 30) : null,
      vatMode: src.vatMode,
      supplyAmount: src.supplyAmount,
      vatAmount: src.vatAmount,
      totalAmount: src.totalAmount,
      notes: src.notes ?? null,
      terms: type === "CONTRACT" ? (src.terms ?? null) : null,
      contractStart: type === "CONTRACT" ? (src.contractStart ?? null) : null,
      contractEnd: type === "CONTRACT" ? (src.contractEnd ?? null) : null,
      supplierSignature: null,
      clientSignature: null,
      clientSignerName: null,
      clientSignedAt: null,
      receiptType: src.receiptType,
      supplierSnapshot: null,
      clientSnapshot: null,
      sourceId: targetType && targetType !== src.type ? src.id : null,
      issuedAt: null,
      lines: src.lines.map((l) => ({ ...l })),
      createdAt: at,
      updatedAt: at,
    };
    commit((draft) => {
      draft.documents = [...draft.documents, created];
    });
    return { id: created.id };
  });
}

/** 계약서 현장 서명: 거래처가 이 기기 화면에 직접 서명합니다. */
export function signContract(input: z.input<typeof signatureSchema>) {
  return run(() => {
    const v = signatureSchema.parse(input);
    if (v.signature.length > 400_000) throw new Error("서명 이미지가 너무 큽니다.");
    const doc = find(getDataset().documents, v.documentId, "문서");
    if (doc.status !== "ISSUED") throw new Error("발행된 계약서에만 서명을 받을 수 있습니다.");
    if (doc.type !== "CONTRACT") throw new Error("서명이 필요한 문서가 아닙니다.");
    if (doc.clientSignature) throw new Error("이미 서명이 완료된 계약서입니다.");
    const at = now();
    commit((draft) => {
      draft.documents = upsert(draft.documents, {
        ...doc,
        clientSignature: v.signature,
        clientSignerName: v.signerName,
        clientSignedAt: at,
        updatedAt: at,
      });
    });
  });
}

// ── 사업자 정보 ─────────────────────────────────────────────
export function updateCompany(input: z.input<typeof companySchema>) {
  return run(() => {
    const v = companySchema.parse(input);
    commit((draft) => {
      draft.company = {
        name: v.name,
        bizNo: v.bizNo ?? null,
        ceoName: v.ceoName ?? null,
        address: v.address ?? null,
        bizType: v.bizType ?? null,
        bizItem: v.bizItem ?? null,
        phone: v.phone ?? null,
        email: v.email ?? null,
        bankName: v.bankName ?? null,
        bankAccount: v.bankAccount ?? null,
        bankHolder: v.bankHolder ?? null,
        signature: v.signature || null,
        updatedAt: now(),
      };
    });
  });
}

// ── 거래처 · 프로젝트 · 품목 ─────────────────────────────────
export function saveClient(id: string | null, input: z.input<typeof clientSchema>) {
  return run(() => {
    const v = clientSchema.parse(input);
    const db = getDataset();
    const at = now();
    const base = id ? find(db.clients, id, "거래처") : { id: newId(), createdAt: at };
    const row = {
      ...base,
      name: v.name,
      bizNo: v.bizNo ?? null,
      ceoName: v.ceoName ?? null,
      contactName: v.contactName ?? null,
      phone: v.phone ?? null,
      email: v.email ?? null,
      address: v.address ?? null,
      bizType: v.bizType ?? null,
      bizItem: v.bizItem ?? null,
      memo: v.memo || null,
      updatedAt: at,
    };
    commit((draft) => {
      draft.clients = upsert(draft.clients, row);
    });
    return { id: row.id };
  });
}

/** 연결된 문서·프로젝트·지출에서는 거래처 표시만 지웁니다(서버판의 onDelete: SetNull). */
export function deleteClient(id: string) {
  return run(() => {
    const at = now();
    commit((draft) => {
      remove(draft, "clients", [id]);
      draft.projects = draft.projects.map((p) => (p.clientId === id ? { ...p, clientId: null, updatedAt: at } : p));
      draft.documents = draft.documents.map((d) => (d.clientId === id ? { ...d, clientId: null, updatedAt: at } : d));
      draft.expenses = draft.expenses.map((e) => (e.vendorId === id ? { ...e, vendorId: null, updatedAt: at } : e));
    });
  });
}

export function saveProject(id: string | null, input: z.input<typeof projectSchema>) {
  return run(() => {
    const v = projectSchema.parse(input);
    const db = getDataset();
    if (v.clientId) find(db.clients, v.clientId, "거래처");
    const at = now();
    const base = id ? find(db.projects, id, "프로젝트") : { id: newId(), createdAt: at };
    const row = {
      ...base,
      name: v.name,
      clientId: v.clientId ?? null,
      status: v.status,
      startDate: day(v.startDate),
      endDate: day(v.endDate),
      budget: v.budget ?? null,
      description: v.description || null,
      updatedAt: at,
    };
    commit((draft) => {
      draft.projects = upsert(draft.projects, row);
    });
    return { id: row.id };
  });
}

export function deleteProject(id: string) {
  return run(() => {
    const at = now();
    commit((draft) => {
      remove(draft, "projects", [id]);
      draft.documents = draft.documents.map((d) => (d.projectId === id ? { ...d, projectId: null, updatedAt: at } : d));
      draft.expenses = draft.expenses.map((e) => (e.projectId === id ? { ...e, projectId: null, updatedAt: at } : e));
    });
  });
}

export function saveItem(id: string | null, input: z.input<typeof itemSchema>) {
  return run(() => {
    const v = itemSchema.parse(input);
    const db = getDataset();
    const at = now();
    const base = id ? find(db.items, id, "품목") : { id: newId(), createdAt: at };
    const row = {
      ...base,
      name: v.name,
      spec: v.spec ?? null,
      unit: v.unit ?? null,
      unitPrice: v.unitPrice,
      memo: v.memo ?? null,
      updatedAt: at,
    };
    commit((draft) => {
      draft.items = upsert(draft.items, row);
    });
    return { id: row.id };
  });
}

export function deleteItem(id: string) {
  return run(() => {
    commit((draft) => remove(draft, "items", [id]));
  });
}

// ── 수금 ─────────────────────────────────────────────────────
export function addPayment(input: z.input<typeof paymentSchema>) {
  return run(() => {
    const v = paymentSchema.parse(input);
    const db = getDataset();
    const doc = find(db.documents, v.documentId, "문서");
    if (doc.status !== "ISSUED") throw new Error("발행된 문서에만 입금을 등록할 수 있습니다.");
    const source = doc.sourceId ? db.documents.find((d) => d.id === doc.sourceId) : null;
    if (isLinkedTaxInvoice(doc, source)) {
      throw new Error(`이 세금계산서의 수금은 원 청구서(${source?.number})에서 등록하세요.`);
    }
    if (doc.type !== "INVOICE" && doc.type !== "TAX_INVOICE") {
      throw new Error("청구서·세금계산서에만 입금을 등록할 수 있습니다.");
    }
    const paid = db.payments.filter((p) => p.documentId === doc.id).reduce((s, p) => s + p.amount, 0);
    const remaining = doc.totalAmount - paid;
    if (v.amount > remaining) {
      throw new Error(`입금액이 미수금(${remaining.toLocaleString("ko-KR")}원)을 초과합니다.`);
    }
    const at = now();
    commit((draft) => {
      draft.payments = [
        ...draft.payments,
        {
          id: newId(),
          documentId: doc.id,
          amount: v.amount,
          paidAt: day(v.paidAt)!,
          method: v.method,
          memo: v.memo ?? null,
          createdAt: at,
          updatedAt: at,
        },
      ];
    });
  });
}

export function deletePayment(id: string) {
  return run(() => {
    commit((draft) => remove(draft, "payments", [id]));
  });
}

// ── 지출(매입) ───────────────────────────────────────────────
export function saveExpense(id: string | null, input: z.input<typeof expenseSchema>) {
  return run(() => {
    const v = expenseSchema.parse(input);
    const db = getDataset();
    if (v.projectId) find(db.projects, v.projectId, "프로젝트");
    if (v.vendorId) find(db.clients, v.vendorId, "거래처");
    const at = now();
    const base = id ? find(db.expenses, id, "지출") : { id: newId(), createdAt: at };
    const row = {
      ...base,
      category: v.category,
      description: v.description,
      spentAt: day(v.spentAt)!,
      hasTaxInvoice: v.hasTaxInvoice,
      projectId: v.projectId ?? null,
      vendorId: v.vendorId ?? null,
      memo: v.memo ?? null,
      ...splitVat(v.totalAmount, v.hasTaxInvoice),
      updatedAt: at,
    };
    commit((draft) => {
      draft.expenses = upsert(draft.expenses, row);
    });
    return { id: row.id };
  });
}

export function deleteExpense(id: string) {
  return run(() => {
    commit((draft) => remove(draft, "expenses", [id]));
  });
}
