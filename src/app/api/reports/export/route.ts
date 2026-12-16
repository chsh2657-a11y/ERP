import { getSession } from "@/server/context";
import { prisma } from "@/lib/prisma";
import { getYearReport } from "@/server/queries";

// 엑셀에서 한글이 깨지지 않도록 UTF-8 BOM 을 붙인 CSV
export async function GET(request: Request) {
  const session = await getSession();
  if (!session) return new Response("로그인이 필요합니다.", { status: 401 });
  const company = await prisma.company.findUnique({ where: { ownerId: session.user.id }, select: { id: true } });
  if (!company) return new Response("사업자 정보가 없습니다.", { status: 404 });
  const yearParam = new URL(request.url).searchParams.get("year");
  const year = yearParam && /^\d{4}$/.test(yearParam) ? Number(yearParam) : new Date().getFullYear();
  const r = await getYearReport(company.id, year);
  const header = ["월", "매출 공급가액", "매출세액", "매입 공급가액", "매입세액", "수금액", "영업이익"];
  const rows = r.months.map((m) => [`${year}-${String(m.month).padStart(2, "0")}`, m.salesSupply, m.salesVat, m.purchaseSupply, m.purchaseVat, m.collected, m.profit]);
  rows.push(["합계", r.totals.salesSupply, r.totals.salesVat, r.totals.purchaseSupply, r.totals.purchaseVat, r.totals.collected, r.totals.profit]);
  rows.push([]);
  rows.push(["신고기간", "기간", "매출세액", "매입세액", "납부(환급) 예상"]);
  for (const p of r.periods) rows.push([p.label, p.range, p.salesVat, p.purchaseVat, p.payable]);
  const csv = "﻿" + [header, ...rows].map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="report-${year}.csv"; filename*=UTF-8''${encodeURIComponent(`DreamERP_${year}년_리포트.csv`)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
