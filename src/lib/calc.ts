// 부가가치세 계산 로직 — 클라이언트(실시간 미리보기)와 서버(저장 시 재계산)가 동일한 함수를 사용합니다.
export type VatModeValue = "EXCLUSIVE" | "INCLUSIVE" | "EXEMPT";

export const VAT_RATE = 0.1;

export interface LineInput {
  quantity: number;
  unitPrice: number;
}

export interface LineAmounts {
  supplyAmount: number;
  vatAmount: number;
  total: number;
}

/**
 * 한 줄의 공급가액·세액 계산
 * - EXCLUSIVE(부가세 별도): 공급가액 = 수량×단가(원 미만 반올림), 세액 = 공급가액×10%(원 미만 절사)
 * - INCLUSIVE(부가세 포함): 합계 = 수량×단가, 공급가액 = 합계÷1.1(원 미만 반올림), 세액 = 합계−공급가액
 * - EXEMPT(면세/영세): 세액 0
 */
export function calcLine({ quantity, unitPrice }: LineInput, mode: VatModeValue): LineAmounts {
  const gross = Math.round((Number(quantity) || 0) * (Number(unitPrice) || 0));
  if (mode === "INCLUSIVE") {
    const supplyAmount = Math.round(gross / (1 + VAT_RATE));
    return { supplyAmount, vatAmount: gross - supplyAmount, total: gross };
  }
  if (mode === "EXEMPT") {
    return { supplyAmount: gross, vatAmount: 0, total: gross };
  }
  const vatAmount = Math.floor(gross * VAT_RATE);
  return { supplyAmount: gross, vatAmount, total: gross + vatAmount };
}

export function calcTotals(lines: LineInput[], mode: VatModeValue) {
  return lines.reduce(
    (acc, line) => {
      const r = calcLine(line, mode);
      acc.supplyAmount += r.supplyAmount;
      acc.vatAmount += r.vatAmount;
      acc.totalAmount += r.total;
      return acc;
    },
    { supplyAmount: 0, vatAmount: 0, totalAmount: 0 },
  );
}

/** 지출: 합계 금액에서 공급가액/세액 분리 (세금계산서 수취 시 10/110) */
export function splitVat(total: number, hasTaxInvoice: boolean) {
  if (!hasTaxInvoice) return { supplyAmount: total, vatAmount: 0, totalAmount: total };
  const supplyAmount = Math.round(total / (1 + VAT_RATE));
  return { supplyAmount, vatAmount: total - supplyAmount, totalAmount: total };
}
