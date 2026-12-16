import { BILLABLE_TYPES } from "@/lib/constants";
import type { DocumentStatus, DocumentType, ProjectStatus } from "@/lib/enums";
import { isLinkedTaxInvoice, partyFromClient, partyFromCompany, paymentState, toDocumentView, todayISO } from "./dto";
import type { Dataset, ErpDocument } from "./types";

// 서버판의 Prisma 조회를 브라우저 메모리의 장부 데이터에 대한 순수 함수로 옮겼습니다.

const DAY = 86_400_000;

const monthKey = (date: string) => date.slice(0, 7);

function monthStart(year: number, monthIndex: number) {
  const d = new Date(year, monthIndex, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

function index<T extends { id: string }>(rows: T[]) {
  return new Map(rows.map((r) => [r.id, r]));
}

function paidByDocument(db: Dataset) {
  const paid = new Map<string, number>();
  for (const p of db.payments) paid.set(p.documentId, (paid.get(p.documentId) ?? 0) + p.amount);
  return paid;
}

/**
 * 매출·미수금 집계 대상 문서.
 * 청구서에서 전환해 발행한 세금계산서는 같은 거래의 세무 증빙이므로 제외합니다(이중 집계 방지).
 * 이 경우 수금은 원 청구서에서 관리합니다. 원 청구서가 취소되면 세금계산서가 단독으로 집계됩니다.
 */
function isRevenueDocument(doc: ErpDocument, docs: Map<string, ErpDocument>) {
  if (doc.status !== "ISSUED" || !BILLABLE_TYPES.includes(doc.type)) return false;
  return !isLinkedTaxInvoice(doc, doc.sourceId ? docs.get(doc.sourceId) : null);
}

function linked(doc: ErpDocument, docs: Map<string, ErpDocument>) {
  return isLinkedTaxInvoice(doc, doc.sourceId ? docs.get(doc.sourceId) : null);
}

/** 발행된 청구성 문서 + 입금 합계 (미수금 계산의 기본 데이터) */
function billableWithPaid(db: Dataset, filter: (d: ErpDocument) => boolean = () => true) {
  const docs = index(db.documents);
  const clients = index(db.clients);
  const paidMap = paidByDocument(db);
  const now = new Date();
  return db.documents
    .filter((d) => isRevenueDocument(d, docs) && filter(d))
    .sort((a, b) => b.issueDate.localeCompare(a.issueDate))
    .map((d) => {
      const paid = paidMap.get(d.id) ?? 0;
      const client = d.clientId ? clients.get(d.clientId) : undefined;
      return {
        ...d,
        client: client ? { id: client.id, name: client.name } : null,
        paid,
        outstanding: Math.max(d.totalAmount - paid, 0),
        state: paymentState(d, paid, now),
      };
    });
}

// ───────────────────────────── 대시보드 ─────────────────────────────
export function getDashboard(db: Dataset) {
  const now = new Date();
  const thisMonth = monthStart(now.getFullYear(), now.getMonth());
  const lastMonth = monthStart(now.getFullYear(), now.getMonth() - 1);
  const start12 = monthStart(now.getFullYear(), now.getMonth() - 11);
  const clients = index(db.clients);

  const billable = billableWithPaid(db);
  const months = Array.from({ length: 12 }, (_, i) => {
    const key = monthStart(now.getFullYear(), now.getMonth() - 11 + i).slice(0, 7);
    return { key, label: `${Number(key.slice(5, 7))}월`, revenue: 0, collected: 0, expense: 0 };
  });
  const byKey = new Map(months.map((m) => [m.key, m]));

  let revenueThis = 0;
  let revenueLast = 0;
  const clientRevenue = new Map<string, { name: string; amount: number }>();
  for (const d of billable) {
    if (d.issueDate >= start12) {
      const m = byKey.get(monthKey(d.issueDate));
      if (m) m.revenue += d.supplyAmount;
      if (d.client) {
        const c = clientRevenue.get(d.client.id) ?? { name: d.client.name, amount: 0 };
        c.amount += d.supplyAmount;
        clientRevenue.set(d.client.id, c);
      }
    }
    if (d.issueDate >= thisMonth) revenueThis += d.supplyAmount;
    else if (d.issueDate >= lastMonth) revenueLast += d.supplyAmount;
  }

  let collectedThis = 0;
  for (const p of db.payments) {
    if (p.paidAt < start12) continue;
    const m = byKey.get(monthKey(p.paidAt));
    if (m) m.collected += p.amount;
    if (p.paidAt >= thisMonth) collectedThis += p.amount;
  }

  let expenseThis = 0;
  for (const e of db.expenses) {
    if (e.spentAt < start12) continue;
    const m = byKey.get(monthKey(e.spentAt));
    if (m) m.expense += e.supplyAmount;
    if (e.spentAt >= thisMonth) expenseThis += e.supplyAmount;
  }

  const open = billable.filter((d) => d.outstanding > 0);
  const overdue = open.filter((d) => d.state === "OVERDUE");
  const quotes = db.documents.filter((d) => d.type === "QUOTE" && d.status === "ISSUED" && d.issueDate >= start12);
  const convertedSources = new Set(db.documents.map((d) => d.sourceId).filter(Boolean));
  const converted = quotes.filter((q) => convertedSources.has(q.id)).length;

  const projects: Partial<Record<ProjectStatus, number>> = {};
  for (const p of db.projects) projects[p.status] = (projects[p.status] ?? 0) + 1;

  const recent = [...db.documents]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 6)
    .map((d) => ({
      id: d.id,
      type: d.type,
      number: d.number,
      title: d.title,
      status: d.status,
      totalAmount: d.totalAmount,
      issueDate: d.issueDate,
      client: d.clientId && clients.get(d.clientId) ? { name: clients.get(d.clientId)!.name } : null,
    }));

  return {
    kpi: {
      revenueThis,
      revenueLast,
      collectedThis,
      expenseThis,
      profitThis: revenueThis - expenseThis,
      outstanding: open.reduce((s, d) => s + d.outstanding, 0),
      overdueCount: overdue.length,
      overdueAmount: overdue.reduce((s, d) => s + d.outstanding, 0),
      quoteCount: quotes.length,
      quoteConversion: quotes.length ? converted / quotes.length : 0,
      clientCount: db.clients.length,
      draftCount: db.documents.filter((d) => d.status === "DRAFT").length,
    },
    months,
    recent,
    unpaid: open
      .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"))
      .slice(0, 6)
      .map((d) => ({
        id: d.id,
        number: d.number,
        title: d.title,
        clientName: d.client?.name ?? "-",
        outstanding: d.outstanding,
        dueDate: d.dueDate ?? null,
        state: d.state,
      })),
    topClients: [...clientRevenue.values()].sort((a, b) => b.amount - a.amount).slice(0, 5),
    projects,
  };
}

// ───────────────────────────── 문서 ─────────────────────────────
const PAGE_SIZE = 30;

export function listDocuments(
  db: Dataset,
  filter: { type?: DocumentType; status?: DocumentStatus; q?: string; clientId?: string; page?: number },
) {
  const page = Math.max(1, filter.page ?? 1);
  const docs = index(db.documents);
  const clients = index(db.clients);
  const paidMap = paidByDocument(db);
  const q = filter.q?.trim().toLowerCase();
  const all = db.documents
    .filter((d) => {
      if (filter.type && d.type !== filter.type) return false;
      if (filter.status && d.status !== filter.status) return false;
      if (filter.clientId && d.clientId !== filter.clientId) return false;
      if (q) {
        const clientName = d.clientId ? (clients.get(d.clientId)?.name ?? "") : "";
        return [d.title, d.number, clientName].some((v) => v.toLowerCase().includes(q));
      }
      return true;
    })
    .sort((a, b) => b.issueDate.localeCompare(a.issueDate) || b.createdAt.localeCompare(a.createdAt));
  const now = new Date();
  return {
    total: all.length,
    page,
    pageCount: Math.max(1, Math.ceil(all.length / PAGE_SIZE)),
    rows: all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((d) => {
      const paid = paidMap.get(d.id) ?? 0;
      return {
        id: d.id,
        type: d.type,
        number: d.number,
        title: d.title,
        status: d.status,
        issueDate: d.issueDate,
        totalAmount: d.totalAmount,
        clientName: d.clientId ? (clients.get(d.clientId)?.name ?? null) : null,
        state: paymentState({ ...d, linkedToInvoice: linked(d, docs) }, paid, now),
      };
    }),
  };
}

export function getDocumentDetail(db: Dataset, id: string) {
  const doc = db.documents.find((d) => d.id === id);
  if (!doc) return null;
  const docs = index(db.documents);
  const client = doc.clientId ? db.clients.find((c) => c.id === doc.clientId) : null;
  const project = doc.projectId ? db.projects.find((p) => p.id === doc.projectId) : null;
  const payments = db.payments
    .filter((p) => p.documentId === id)
    .sort((a, b) => b.paidAt.localeCompare(a.paidAt) || b.createdAt.localeCompare(a.createdAt));
  const paid = payments.reduce((s, p) => s + p.amount, 0);
  const source = doc.sourceId ? docs.get(doc.sourceId) : undefined;
  const linkedToInvoice = linked(doc, docs);
  const brief = (d: ErpDocument) => ({ id: d.id, number: d.number, type: d.type, status: d.status });
  return {
    view: toDocumentView(doc, db.company, client),
    meta: {
      id: doc.id,
      type: doc.type,
      status: doc.status,
      number: doc.number,
      clientId: doc.clientId ?? null,
      clientEmail: client?.email ?? null,
      project: project ? { id: project.id, name: project.name } : null,
      source: source ? brief(source) : null,
      derivatives: db.documents.filter((d) => d.sourceId === id).map(brief),
      linkedInvoice: linkedToInvoice && source ? brief(source) : null,
      createdAt: doc.createdAt,
      issuedAt: doc.issuedAt ?? null,
    },
    payments: payments.map((p) => ({ id: p.id, amount: p.amount, paidAt: p.paidAt, method: p.method, memo: p.memo ?? null })),
    paid,
    outstanding: Math.max(doc.totalAmount - paid, 0),
    state: paymentState({ ...doc, linkedToInvoice }, paid),
  };
}

export function getDocumentForEdit(db: Dataset, id: string) {
  const doc = db.documents.find((d) => d.id === id);
  if (!doc) return null;
  const d = (v?: string | null) => (v ? v.slice(0, 10) : "");
  return {
    id: doc.id,
    number: doc.number,
    status: doc.status,
    values: {
      type: doc.type,
      title: doc.title,
      clientId: doc.clientId ?? "__none__",
      projectId: doc.projectId ?? "__none__",
      issueDate: d(doc.issueDate),
      dueDate: d(doc.dueDate),
      validUntil: d(doc.validUntil),
      vatMode: doc.vatMode,
      notes: doc.notes ?? "",
      contractStart: d(doc.contractStart),
      contractEnd: d(doc.contractEnd),
      terms: doc.terms ?? "",
      supplierSignature: doc.supplierSignature ?? "",
      clientSignature: doc.clientSignature ?? "",
      clientSignerName: doc.clientSignerName ?? "",
      receiptType: doc.receiptType,
      lines: doc.lines.map((l) => ({
        itemId: l.itemId ?? "__none__",
        name: l.name,
        spec: l.spec ?? "",
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        note: l.note ?? "",
      })),
    },
  };
}

/** 문서 편집기에서 필요한 선택 목록 */
export function getEditorOptions(db: Dataset) {
  const c = db.company;
  const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name, "ko");
  return {
    supplier: partyFromCompany(c),
    bank: { bankName: c.bankName, bankAccount: c.bankAccount, bankHolder: c.bankHolder },
    supplierSignature: c.signature ?? null,
    clients: [...db.clients].sort(byName).map((cl) => ({ id: cl.id, ...partyFromClient(cl)! })),
    projects: [...db.projects]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((p) => ({ id: p.id, name: p.name, clientId: p.clientId ?? null, status: p.status })),
    items: [...db.items]
      .sort(byName)
      .map((i) => ({ id: i.id, name: i.name, spec: i.spec ?? null, unit: i.unit ?? null, unitPrice: i.unitPrice })),
  };
}

export type EditorOptions = ReturnType<typeof getEditorOptions>;

// ───────────────────────────── 거래처 ─────────────────────────────
export function listClients(db: Dataset, q?: string) {
  const needle = q?.trim().toLowerCase();
  const digits = q?.replace(/\D/g, "");
  const stats = new Map<string, { revenue: number; outstanding: number }>();
  for (const d of billableWithPaid(db)) {
    if (!d.clientId) continue;
    const s = stats.get(d.clientId) ?? { revenue: 0, outstanding: 0 };
    s.revenue += d.supplyAmount;
    s.outstanding += d.outstanding;
    stats.set(d.clientId, s);
  }
  const counts = new Map<string, number>();
  for (const d of db.documents) if (d.clientId) counts.set(d.clientId, (counts.get(d.clientId) ?? 0) + 1);
  return db.clients
    .filter((c) => {
      if (!needle) return true;
      return (
        c.name.toLowerCase().includes(needle) ||
        (c.contactName ?? "").toLowerCase().includes(needle) ||
        (!!digits && (c.bizNo ?? "").includes(digits))
      );
    })
    .sort((a, b) => a.name.localeCompare(b.name, "ko"))
    .map((c) => ({
      ...c,
      documentCount: counts.get(c.id) ?? 0,
      revenue: stats.get(c.id)?.revenue ?? 0,
      outstanding: stats.get(c.id)?.outstanding ?? 0,
    }));
}

export function getClientDetail(db: Dataset, id: string) {
  const client = db.clients.find((c) => c.id === id);
  if (!client) return null;
  const billable = billableWithPaid(db, (d) => d.clientId === id);
  return {
    client: {
      ...client,
      projects: db.projects
        .filter((p) => p.clientId === id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((p) => ({ id: p.id, name: p.name, status: p.status })),
    },
    documents: listDocuments(db, { clientId: id, page: 1 }).rows,
    revenue: billable.reduce((s, d) => s + d.supplyAmount, 0),
    collected: billable.reduce((s, d) => s + d.paid, 0),
    outstanding: billable.reduce((s, d) => s + d.outstanding, 0),
  };
}

// ───────────────────────────── 프로젝트 ─────────────────────────────
const PROJECT_ORDER: Record<ProjectStatus, number> = { IN_PROGRESS: 0, COMPLETED: 1, ON_HOLD: 2 };

export function listProjects(db: Dataset, status?: ProjectStatus) {
  const clients = index(db.clients);
  const revenue = new Map<string, number>();
  for (const d of billableWithPaid(db, (x) => !!x.projectId)) {
    revenue.set(d.projectId!, (revenue.get(d.projectId!) ?? 0) + d.supplyAmount);
  }
  const cost = new Map<string, number>();
  for (const e of db.expenses) if (e.projectId) cost.set(e.projectId, (cost.get(e.projectId) ?? 0) + e.supplyAmount);
  const docCount = new Map<string, number>();
  for (const d of db.documents) if (d.projectId) docCount.set(d.projectId, (docCount.get(d.projectId) ?? 0) + 1);
  return db.projects
    .filter((p) => !status || p.status === status)
    .sort((a, b) => PROJECT_ORDER[a.status] - PROJECT_ORDER[b.status] || b.createdAt.localeCompare(a.createdAt))
    .map((p) => {
      const client = p.clientId ? clients.get(p.clientId) : undefined;
      return {
        id: p.id,
        name: p.name,
        status: p.status,
        client: client ? { id: client.id, name: client.name } : null,
        clientId: p.clientId ?? null,
        startDate: p.startDate ?? null,
        endDate: p.endDate ?? null,
        budget: p.budget ?? null,
        description: p.description ?? null,
        documentCount: docCount.get(p.id) ?? 0,
        revenue: revenue.get(p.id) ?? 0,
        expense: cost.get(p.id) ?? 0,
      };
    });
}

export function getProjectDetail(db: Dataset, id: string) {
  const project = db.projects.find((p) => p.id === id);
  if (!project) return null;
  const client = project.clientId ? db.clients.find((c) => c.id === project.clientId) : undefined;
  const billable = billableWithPaid(db, (d) => d.projectId === id);
  const expenses = db.expenses.filter((e) => e.projectId === id).sort((a, b) => b.spentAt.localeCompare(a.spentAt));
  const revenue = billable.reduce((s, d) => s + d.supplyAmount, 0);
  const expense = expenses.reduce((s, e) => s + e.supplyAmount, 0);
  return {
    project: {
      id: project.id,
      name: project.name,
      status: project.status,
      client: client ? { id: client.id, name: client.name } : null,
      clientId: project.clientId ?? null,
      startDate: project.startDate ?? null,
      endDate: project.endDate ?? null,
      budget: project.budget ?? null,
      description: project.description ?? null,
    },
    documents: db.documents
      .filter((d) => d.projectId === id)
      .sort((a, b) => b.issueDate.localeCompare(a.issueDate))
      .map((d) => ({
        id: d.id,
        type: d.type,
        number: d.number,
        title: d.title,
        status: d.status,
        issueDate: d.issueDate,
        totalAmount: d.totalAmount,
      })),
    expenses: expenses.map((e) => ({
      id: e.id,
      category: e.category,
      description: e.description,
      spentAt: e.spentAt,
      totalAmount: e.totalAmount,
    })),
    revenue,
    collected: billable.reduce((s, d) => s + d.paid, 0),
    outstanding: billable.reduce((s, d) => s + d.outstanding, 0),
    expense,
    profit: revenue - expense,
  };
}

// ───────────────────────────── 품목 ─────────────────────────────
export function listItems(db: Dataset) {
  const usage = new Map<string, number>();
  for (const d of db.documents) for (const l of d.lines) if (l.itemId) usage.set(l.itemId, (usage.get(l.itemId) ?? 0) + 1);
  return [...db.items]
    .sort((a, b) => a.name.localeCompare(b.name, "ko"))
    .map((i) => ({
      id: i.id,
      name: i.name,
      spec: i.spec ?? null,
      unit: i.unit ?? null,
      unitPrice: i.unitPrice,
      memo: i.memo ?? null,
      usage: usage.get(i.id) ?? 0,
    }));
}

// ───────────────────────────── 수금/미수금 ─────────────────────────────
export function getReceivables(db: Dataset) {
  const today = new Date(`${todayISO()}T00:00:00`).getTime();
  const open = billableWithPaid(db)
    .filter((d) => d.outstanding > 0)
    .map((d) => {
      const overdueDays = d.dueDate ? Math.floor((today - new Date(`${d.dueDate.slice(0, 10)}T00:00:00`).getTime()) / DAY) : 0;
      return {
        id: d.id,
        type: d.type,
        number: d.number,
        title: d.title,
        clientName: d.client?.name ?? "-",
        issueDate: d.issueDate,
        dueDate: d.dueDate ?? null,
        totalAmount: d.totalAmount,
        paid: d.paid,
        outstanding: d.outstanding,
        overdueDays,
        state: d.state,
      };
    })
    .sort((a, b) => b.overdueDays - a.overdueDays);

  const buckets = [
    { key: "current", label: "기한 내", amount: 0, count: 0 },
    { key: "d30", label: "1–30일 연체", amount: 0, count: 0 },
    { key: "d60", label: "31–60일 연체", amount: 0, count: 0 },
    { key: "d61", label: "61일 이상", amount: 0, count: 0 },
  ];
  for (const r of open) {
    const b = r.overdueDays <= 0 ? buckets[0] : r.overdueDays <= 30 ? buckets[1] : r.overdueDays <= 60 ? buckets[2] : buckets[3];
    b.amount += r.outstanding;
    b.count += 1;
  }
  const docs = index(db.documents);
  const clients = index(db.clients);
  return {
    open,
    buckets,
    totalOutstanding: open.reduce((s, r) => s + r.outstanding, 0),
    payments: [...db.payments]
      .sort((a, b) => b.paidAt.localeCompare(a.paidAt) || b.createdAt.localeCompare(a.createdAt))
      .slice(0, 15)
      .flatMap((p) => {
        const doc = docs.get(p.documentId);
        if (!doc) return [];
        return [
          {
            id: p.id,
            amount: p.amount,
            paidAt: p.paidAt,
            method: p.method,
            memo: p.memo,
            document: {
              id: doc.id,
              number: doc.number,
              title: doc.title,
              clientName: doc.clientId ? (clients.get(doc.clientId)?.name ?? "-") : "-",
            },
          },
        ];
      }),
  };
}

// ───────────────────────────── 지출 ─────────────────────────────
export function listExpenses(db: Dataset, month?: string) {
  const valid = month && /^\d{4}-\d{2}$/.test(month) ? month : undefined;
  const projects = index(db.projects);
  const clients = index(db.clients);
  const rows = db.expenses
    .filter((e) => !valid || e.spentAt.startsWith(valid))
    .sort((a, b) => b.spentAt.localeCompare(a.spentAt) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 300)
    .map((e) => {
      const project = e.projectId ? projects.get(e.projectId) : undefined;
      const vendor = e.vendorId ? clients.get(e.vendorId) : undefined;
      return {
        id: e.id,
        category: e.category,
        description: e.description,
        spentAt: e.spentAt,
        supplyAmount: e.supplyAmount,
        vatAmount: e.vatAmount,
        totalAmount: e.totalAmount,
        hasTaxInvoice: e.hasTaxInvoice,
        memo: e.memo ?? null,
        project: project ? { id: project.id, name: project.name } : null,
        vendor: vendor ? { id: vendor.id, name: vendor.name } : null,
      };
    });
  const byCategory = new Map<string, number>();
  for (const r of rows) byCategory.set(r.category, (byCategory.get(r.category) ?? 0) + r.totalAmount);
  return {
    rows,
    total: rows.reduce((s, r) => s + r.totalAmount, 0),
    deductibleVat: rows.filter((r) => r.hasTaxInvoice).reduce((s, r) => s + r.vatAmount, 0),
    byCategory: [...byCategory.entries()].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount),
  };
}

// ───────────────────────────── 리포트 ─────────────────────────────
export function getYearReport(db: Dataset, year: number) {
  const prefix = String(year);
  const docs = index(db.documents);
  const months = Array.from({ length: 12 }, (_, i) => ({
    month: i + 1,
    salesSupply: 0,
    salesVat: 0,
    purchaseSupply: 0,
    purchaseVat: 0,
    collected: 0,
    profit: 0,
  }));
  const monthOf = (date: string) => Number(date.slice(5, 7)) - 1;
  for (const d of db.documents) {
    if (!d.issueDate.startsWith(prefix) || !isRevenueDocument(d, docs)) continue;
    const m = months[monthOf(d.issueDate)];
    m.salesSupply += d.supplyAmount;
    m.salesVat += d.vatAmount;
  }
  for (const e of db.expenses) {
    if (!e.spentAt.startsWith(prefix)) continue;
    const m = months[monthOf(e.spentAt)];
    m.purchaseSupply += e.supplyAmount;
    if (e.hasTaxInvoice) m.purchaseVat += e.vatAmount;
  }
  for (const p of db.payments) if (p.paidAt.startsWith(prefix)) months[monthOf(p.paidAt)].collected += p.amount;
  for (const m of months) m.profit = m.salesSupply - m.purchaseSupply;

  const periods = [
    { label: "1기 예정", range: "1–3월", months: [0, 1, 2] },
    { label: "1기 확정", range: "4–6월", months: [3, 4, 5] },
    { label: "2기 예정", range: "7–9월", months: [6, 7, 8] },
    { label: "2기 확정", range: "10–12월", months: [9, 10, 11] },
  ].map((p) => {
    const salesVat = p.months.reduce((s, i) => s + months[i].salesVat, 0);
    const purchaseVat = p.months.reduce((s, i) => s + months[i].purchaseVat, 0);
    return {
      label: p.label,
      range: p.range,
      salesSupply: p.months.reduce((s, i) => s + months[i].salesSupply, 0),
      salesVat,
      purchaseVat,
      payable: salesVat - purchaseVat,
    };
  });

  const sum = (k: keyof (typeof months)[number]) => months.reduce((s, m) => s + (m[k] as number), 0);
  return {
    year,
    months,
    periods,
    totals: {
      salesSupply: sum("salesSupply"),
      salesVat: sum("salesVat"),
      purchaseSupply: sum("purchaseSupply"),
      purchaseVat: sum("purchaseVat"),
      collected: sum("collected"),
      profit: sum("profit"),
    },
  };
}

/** 리포트 CSV (엑셀에서 한글이 깨지지 않도록 UTF-8 BOM) — 서버판의 /api/reports/export 와 같은 형식 */
export function yearReportCsv(db: Dataset, year: number) {
  const r = getYearReport(db, year);
  const header = ["월", "매출 공급가액", "매출세액", "매입 공급가액", "매입세액", "수금액", "영업이익"];
  const rows: (string | number)[][] = r.months.map((m) => [
    `${year}-${String(m.month).padStart(2, "0")}`,
    m.salesSupply,
    m.salesVat,
    m.purchaseSupply,
    m.purchaseVat,
    m.collected,
    m.profit,
  ]);
  rows.push(["합계", r.totals.salesSupply, r.totals.salesVat, r.totals.purchaseSupply, r.totals.purchaseVat, r.totals.collected, r.totals.profit]);
  rows.push([]);
  rows.push(["신고기간", "기간", "매출세액", "매입세액", "납부(환급) 예상"]);
  for (const p of r.periods) rows.push([p.label, p.range, p.salesVat, p.purchaseVat, p.payable]);
  return "\uFEFF" + [header, ...rows].map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\r\n");
}

/** 선택 목록용 간단한 거래처·프로젝트 목록 */
export function clientOptions(db: Dataset) {
  return [...db.clients].sort((a, b) => a.name.localeCompare(b.name, "ko")).map((c) => ({ id: c.id, name: c.name }));
}

export function projectOptions(db: Dataset) {
  return [...db.projects]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((p) => ({ id: p.id, name: p.name }));
}
