// 문서·프로젝트·결제 상태 값. (서버판에서는 Prisma 가 만들던 enum 을 그대로 옮겼습니다.)
export const DocumentType = {
  QUOTE: "QUOTE",
  INVOICE: "INVOICE",
  CONTRACT: "CONTRACT",
  TAX_INVOICE: "TAX_INVOICE",
  /** 구매내역서: 매입처에서 산 자재·외주 내역 (매입) */
  PURCHASE: "PURCHASE",
} as const;
export type DocumentType = (typeof DocumentType)[keyof typeof DocumentType];

export const DocumentStatus = { DRAFT: "DRAFT", ISSUED: "ISSUED", CANCELED: "CANCELED" } as const;
export type DocumentStatus = (typeof DocumentStatus)[keyof typeof DocumentStatus];

export const VatMode = { EXCLUSIVE: "EXCLUSIVE", INCLUSIVE: "INCLUSIVE", EXEMPT: "EXEMPT" } as const;
export type VatMode = (typeof VatMode)[keyof typeof VatMode];

export const ProjectStatus = { IN_PROGRESS: "IN_PROGRESS", COMPLETED: "COMPLETED", ON_HOLD: "ON_HOLD" } as const;
export type ProjectStatus = (typeof ProjectStatus)[keyof typeof ProjectStatus];

export const PaymentMethod = { TRANSFER: "TRANSFER", CARD: "CARD", CASH: "CASH", OTHER: "OTHER" } as const;
export type PaymentMethod = (typeof PaymentMethod)[keyof typeof PaymentMethod];
