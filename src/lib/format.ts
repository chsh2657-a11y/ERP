import { format } from "date-fns";
import { ko } from "date-fns/locale";

const krw = new Intl.NumberFormat("ko-KR");

/** 1234567 → "1,234,567" */
export function formatNumber(value: number | null | undefined) {
  return krw.format(Math.round(value ?? 0));
}

/** 1234567 → "₩1,234,567" */
export function formatKRW(value: number | null | undefined) {
  return `₩${formatNumber(value)}`;
}

/** 큰 금액을 "1.2억", "350만" 처럼 축약 */
export function formatCompactKRW(value: number) {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 100_000_000) return `${sign}${(abs / 100_000_000).toFixed(abs >= 1_000_000_000 ? 0 : 1)}억`;
  if (abs >= 10_000) return `${sign}${Math.round(abs / 10_000).toLocaleString("ko-KR")}만`;
  return `${sign}${formatNumber(abs)}`;
}

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** "YYYY-MM-DD" 는 기기의 현지 날짜로, 그 밖의 문자열은 시각으로 해석합니다. */
function parseDate(value: Date | string) {
  if (typeof value !== "string") return value;
  const m = DATE_ONLY.exec(value);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(value);
}

export function formatDate(value: Date | string | null | undefined, pattern = "yyyy-MM-dd") {
  if (!value) return "-";
  return format(parseDate(value), pattern, { locale: ko });
}

/** <input type="date"> 값 (yyyy-MM-dd) */
export function toDateInput(value: Date | string | null | undefined) {
  if (!value) return "";
  if (typeof value === "string" && DATE_ONLY.test(value.slice(0, 10))) return value.slice(0, 10);
  return format(parseDate(value), "yyyy-MM-dd");
}

const DIGITS = ["", "일", "이", "삼", "사", "오", "육", "칠", "팔", "구"];
const SMALL_UNITS = ["", "십", "백", "천"];
const BIG_UNITS = ["", "만", "억", "조", "경"];

/** 1,100,000 → "일백일십만" (문서의 '일금 ○○원정' 표기용) */
export function numberToKorean(value: number) {
  let n = Math.floor(Math.abs(value));
  if (n === 0) return "영";
  const groups: string[] = [];
  let groupIndex = 0;
  while (n > 0) {
    const chunk = n % 10_000;
    if (chunk > 0) {
      let text = "";
      const digits = String(chunk).padStart(4, "0").split("").map(Number);
      digits.forEach((d, i) => {
        if (d === 0) return;
        text += DIGITS[d] + SMALL_UNITS[3 - i];
      });
      groups.unshift(text + BIG_UNITS[groupIndex]);
    }
    n = Math.floor(n / 10_000);
    groupIndex += 1;
  }
  return groups.join("");
}

/** 사업자등록번호 1234567890 → 123-45-67890 */
export function formatBizNo(value: string | null | undefined) {
  if (!value) return "";
  const digits = value.replace(/\D/g, "");
  if (digits.length !== 10) return value;
  return `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`;
}
