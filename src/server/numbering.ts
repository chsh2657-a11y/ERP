import "server-only";
import type { DocumentType } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { DOCUMENT_TYPE_META } from "@/lib/constants";

/** 유형·연도별 일련번호 채번: 예) INV-2026-0007 */
export async function nextDocumentNumber(
  tx: Prisma.TransactionClient,
  companyId: string,
  type: DocumentType,
  issueDate: Date,
) {
  const year = issueDate.getUTCFullYear();
  const seq = await tx.documentSequence.upsert({
    where: { companyId_type_year: { companyId, type, year } },
    create: { companyId, type, year, lastValue: 1 },
    update: { lastValue: { increment: 1 } },
  });
  return `${DOCUMENT_TYPE_META[type].prefix}-${year}-${String(seq.lastValue).padStart(4, "0")}`;
}
