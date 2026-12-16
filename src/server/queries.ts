import "server-only";
import type { DocumentStatus, DocumentType, ProjectStatus } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { BILLABLE_TYPES } from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import { isLinkedTaxInvoice, iso, num, partyFromClient, partyFromCompany, paymentState, toDocumentView, todayUTC } from "./dto";

const DAY = 86_400_000;

function monthKey(d: Date) {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function startOfMonthUTC(year: number, month: number) {
  return new Date(Date.UTC(year, month, 1));
}

/**
 * 매출·미수금 집계 대상 문서.
 * 청구서에서 전환해 발행한 세금계산서는 같은 거래의 세무 증빙이므로 제외합니다(이중 집계 방지).
 * 이 경우 수금은 원 청구서에서 관리합니다. 원 청구서가 취소되면 세금계산서가 단독으로 집계됩니다.
 */
export const LINKED_TAX_INVOICE: Prisma.DocumentWhereInput = {
  type: "TAX_INVOICE",
  source: { is: { type: "INVOICE", status: "ISSUED" } },
};

function revenueWhere(companyId: string): Prisma.DocumentWhereInput {
  return { companyId, status: "ISSUED", type: { in: BILLABLE_TYPES }, NOT: LINKED_TAX_INVOICE };
}

/** 발행된 청구성 문서 + 입금 합계 (미수금 계산의 기본 데이터) */
async function billableWithPaid(companyId: string, where: Prisma.DocumentWhereInput = {}) {
  const docs = await prisma.document.findMany({
    where: { ...revenueWhere(companyId), ...where },
    select: {
      id: true,
      type: true,
      status: true,
      number: true,
      title: true,
      issueDate: true,
      dueDate: true,
      supplyAmount: true,
      vatAmount: true,
      totalAmount: true,
      clientId: true,
      projectId: true,
      client: { select: { id: true, name: true } },
      payments: { select: { amount: true, paidAt: true } },
    },
    orderBy: { issueDate: "desc" },
  });
  const now = new Date();
  return docs.map((d) => {
    const paid = d.payments.reduce((s, p) => s + num(p.amount), 0);
    const total = num(d.totalAmount);
    return {
      ...d,
      supplyAmount: num(d.supplyAmount),
      vatAmount: num(d.vatAmount),
      totalAmount: total,
      paid,
      outstanding: Math.max(total - paid, 0),
      state: paymentState({ ...d, totalAmount: total }, paid, now),
    };
  });
}

// ───────────────────────────── 대시보드 ─────────────────────────────
export async function getDashboard(companyId: string) {
  const now = new Date();
  const thisMonth = startOfMonthUTC(now.getFullYear(), now.getMonth());
  const lastMonth = startOfMonthUTC(now.getFullYear(), now.getMonth() - 1);
  const start12 = startOfMonthUTC(now.getFullYear(), now.getMonth() - 11);

  const [billable, payments, expenses, recent, quotes, projectGroups, counts] = await Promise.all([
    billableWithPaid(companyId),
    prisma.payment.findMany({
      where: { companyId, paidAt: { gte: start12 } },
      select: { amount: true, paidAt: true },
    }),
    prisma.expense.findMany({
      where: { companyId, spentAt: { gte: start12 } },
      select: { spentAt: true, supplyAmount: true, totalAmount: true },
    }),
    prisma.document.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: {
        id: true,
        type: true,
        number: true,
        title: true,
        status: true,
        totalAmount: true,
        issueDate: true,
        client: { select: { name: true } },
      },
    }),
    prisma.document.findMany({
      where: { companyId, type: "QUOTE", status: "ISSUED", issueDate: { gte: start12 } },
      select: { _count: { select: { derivatives: true } } },
    }),
    prisma.project.groupBy({ by: ["status"], where: { companyId }, _count: { _all: true } }),
    Promise.all([
      prisma.client.count({ where: { companyId } }),
      prisma.document.count({ where: { companyId, status: "DRAFT" } }),
    ]),
  ]);

  const months = Array.from({ length: 12 }, (_, i) => {
    const d = startOfMonthUTC(now.getFullYear(), now.getMonth() - 11 + i);
    return { key: monthKey(d), label: `${d.getUTCMonth() + 1}월`, revenue: 0, collected: 0, expense: 0 };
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
  for (const p of payments) {
    const m = byKey.get(monthKey(p.paidAt));
    if (m) m.collected += num(p.amount);
    if (p.paidAt >= thisMonth) collectedThis += num(p.amount);
  }

  let expenseThis = 0;
  for (const e of expenses) {
    const m = byKey.get(monthKey(e.spentAt));
    if (m) m.expense += num(e.supplyAmount);
    if (e.spentAt >= thisMonth) expenseThis += num(e.supplyAmount);
  }

  const open = billable.filter((d) => d.outstanding > 0);
  const overdue = open.filter((d) => d.state === "OVERDUE");
  const converted = quotes.filter((q) => q._count.derivatives > 0).length;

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
      clientCount: counts[0],
      draftCount: counts[1],
    },
    months,
    recent: recent.map((d) => ({ ...d, totalAmount: num(d.totalAmount), issueDate: d.issueDate.toISOString() })),
    unpaid: open
      .sort((a, b) => (a.dueDate?.getTime() ?? Infinity) - (b.dueDate?.getTime() ?? Infinity))
      .slice(0, 6)
      .map((d) => ({
        id: d.id,
        number: d.number,
        title: d.title,
        clientName: d.client?.name ?? "-",
        outstanding: d.outstanding,
        dueDate: iso(d.dueDate),
        state: d.state,
      })),
    topClients: [...clientRevenue.values()].sort((a, b) => b.amount - a.amount).slice(0, 5),
    projects: Object.fromEntries(projectGroups.map((g) => [g.status, g._count._all])) as Partial<
      Record<ProjectStatus, number>
    >,
  };
}

// ───────────────────────────── 문서 ─────────────────────────────
const PAGE_SIZE = 30;

export async function listDocuments(
  companyId: string,
  filter: { type?: DocumentType; status?: DocumentStatus; q?: string; clientId?: string; page?: number },
) {
  const page = Math.max(1, filter.page ?? 1);
  const where: Prisma.DocumentWhereInput = {
    companyId,
    ...(filter.type ? { type: filter.type } : {}),
    ...(filter.status ? { status: filter.status } : {}),
    ...(filter.clientId ? { clientId: filter.clientId } : {}),
    ...(filter.q
      ? {
          OR: [
            { title: { contains: filter.q, mode: "insensitive" } },
            { number: { contains: filter.q, mode: "insensitive" } },
            { client: { name: { contains: filter.q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.document.findMany({
      where,
      orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        type: true,
        number: true,
        title: true,
        status: true,
        issueDate: true,
        dueDate: true,
        totalAmount: true,
        client: { select: { id: true, name: true } },
        payments: { select: { amount: true } },
        source: { select: { type: true, status: true } },
      },
    }),
    prisma.document.count({ where }),
  ]);
  const now = new Date();
  return {
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    rows: rows.map((d) => {
      const paid = d.payments.reduce((s, p) => s + num(p.amount), 0);
      const totalAmount = num(d.totalAmount);
      return {
        id: d.id,
        type: d.type,
        number: d.number,
        title: d.title,
        status: d.status,
        issueDate: d.issueDate.toISOString(),
        totalAmount,
        clientName: d.client?.name ?? null,
        state: paymentState({ ...d, totalAmount, linkedToInvoice: isLinkedTaxInvoice(d) }, paid, now),
      };
    }),
  };
}

export async function getDocumentDetail(companyId: string, id: string) {
  const doc = await prisma.document.findFirst({
    where: { id, companyId },
    include: {
      lines: true,
      client: true,
      company: true,
      project: { select: { id: true, name: true } },
      payments: { orderBy: { paidAt: "desc" } },
      source: { select: { id: true, number: true, type: true, status: true } },
      derivatives: { select: { id: true, number: true, type: true, status: true } },
    },
  });
  if (!doc) return null;
  const paid = doc.payments.reduce((s, p) => s + num(p.amount), 0);
  const total = num(doc.totalAmount);
  const linkedToInvoice = isLinkedTaxInvoice(doc);
  return {
    view: toDocumentView(doc),
    meta: {
      id: doc.id,
      type: doc.type,
      status: doc.status,
      number: doc.number,
      shareToken: doc.shareToken,
      clientId: doc.clientId,
      clientEmail: doc.client?.email ?? null,
      project: doc.project,
      source: doc.source,
      derivatives: doc.derivatives,
      linkedInvoice: linkedToInvoice ? doc.source : null,
      createdAt: doc.createdAt.toISOString(),
      issuedAt: iso(doc.issuedAt),
    },
    payments: doc.payments.map((p) => ({
      id: p.id,
      amount: num(p.amount),
      paidAt: p.paidAt.toISOString(),
      method: p.method,
      memo: p.memo,
    })),
    paid,
    outstanding: Math.max(total - paid, 0),
    state: paymentState({ ...doc, totalAmount: total, linkedToInvoice }, paid),
  };
}

export async function getDocumentForEdit(companyId: string, id: string) {
  const doc = await prisma.document.findFirst({
    where: { id, companyId },
    include: { lines: { orderBy: { sortOrder: "asc" } } },
  });
  if (!doc) return null;
  const d = (v: Date | null) => (v ? v.toISOString().slice(0, 10) : "");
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
        quantity: num(l.quantity),
        unitPrice: num(l.unitPrice),
        note: l.note ?? "",
      })),
    },
  };
}

/** 문서 편집기에서 필요한 선택 목록 */
export async function getEditorOptions(companyId: string) {
  const [company, clients, projects, items] = await Promise.all([
    prisma.company.findUniqueOrThrow({ where: { id: companyId } }),
    prisma.client.findMany({ where: { companyId }, orderBy: { name: "asc" } }),
    prisma.project.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, clientId: true, status: true },
    }),
    prisma.item.findMany({ where: { companyId }, orderBy: { name: "asc" } }),
  ]);
  return {
    supplier: partyFromCompany(company),
    bank: { bankName: company.bankName, bankAccount: company.bankAccount, bankHolder: company.bankHolder },
    supplierSignature: company.signature,
    clients: clients.map((c) => ({ id: c.id, ...partyFromClient(c)! })),
    projects,
    items: items.map((i) => ({ id: i.id, name: i.name, spec: i.spec, unit: i.unit, unitPrice: num(i.unitPrice) })),
  };
}

export type EditorOptions = Awaited<ReturnType<typeof getEditorOptions>>;

export async function getSharedDocument(token: string) {
  const doc = await prisma.document.findUnique({
    where: { shareToken: token },
    include: { lines: true, client: true, company: true },
  });
  if (!doc || doc.status !== "ISSUED") return null;
  return toDocumentView(doc);
}

// ───────────────────────────── 거래처 ─────────────────────────────
export async function listClients(companyId: string, q?: string) {
  const [clients, billable, docCounts] = await Promise.all([
    prisma.client.findMany({
      where: {
        companyId,
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { contactName: { contains: q, mode: "insensitive" } },
                { bizNo: { contains: q.replace(/\D/g, "") || q } },
              ],
            }
          : {}),
      },
      orderBy: { name: "asc" },
    }),
    billableWithPaid(companyId),
    prisma.document.groupBy({ by: ["clientId"], where: { companyId }, _count: { _all: true } }),
  ]);
  const stats = new Map<string, { revenue: number; outstanding: number }>();
  for (const d of billable) {
    if (!d.clientId) continue;
    const s = stats.get(d.clientId) ?? { revenue: 0, outstanding: 0 };
    s.revenue += d.supplyAmount;
    s.outstanding += d.outstanding;
    stats.set(d.clientId, s);
  }
  const countMap = new Map(docCounts.map((g) => [g.clientId, g._count._all]));
  return clients.map((c) => ({
    ...c,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
    documentCount: countMap.get(c.id) ?? 0,
    revenue: stats.get(c.id)?.revenue ?? 0,
    outstanding: stats.get(c.id)?.outstanding ?? 0,
  }));
}

export async function getClientDetail(companyId: string, id: string) {
  const client = await prisma.client.findFirst({
    where: { id, companyId },
    include: {
      projects: { orderBy: { createdAt: "desc" }, select: { id: true, name: true, status: true } },
    },
  });
  if (!client) return null;
  const [docs, billable] = await Promise.all([
    listDocuments(companyId, { clientId: id }),
    billableWithPaid(companyId, { clientId: id }),
  ]);
  return {
    client: { ...client, createdAt: client.createdAt.toISOString(), updatedAt: client.updatedAt.toISOString() },
    documents: docs.rows,
    revenue: billable.reduce((s, d) => s + d.supplyAmount, 0),
    collected: billable.reduce((s, d) => s + d.paid, 0),
    outstanding: billable.reduce((s, d) => s + d.outstanding, 0),
  };
}

// ───────────────────────────── 프로젝트 ─────────────────────────────
export async function listProjects(companyId: string, status?: ProjectStatus) {
  const [projects, billable, expenses] = await Promise.all([
    prisma.project.findMany({
      where: { companyId, ...(status ? { status } : {}) },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      include: { client: { select: { id: true, name: true } }, _count: { select: { documents: true } } },
    }),
    billableWithPaid(companyId, { projectId: { not: null } }),
    prisma.expense.groupBy({
      by: ["projectId"],
      where: { companyId, projectId: { not: null } },
      _sum: { supplyAmount: true },
    }),
  ]);
  const revenue = new Map<string, number>();
  for (const d of billable) revenue.set(d.projectId!, (revenue.get(d.projectId!) ?? 0) + d.supplyAmount);
  const cost = new Map(expenses.map((e) => [e.projectId!, num(e._sum.supplyAmount)]));
  return projects.map((p) => ({
    id: p.id,
    name: p.name,
    status: p.status,
    client: p.client,
    clientId: p.clientId,
    startDate: iso(p.startDate),
    endDate: iso(p.endDate),
    budget: p.budget == null ? null : num(p.budget),
    description: p.description,
    documentCount: p._count.documents,
    revenue: revenue.get(p.id) ?? 0,
    expense: cost.get(p.id) ?? 0,
  }));
}

export async function getProjectDetail(companyId: string, id: string) {
  const project = await prisma.project.findFirst({
    where: { id, companyId },
    include: { client: { select: { id: true, name: true } } },
  });
  if (!project) return null;
  const [documents, billable, expenses] = await Promise.all([
    prisma.document.findMany({
      where: { companyId, projectId: id },
      orderBy: { issueDate: "desc" },
      select: { id: true, type: true, number: true, title: true, status: true, issueDate: true, totalAmount: true },
    }),
    billableWithPaid(companyId, { projectId: id }),
    prisma.expense.findMany({ where: { companyId, projectId: id }, orderBy: { spentAt: "desc" } }),
  ]);
  const revenue = billable.reduce((s, d) => s + d.supplyAmount, 0);
  const expense = expenses.reduce((s, e) => s + num(e.supplyAmount), 0);
  return {
    project: {
      id: project.id,
      name: project.name,
      status: project.status,
      client: project.client,
      clientId: project.clientId,
      startDate: iso(project.startDate),
      endDate: iso(project.endDate),
      budget: project.budget == null ? null : num(project.budget),
      description: project.description,
    },
    documents: documents.map((d) => ({ ...d, issueDate: d.issueDate.toISOString(), totalAmount: num(d.totalAmount) })),
    expenses: expenses.map((e) => ({
      id: e.id,
      category: e.category,
      description: e.description,
      spentAt: e.spentAt.toISOString(),
      totalAmount: num(e.totalAmount),
    })),
    revenue,
    collected: billable.reduce((s, d) => s + d.paid, 0),
    outstanding: billable.reduce((s, d) => s + d.outstanding, 0),
    expense,
    profit: revenue - expense,
  };
}

// ───────────────────────────── 품목 ─────────────────────────────
export async function listItems(companyId: string) {
  const items = await prisma.item.findMany({
    where: { companyId },
    orderBy: { name: "asc" },
    include: { _count: { select: { lines: true } } },
  });
  return items.map((i) => ({
    id: i.id,
    name: i.name,
    spec: i.spec,
    unit: i.unit,
    unitPrice: num(i.unitPrice),
    memo: i.memo,
    usage: i._count.lines,
  }));
}

// ───────────────────────────── 수금/미수금 ─────────────────────────────
export async function getReceivables(companyId: string) {
  const [billable, recentPayments] = await Promise.all([
    billableWithPaid(companyId),
    prisma.payment.findMany({
      where: { companyId },
      orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
      take: 15,
      include: { document: { select: { id: true, number: true, title: true, client: { select: { name: true } } } } },
    }),
  ]);
  const today = todayUTC();
  const open = billable
    .filter((d) => d.outstanding > 0)
    .map((d) => {
      const overdueDays = d.dueDate ? Math.floor((today.getTime() - d.dueDate.getTime()) / DAY) : 0;
      return {
        id: d.id,
        type: d.type,
        number: d.number,
        title: d.title,
        clientName: d.client?.name ?? "-",
        issueDate: d.issueDate.toISOString(),
        dueDate: iso(d.dueDate),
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
  return {
    open,
    buckets,
    totalOutstanding: open.reduce((s, r) => s + r.outstanding, 0),
    payments: recentPayments.map((p) => ({
      id: p.id,
      amount: num(p.amount),
      paidAt: p.paidAt.toISOString(),
      method: p.method,
      memo: p.memo,
      document: { id: p.document.id, number: p.document.number, title: p.document.title, clientName: p.document.client?.name ?? "-" },
    })),
  };
}

// ───────────────────────────── 지출 ─────────────────────────────
export async function listExpenses(companyId: string, month?: string) {
  let range: Prisma.DateTimeFilter | undefined;
  if (month && /^\d{4}-\d{2}$/.test(month)) {
    const [y, m] = month.split("-").map(Number);
    range = { gte: startOfMonthUTC(y, m - 1), lt: startOfMonthUTC(y, m) };
  }
  const expenses = await prisma.expense.findMany({
    where: { companyId, ...(range ? { spentAt: range } : {}) },
    orderBy: [{ spentAt: "desc" }, { createdAt: "desc" }],
    take: 300,
    include: { project: { select: { id: true, name: true } }, vendor: { select: { id: true, name: true } } },
  });
  const rows = expenses.map((e) => ({
    id: e.id,
    category: e.category,
    description: e.description,
    spentAt: e.spentAt.toISOString(),
    supplyAmount: num(e.supplyAmount),
    vatAmount: num(e.vatAmount),
    totalAmount: num(e.totalAmount),
    hasTaxInvoice: e.hasTaxInvoice,
    memo: e.memo,
    project: e.project,
    vendor: e.vendor,
  }));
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
export async function getYearReport(companyId: string, year: number) {
  const range = { gte: startOfMonthUTC(year, 0), lt: startOfMonthUTC(year + 1, 0) };
  const [docs, expenses, payments] = await Promise.all([
    prisma.document.findMany({
      where: { ...revenueWhere(companyId), issueDate: range },
      select: { issueDate: true, supplyAmount: true, vatAmount: true },
    }),
    prisma.expense.findMany({
      where: { companyId, spentAt: range },
      select: { spentAt: true, supplyAmount: true, vatAmount: true, hasTaxInvoice: true },
    }),
    prisma.payment.findMany({ where: { companyId, paidAt: range }, select: { paidAt: true, amount: true } }),
  ]);
  const months = Array.from({ length: 12 }, (_, i) => ({
    month: i + 1,
    salesSupply: 0,
    salesVat: 0,
    purchaseSupply: 0,
    purchaseVat: 0,
    collected: 0,
    profit: 0,
  }));
  for (const d of docs) {
    const m = months[d.issueDate.getUTCMonth()];
    m.salesSupply += num(d.supplyAmount);
    m.salesVat += num(d.vatAmount);
  }
  for (const e of expenses) {
    const m = months[e.spentAt.getUTCMonth()];
    m.purchaseSupply += num(e.supplyAmount);
    if (e.hasTaxInvoice) m.purchaseVat += num(e.vatAmount);
  }
  for (const p of payments) months[p.paidAt.getUTCMonth()].collected += num(p.amount);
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
