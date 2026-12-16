"use server";

import { randomBytes } from "node:crypto";
import { refresh } from "next/cache";
import type { DocumentType } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { calcLine } from "@/lib/calc";
import { prisma } from "@/lib/prisma";
import { documentSchema, signatureSchema, type DocumentFormInput } from "@/lib/validators";
import { companyIdForAction } from "../context";
import { partyFromClient, partyFromCompany } from "../dto";
import { nextDocumentNumber } from "../numbering";
import { errorMessage, type ActionResult } from "./result";

const toDate = (v?: string) => (v ? new Date(`${v.slice(0, 10)}T00:00:00.000Z`) : null);

async function snapshots(tx: Prisma.TransactionClient, companyId: string, clientId?: string | null) {
  const company = await tx.company.findUniqueOrThrow({ where: { id: companyId } });
  const client = clientId
    ? await tx.client.findFirst({ where: { id: clientId, companyId } })
    : null;
  return {
    supplierSnapshot: {
      ...partyFromCompany(company),
      bankName: company.bankName,
      bankAccount: company.bankAccount,
      bankHolder: company.bankHolder,
    },
    clientSnapshot: client ? (partyFromClient(client) as unknown as Prisma.InputJsonValue) : undefined,
  };
}

/** 문서 생성/수정 — 금액은 서버에서 다시 계산합니다. */
export async function saveDocument(
  id: string | null,
  input: DocumentFormInput,
  intent: "draft" | "issue",
): Promise<ActionResult<{ id: string }>> {
  try {
    const companyId = await companyIdForAction();
    const v = documentSchema.parse(input);
    const clientId = v.clientId && v.clientId !== "__none__" ? v.clientId : null;
    const projectId = v.projectId && v.projectId !== "__none__" ? v.projectId : null;

    const lines = v.lines.map((l, index) => {
      const amounts = calcLine(l, v.vatMode);
      return {
        sortOrder: index,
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

    const issueDate = toDate(v.issueDate)!;
    const data = {
      title: v.title,
      clientId,
      projectId,
      issueDate,
      dueDate: toDate(v.dueDate),
      validUntil: toDate(v.validUntil),
      vatMode: v.vatMode,
      supplyAmount,
      vatAmount,
      totalAmount: supplyAmount + vatAmount,
      notes: v.notes || null,
      contractStart: toDate(v.contractStart),
      contractEnd: toDate(v.contractEnd),
      terms: v.terms || null,
      supplierSignature: v.supplierSignature || null,
      clientSignature: v.clientSignature || null,
      clientSignerName: v.clientSignerName || null,
      receiptType: v.receiptType,
    };

    const saved = await prisma.$transaction(async (tx) => {
      if (clientId) {
        await tx.client.findFirstOrThrow({ where: { id: clientId, companyId } });
      }
      if (projectId) {
        await tx.project.findFirstOrThrow({ where: { id: projectId, companyId } });
      }

      if (id) {
        const existing = await tx.document.findFirstOrThrow({ where: { id, companyId } });
        if (existing.status === "CANCELED") throw new Error("취소된 문서는 수정할 수 없습니다.");
        const willBeIssued = intent === "issue" || existing.status === "ISSUED";
        await tx.documentLine.deleteMany({ where: { documentId: id } });
        return tx.document.update({
          where: { id },
          data: {
            ...data,
            ...(willBeIssued ? await snapshots(tx, companyId, clientId) : {}),
            status: willBeIssued ? "ISSUED" : "DRAFT",
            issuedAt: willBeIssued ? (existing.issuedAt ?? new Date()) : null,
            clientSignedAt:
              data.clientSignature && !existing.clientSignedAt ? new Date() : existing.clientSignedAt,
            lines: { create: lines },
          },
        });
      }

      const number = await nextDocumentNumber(tx, companyId, v.type, issueDate);
      return tx.document.create({
        data: {
          ...data,
          companyId,
          type: v.type,
          number,
          status: intent === "issue" ? "ISSUED" : "DRAFT",
          issuedAt: intent === "issue" ? new Date() : null,
          clientSignedAt: data.clientSignature ? new Date() : null,
          ...(intent === "issue" ? await snapshots(tx, companyId, clientId) : {}),
          lines: { create: lines },
        },
      });
    });

    return { ok: true, data: { id: saved.id } };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

export async function issueDocument(id: string): Promise<ActionResult> {
  try {
    const companyId = await companyIdForAction();
    await prisma.$transaction(async (tx) => {
      const doc = await tx.document.findFirstOrThrow({ where: { id, companyId } });
      if (doc.status !== "DRAFT") throw new Error("작성중인 문서만 발행할 수 있습니다.");
      await tx.document.update({
        where: { id },
        data: { status: "ISSUED", issuedAt: new Date(), ...(await snapshots(tx, companyId, doc.clientId)) },
      });
    });
    refresh();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

export async function cancelDocument(id: string): Promise<ActionResult> {
  try {
    const companyId = await companyIdForAction();
    const doc = await prisma.document.findFirstOrThrow({ where: { id, companyId } });
    if (doc.status === "CANCELED") throw new Error("이미 취소된 문서입니다.");
    await prisma.document.update({ where: { id }, data: { status: "CANCELED", shareToken: null } });
    refresh();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

export async function deleteDocument(id: string): Promise<ActionResult> {
  try {
    const companyId = await companyIdForAction();
    const doc = await prisma.document.findFirstOrThrow({
      where: { id, companyId },
      include: { _count: { select: { payments: true } } },
    });
    if (doc.status === "ISSUED") throw new Error("발행된 문서는 먼저 취소한 뒤 삭제할 수 있습니다.");
    if (doc._count.payments > 0) throw new Error("수금 내역이 있는 문서는 삭제할 수 없습니다.");
    await prisma.document.delete({ where: { id } });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

/** 복제(Phase 2 기능) 및 유형 전환(견적서 → 청구서/계약서/세금계산서) */
export async function copyDocument(
  id: string,
  targetType?: DocumentType,
): Promise<ActionResult<{ id: string }>> {
  try {
    const companyId = await companyIdForAction();
    const created = await prisma.$transaction(async (tx) => {
      const src = await tx.document.findFirstOrThrow({
        where: { id, companyId },
        include: { lines: { orderBy: { sortOrder: "asc" } } },
      });
      const type = targetType ?? src.type;
      const now = new Date();
      const issueDate = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
      const number = await nextDocumentNumber(tx, companyId, type, issueDate);
      const plusDays = (d: number) => new Date(issueDate.getTime() + d * 86_400_000);
      return tx.document.create({
        data: {
          companyId,
          type,
          number,
          title: src.title,
          status: "DRAFT",
          clientId: src.clientId,
          projectId: src.projectId,
          issueDate,
          dueDate: type === "INVOICE" || type === "TAX_INVOICE" ? plusDays(14) : null,
          validUntil: type === "QUOTE" ? plusDays(30) : null,
          vatMode: src.vatMode,
          supplyAmount: src.supplyAmount,
          vatAmount: src.vatAmount,
          totalAmount: src.totalAmount,
          notes: src.notes,
          terms: type === "CONTRACT" ? src.terms : null,
          contractStart: type === "CONTRACT" ? src.contractStart : null,
          contractEnd: type === "CONTRACT" ? src.contractEnd : null,
          receiptType: src.receiptType,
          sourceId: targetType && targetType !== src.type ? src.id : null,
          lines: {
            create: src.lines.map((l) => ({
              sortOrder: l.sortOrder,
              itemId: l.itemId,
              name: l.name,
              spec: l.spec,
              quantity: l.quantity,
              unitPrice: l.unitPrice,
              supplyAmount: l.supplyAmount,
              vatAmount: l.vatAmount,
              note: l.note,
            })),
          },
        },
      });
    });
    return { ok: true, data: { id: created.id } };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

/** 외부 공유 링크(열람 + 계약서 원격 서명) 생성 */
export async function createShareLink(id: string): Promise<ActionResult<{ token: string }>> {
  try {
    const companyId = await companyIdForAction();
    const doc = await prisma.document.findFirstOrThrow({ where: { id, companyId } });
    if (doc.status !== "ISSUED") throw new Error("발행된 문서만 공유할 수 있습니다.");
    const token = doc.shareToken ?? randomBytes(18).toString("base64url");
    if (!doc.shareToken) await prisma.document.update({ where: { id }, data: { shareToken: token } });
    refresh();
    return { ok: true, data: { token } };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

export async function revokeShareLink(id: string): Promise<ActionResult> {
  try {
    const companyId = await companyIdForAction();
    await prisma.document.updateMany({ where: { id, companyId }, data: { shareToken: null } });
    refresh();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

/** 공유 링크로 들어온 수급자의 계약서 서명 (로그인 불필요) */
export async function signByToken(input: {
  token: string;
  signerName: string;
  signature: string;
}): Promise<ActionResult> {
  try {
    const v = signatureSchema.parse(input);
    if (v.signature.length > 400_000) throw new Error("서명 이미지가 너무 큽니다.");
    const doc = await prisma.document.findUnique({ where: { shareToken: v.token } });
    if (!doc || doc.status !== "ISSUED") throw new Error("유효하지 않은 링크입니다.");
    if (doc.type !== "CONTRACT") throw new Error("서명이 필요한 문서가 아닙니다.");
    if (doc.clientSignature) throw new Error("이미 서명이 완료된 계약서입니다.");
    await prisma.document.update({
      where: { id: doc.id },
      data: { clientSignature: v.signature, clientSignerName: v.signerName, clientSignedAt: new Date() },
    });
    refresh();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}
