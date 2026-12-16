"use server";

import { refresh } from "next/cache";
import { splitVat } from "@/lib/calc";
import { prisma } from "@/lib/prisma";
import {
  clientSchema,
  companySchema,
  expenseSchema,
  itemSchema,
  paymentSchema,
  projectSchema,
} from "@/lib/validators";
import type { z } from "zod";
import { companyIdForAction } from "../context";
import { isLinkedTaxInvoice } from "../dto";
import { errorMessage, type ActionResult } from "./result";

const toDate = (v?: string) => (v ? new Date(`${v.slice(0, 10)}T00:00:00.000Z`) : null);

async function run<T>(fn: (companyId: string) => Promise<T>): Promise<ActionResult<T>> {
  try {
    const companyId = await companyIdForAction();
    const data = await fn(companyId);
    refresh();
    return { ok: true, data } as ActionResult<T>;
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

// ── 사업자 정보 ─────────────────────────────────────────────
export async function updateCompany(input: z.input<typeof companySchema>) {
  return run(async (companyId) => {
    const v = companySchema.parse(input);
    await prisma.company.update({
      where: { id: companyId },
      data: { ...v, signature: v.signature || null },
    });
    return undefined;
  });
}

// ── 거래처 ─────────────────────────────────────────────────
export async function saveClient(id: string | null, input: z.input<typeof clientSchema>) {
  return run(async (companyId) => {
    const v = clientSchema.parse(input);
    if (id) {
      await prisma.client.updateMany({ where: { id, companyId }, data: v });
      return { id };
    }
    const created = await prisma.client.create({ data: { ...v, companyId } });
    return { id: created.id };
  });
}

export async function deleteClient(id: string) {
  return run(async (companyId) => {
    await prisma.client.deleteMany({ where: { id, companyId } });
    return undefined;
  });
}

// ── 프로젝트 ───────────────────────────────────────────────
export async function saveProject(id: string | null, input: z.input<typeof projectSchema>) {
  return run(async (companyId) => {
    const v = projectSchema.parse(input);
    if (v.clientId) await prisma.client.findFirstOrThrow({ where: { id: v.clientId, companyId } });
    const data = {
      name: v.name,
      clientId: v.clientId ?? null,
      status: v.status,
      startDate: toDate(v.startDate),
      endDate: toDate(v.endDate),
      budget: v.budget ?? null,
      description: v.description || null,
    };
    if (id) {
      await prisma.project.updateMany({ where: { id, companyId }, data });
      return { id };
    }
    const created = await prisma.project.create({ data: { ...data, companyId } });
    return { id: created.id };
  });
}

export async function deleteProject(id: string) {
  return run(async (companyId) => {
    await prisma.project.deleteMany({ where: { id, companyId } });
    return undefined;
  });
}

// ── 품목 ───────────────────────────────────────────────────
export async function saveItem(id: string | null, input: z.input<typeof itemSchema>) {
  return run(async (companyId) => {
    const v = itemSchema.parse(input);
    if (id) {
      await prisma.item.updateMany({ where: { id, companyId }, data: v });
      return { id };
    }
    const created = await prisma.item.create({ data: { ...v, companyId } });
    return { id: created.id };
  });
}

export async function deleteItem(id: string) {
  return run(async (companyId) => {
    await prisma.item.deleteMany({ where: { id, companyId } });
    return undefined;
  });
}

// ── 수금 ───────────────────────────────────────────────────
export async function addPayment(input: z.input<typeof paymentSchema>) {
  return run(async (companyId) => {
    const v = paymentSchema.parse(input);
    const doc = await prisma.document.findFirstOrThrow({
      where: { id: v.documentId, companyId },
      include: { payments: { select: { amount: true } }, source: { select: { type: true, status: true, number: true } } },
    });
    if (doc.status !== "ISSUED") throw new Error("발행된 문서에만 입금을 등록할 수 있습니다.");
    if (isLinkedTaxInvoice(doc)) {
      throw new Error(`이 세금계산서의 수금은 원 청구서(${doc.source?.number})에서 등록하세요.`);
    }
    if (doc.type !== "INVOICE" && doc.type !== "TAX_INVOICE") {
      throw new Error("청구서·세금계산서에만 입금을 등록할 수 있습니다.");
    }
    const paid = doc.payments.reduce((s, p) => s + Number(p.amount), 0);
    const remaining = Number(doc.totalAmount) - paid;
    if (v.amount > remaining) {
      throw new Error(`입금액이 미수금(${remaining.toLocaleString("ko-KR")}원)을 초과합니다.`);
    }
    await prisma.payment.create({
      data: {
        companyId,
        documentId: doc.id,
        amount: v.amount,
        paidAt: toDate(v.paidAt)!,
        method: v.method,
        memo: v.memo,
      },
    });
    return undefined;
  });
}

export async function deletePayment(id: string) {
  return run(async (companyId) => {
    await prisma.payment.deleteMany({ where: { id, companyId } });
    return undefined;
  });
}

// ── 지출(매입) ─────────────────────────────────────────────
export async function saveExpense(id: string | null, input: z.input<typeof expenseSchema>) {
  return run(async (companyId) => {
    const v = expenseSchema.parse(input);
    if (v.projectId) await prisma.project.findFirstOrThrow({ where: { id: v.projectId, companyId } });
    if (v.vendorId) await prisma.client.findFirstOrThrow({ where: { id: v.vendorId, companyId } });
    const amounts = splitVat(v.totalAmount, v.hasTaxInvoice);
    const data = {
      category: v.category,
      description: v.description,
      spentAt: toDate(v.spentAt)!,
      hasTaxInvoice: v.hasTaxInvoice,
      projectId: v.projectId ?? null,
      vendorId: v.vendorId ?? null,
      memo: v.memo,
      ...amounts,
    };
    if (id) {
      await prisma.expense.updateMany({ where: { id, companyId }, data });
      return { id };
    }
    const created = await prisma.expense.create({ data: { ...data, companyId } });
    return { id: created.id };
  });
}

export async function deleteExpense(id: string) {
  return run(async (companyId) => {
    await prisma.expense.deleteMany({ where: { id, companyId } });
    return undefined;
  });
}
