/**
 * 데모 데이터 시드 — `npm run db:seed`
 *
 * - 로그인: demo@dreamerp.kr / demo1234!
 * - 오늘 날짜를 기준으로 최근 12개월의 견적→계약→청구→세금계산서 흐름, 수금, 지출을 만듭니다.
 * - 모든 상호·사업자번호·연락처는 가상의 예시입니다.
 * - 다시 실행하면 데모 계정의 데이터를 지우고 새로 만듭니다(다른 계정은 건드리지 않음).
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { randomUUID } from "node:crypto";
import { PrismaClient, type Prisma } from "../src/generated/prisma/client";
import type { DocumentType, PaymentMethod, VatMode } from "../src/generated/prisma/enums";
import { calcLine, splitVat } from "../src/lib/calc";
import { DOCUMENT_TYPE_META } from "../src/lib/constants";
import { CONTRACT_TERMS_TEMPLATE } from "../src/lib/document-defaults";

const DEMO_EMAIL = "demo@dreamerp.kr";
const DEMO_PASSWORD = "demo1234!";
const DAY = 86_400_000;

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

// 재현 가능한 의사 난수 (mulberry32)
let seedState = 20261216;
function rand() {
  seedState |= 0;
  seedState = (seedState + 0x6d2b79f5) | 0;
  let t = Math.imul(seedState ^ (seedState >>> 15), 1 | seedState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)];
const between = (min: number, max: number) => Math.floor(min + rand() * (max - min + 1));

const today = (() => {
  const n = new Date();
  return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()));
})();
const addDays = (d: Date, days: number) => new Date(d.getTime() + days * DAY);
const minDate = (a: Date, b: Date) => (a < b ? a : b);

const COMPANY = {
  name: "드림스튜디오",
  bizNo: "0000000001",
  ceoName: "김드림",
  address: "서울특별시 마포구 예시로 12, 3층",
  bizType: "서비스업",
  bizItem: "소프트웨어 개발·디자인",
  phone: "02-000-0000",
  email: "hello@dreamstudio.example",
  bankName: "예시은행",
  bankAccount: "000-000000-00-000",
  bankHolder: "김드림(드림스튜디오)",
};

const CLIENTS = [
  { name: "한빛커머스(주)", bizNo: "0000000101", ceoName: "이한빛", contactName: "박지은 팀장", phone: "02-111-0001", email: "pm@hanbit-commerce.example", address: "서울특별시 강남구 예시대로 101", bizType: "도소매", bizItem: "전자상거래" },
  { name: "(주)푸른숲푸드", bizNo: "0000000102", ceoName: "정푸름", contactName: "최민수 과장", phone: "031-222-0002", email: "marketing@greenfood.example", address: "경기도 성남시 분당구 예시로 22", bizType: "제조", bizItem: "식품" },
  { name: "스카이랩", bizNo: "0000000103", ceoName: "한하늘", contactName: "한하늘 대표", phone: "010-0000-0003", email: "ceo@skylab.example", address: "서울특별시 성동구 예시길 3", bizType: "서비스업", bizItem: "교육" },
  { name: "온새미로 출판", bizNo: "0000000104", ceoName: "윤새미", contactName: "김도윤 편집장", phone: "02-444-0004", email: "edit@onsaemiro.example", address: "경기도 파주시 예시길 44", bizType: "출판", bizItem: "도서" },
  { name: "바른치과의원", bizNo: "0000000105", ceoName: "오바른", contactName: "실장 이소라", phone: "02-555-0005", email: "office@barun-dental.example", address: "서울특별시 송파구 예시로 55", bizType: "보건업", bizItem: "치과의원" },
  { name: "모아핀테크(주)", bizNo: "0000000106", ceoName: "서모아", contactName: "장현우 매니저", phone: "02-666-0006", email: "biz@moafintech.example", address: "서울특별시 영등포구 예시로 66", bizType: "정보통신", bizItem: "금융 소프트웨어" },
  { name: "하늘공방", bizNo: "0000000107", ceoName: "문하늘", contactName: "문하늘 대표", phone: "010-0000-0007", email: "hello@haneul-craft.example", address: "부산광역시 해운대구 예시로 7", bizType: "제조", bizItem: "공예품" },
] as const;

const VENDOR = { name: "클라우드웍스(외주)", bizNo: "0000000201", ceoName: "강구름", contactName: "강구름", phone: "010-0000-0201", email: "dev@cloudworks.example", address: "대전광역시 유성구 예시로 201", bizType: "서비스업", bizItem: "소프트웨어 개발", memo: "외주 개발 파트너(매입처)" };

const ITEMS = [
  { name: "웹사이트 기획", spec: "IA·스토리보드", unit: "식", unitPrice: 1_500_000 },
  { name: "UI/UX 디자인", spec: "페이지 단위", unit: "페이지", unitPrice: 350_000 },
  { name: "프론트엔드 개발", spec: "반응형", unit: "페이지", unitPrice: 400_000 },
  { name: "백엔드 API 개발", spec: "REST", unit: "식", unitPrice: 3_000_000 },
  { name: "유지보수", spec: "월 정액", unit: "월", unitPrice: 550_000 },
  { name: "서버 호스팅·운영", spec: "클라우드", unit: "월", unitPrice: 220_000 },
  { name: "로고·BI 디자인", spec: "시안 3종", unit: "식", unitPrice: 1_200_000 },
  { name: "상세페이지 디자인", spec: "모바일 최적화", unit: "건", unitPrice: 450_000 },
  { name: "제품 촬영", spec: "스튜디오", unit: "일", unitPrice: 800_000 },
  { name: "디지털 전환 컨설팅", spec: "", unit: "시간", unitPrice: 150_000 },
] as const;

type LineSpec = { item: number; qty: number };

const DEAL_TEMPLATES: { title: string; lines: LineSpec[] }[] = [
  { title: "브랜드 웹사이트 리뉴얼", lines: [{ item: 0, qty: 1 }, { item: 1, qty: 6 }, { item: 2, qty: 6 }] },
  { title: "쇼핑몰 상세페이지 제작", lines: [{ item: 7, qty: 4 }, { item: 8, qty: 1 }] },
  { title: "모바일 웹 고도화", lines: [{ item: 2, qty: 5 }, { item: 3, qty: 1 }] },
  { title: "BI 리뉴얼 및 로고 디자인", lines: [{ item: 6, qty: 1 }, { item: 1, qty: 2 }] },
  { title: "디지털 전환 컨설팅", lines: [{ item: 9, qty: 12 }] },
  { title: "예약 시스템 API 구축", lines: [{ item: 0, qty: 1 }, { item: 3, qty: 1 }, { item: 2, qty: 3 }] },
  { title: "랜딩페이지 제작", lines: [{ item: 1, qty: 2 }, { item: 2, qty: 2 }] },
];

const PROJECTS = [
  { name: "한빛커머스 리뉴얼", client: 0, status: "IN_PROGRESS", budget: 18_000_000, monthsAgo: 5 },
  { name: "푸른숲 신제품 런칭", client: 1, status: "COMPLETED", budget: 7_500_000, monthsAgo: 10 },
  { name: "스카이랩 학습 플랫폼", client: 2, status: "IN_PROGRESS", budget: 25_000_000, monthsAgo: 3 },
  { name: "바른치과 예약 시스템", client: 4, status: "COMPLETED", budget: 9_000_000, monthsAgo: 8 },
  { name: "모아핀테크 대시보드", client: 5, status: "ON_HOLD", budget: 12_000_000, monthsAgo: 2 },
] as const;

async function main() {
  // 안전장치: 데모 계정은 비밀번호가 공개돼 있으므로 운영 DB나 실제 사용자가 있는 DB에는 만들지 않습니다.
  const force = process.env.ALLOW_DEMO_SEED === "true";
  if (!force && (process.env.VERCEL || process.env.NODE_ENV === "production")) {
    throw new Error("운영 환경에서는 데모 시드를 실행하지 않습니다. (강제로 하려면 ALLOW_DEMO_SEED=true)");
  }
  const others = await prisma.user.count({ where: { email: { not: DEMO_EMAIL } } });
  if (!force && others > 0) {
    throw new Error(`이 DB에는 실제 계정 ${others}개가 있어 데모 계정을 만들지 않습니다. (강제로 하려면 ALLOW_DEMO_SEED=true)`);
  }

  console.log("▶ 데모 계정 초기화");
  await prisma.user.deleteMany({ where: { email: DEMO_EMAIL } }); // Company 이하 Cascade 삭제

  const userId = randomUUID();
  await prisma.user.create({
    data: {
      id: userId,
      name: "김드림",
      email: DEMO_EMAIL,
      emailVerified: true,
      accounts: {
        create: {
          id: randomUUID(),
          accountId: userId,
          providerId: "credential", // Better Auth 이메일·비밀번호 계정
          password: await hashPassword(DEMO_PASSWORD),
        },
      },
    },
  });

  const company = await prisma.company.create({ data: { ...COMPANY, ownerId: userId } });
  const companyId = company.id;
  const supplierSnapshot = {
    name: company.name, bizNo: company.bizNo, ceoName: company.ceoName, address: company.address,
    bizType: company.bizType, bizItem: company.bizItem, phone: company.phone, email: company.email,
  } as Prisma.InputJsonValue;

  console.log("▶ 거래처·품목·프로젝트");
  const clients = await Promise.all(CLIENTS.map((c) => prisma.client.create({ data: { ...c, companyId } })));
  const vendor = await prisma.client.create({ data: { ...VENDOR, companyId } });
  const items = await Promise.all(ITEMS.map((it) => prisma.item.create({ data: { ...it, companyId } })));

  const projects = [];
  for (const p of PROJECTS) {
    const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - p.monthsAgo, 3));
    projects.push(
      await prisma.project.create({
        data: {
          companyId,
          clientId: clients[p.client].id,
          name: p.name,
          status: p.status,
          budget: p.budget,
          startDate: start,
          endDate: p.status === "COMPLETED" ? addDays(start, 75) : addDays(start, 150),
          description: `${CLIENTS[p.client].name} 의뢰 프로젝트`,
        },
      }),
    );
  }

  // ───────── 문서 생성 도우미 ─────────
  const seq = new Map<string, number>();
  const nextNumber = (type: DocumentType, issueDate: Date) => {
    const year = issueDate.getUTCFullYear();
    const key = `${type}:${year}`;
    const v = (seq.get(key) ?? 0) + 1;
    seq.set(key, v);
    return `${DOCUMENT_TYPE_META[type].prefix}-${year}-${String(v).padStart(4, "0")}`;
  };

  type NewDoc = {
    type: DocumentType;
    title: string;
    clientIdx: number;
    projectId?: string | null;
    issueDate: Date;
    lines: LineSpec[];
    vatMode?: VatMode;
    status?: "DRAFT" | "ISSUED" | "CANCELED";
    sourceId?: string;
    receiptType?: boolean;
  };

  async function createDoc(d: NewDoc) {
    const vatMode = d.vatMode ?? "EXCLUSIVE";
    const status = d.status ?? "ISSUED";
    const client = clients[d.clientIdx];
    const lineRows = d.lines.map((l, i) => {
      const it = items[l.item];
      const unitPrice = Number(it.unitPrice);
      const a = calcLine({ quantity: l.qty, unitPrice }, vatMode);
      return {
        sortOrder: i,
        itemId: it.id,
        name: it.name,
        spec: it.spec || null,
        quantity: l.qty,
        unitPrice,
        supplyAmount: a.supplyAmount,
        vatAmount: a.vatAmount,
      };
    });
    const supply = lineRows.reduce((s, l) => s + l.supplyAmount, 0);
    const vat = lineRows.reduce((s, l) => s + l.vatAmount, 0);
    const isBillable = d.type === "INVOICE" || d.type === "TAX_INVOICE";
    return prisma.document.create({
      data: {
        companyId,
        type: d.type,
        number: nextNumber(d.type, d.issueDate),
        title: d.title,
        status,
        clientId: client.id,
        projectId: d.projectId ?? null,
        issueDate: d.issueDate,
        dueDate: isBillable ? addDays(d.issueDate, 30) : null,
        validUntil: d.type === "QUOTE" ? addDays(d.issueDate, 30) : null,
        vatMode,
        supplyAmount: supply,
        vatAmount: vat,
        totalAmount: supply + vat,
        notes:
          d.type === "INVOICE"
            ? `입금 계좌: ${COMPANY.bankName} ${COMPANY.bankAccount} (${COMPANY.bankHolder})`
            : d.type === "QUOTE"
              ? "본 견적은 발행일로부터 30일간 유효합니다."
              : null,
        contractStart: d.type === "CONTRACT" ? d.issueDate : null,
        contractEnd: d.type === "CONTRACT" ? addDays(d.issueDate, 90) : null,
        terms: d.type === "CONTRACT" ? CONTRACT_TERMS_TEMPLATE : null,
        receiptType: d.receiptType ?? false,
        supplierSnapshot: status === "ISSUED" ? supplierSnapshot : undefined,
        clientSnapshot:
          status === "ISSUED"
            ? ({
                name: client.name, bizNo: client.bizNo, ceoName: client.ceoName, address: client.address,
                bizType: client.bizType, bizItem: client.bizItem, phone: client.phone, email: client.email,
                contactName: client.contactName,
              } as Prisma.InputJsonValue)
            : undefined,
        sourceId: d.sourceId,
        issuedAt: status === "ISSUED" ? d.issueDate : null,
        lines: { create: lineRows },
      },
    });
  }

  async function pay(documentId: string, amount: number, paidAt: Date, method: PaymentMethod = "TRANSFER") {
    if (amount <= 0) return;
    await prisma.payment.create({
      data: { companyId, documentId, amount, paidAt: minDate(paidAt, today), method, memo: method === "TRANSFER" ? "계좌 입금" : null },
    });
  }

  // ───────── 12개월치 거래 흐름 ─────────
  console.log("▶ 문서·수금 (12개월)");
  let docCount = 0;
  for (let m = 11; m >= 0; m--) {
    const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - m, 1));
    const deals = between(2, 4);
    for (let k = 0; k < deals; k++) {
      const tpl = pick(DEAL_TEMPLATES);
      const clientIdx = between(0, CLIENTS.length - 1);
      const project = projects.find((p) => p.clientId === clients[clientIdx].id) ?? null;
      const quoteDate = minDate(addDays(monthStart, between(0, 20)), today);
      const lines = tpl.lines.map((l) => ({ item: l.item, qty: Math.max(1, l.qty + between(-1, 2)) }));
      const quote = await createDoc({ type: "QUOTE", title: `${tpl.title} 견적`, clientIdx, projectId: project?.id, issueDate: quoteDate, lines });
      docCount++;

      const roll = rand();
      if (m === 0 && roll < 0.5) continue; // 이번 달 견적 일부는 아직 회신 대기
      if (roll < 0.15) continue; // 수주 실패

      let sourceId = quote.id;
      const big = lines.reduce((s, l) => s + Number(items[l.item].unitPrice) * l.qty, 0) >= 5_000_000;
      if (big) {
        const contract = await createDoc({
          type: "CONTRACT", title: `${tpl.title} 용역 계약`, clientIdx, projectId: project?.id,
          issueDate: minDate(addDays(quoteDate, 3), today), lines, sourceId,
        });
        sourceId = contract.id;
        docCount++;
      }

      const invoiceDate = minDate(addDays(quoteDate, between(5, 12)), today);
      const invoice = await createDoc({
        type: "INVOICE", title: `${tpl.title} 대금 청구`, clientIdx, projectId: project?.id,
        issueDate: invoiceDate, lines, sourceId,
      });
      docCount++;

      // 청구서 → 세금계산서 전환(절반 정도). 매출·수금은 원 청구서에서 한 번만 집계됩니다.
      if (rand() < 0.5) {
        await createDoc({
          type: "TAX_INVOICE", title: `${tpl.title}`, clientIdx, projectId: project?.id,
          issueDate: invoiceDate, lines, sourceId: invoice.id,
        });
        docCount++;
      }

      const total = Number(invoice.totalAmount);
      const age = (today.getTime() - invoiceDate.getTime()) / DAY;
      const r = rand();
      if (age > 60) {
        if (r < 0.88) await pay(invoice.id, total, addDays(invoiceDate, between(7, 35)));
        else await pay(invoice.id, Math.round(total * 0.5), addDays(invoiceDate, 20)); // 장기 미수 일부
      } else if (age > 20) {
        if (r < 0.55) await pay(invoice.id, total, addDays(invoiceDate, between(5, 18)));
        else if (r < 0.8) await pay(invoice.id, Math.round(total * 0.3), addDays(invoiceDate, 10)); // 선금 30%
      } else if (r < 0.25) {
        await pay(invoice.id, total, addDays(invoiceDate, between(1, 5)), "CARD");
      }
    }

    // 월 정액 유지보수: 세금계산서 단독 발행(영수)
    if (m <= 8) {
      const issueDate = minDate(new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth(), 25)), today);
      if (issueDate.getUTCMonth() === monthStart.getUTCMonth()) {
        const tax = await createDoc({
          type: "TAX_INVOICE", title: "웹사이트 유지보수·호스팅", clientIdx: 4,
          projectId: projects[3].id, issueDate, lines: [{ item: 4, qty: 1 }, { item: 5, qty: 1 }], receiptType: true,
        });
        docCount++;
        if (m > 0) await pay(tax.id, Number(tax.totalAmount), addDays(issueDate, 3));
      }
    }
  }

  // 작성 중 문서·취소 문서 예시
  await createDoc({ type: "QUOTE", title: "하늘공방 온라인 스토어 견적(작성 중)", clientIdx: 6, issueDate: today, lines: [{ item: 7, qty: 3 }, { item: 8, qty: 1 }], status: "DRAFT" });
  await createDoc({ type: "INVOICE", title: "모아핀테크 대시보드 1차 청구(작성 중)", clientIdx: 5, projectId: projects[4].id, issueDate: today, lines: [{ item: 3, qty: 1 }], status: "DRAFT" });
  await createDoc({ type: "INVOICE", title: "온새미로 이벤트 페이지(취소)", clientIdx: 3, issueDate: addDays(today, -40), lines: [{ item: 1, qty: 1 }], status: "CANCELED" });
  docCount += 3;

  // 일련번호 테이블을 실제 발급 번호와 맞춤(이후 앱에서 이어서 채번)
  for (const [key, lastValue] of seq) {
    const [type, year] = key.split(":");
    await prisma.documentSequence.create({ data: { companyId, type: type as DocumentType, year: Number(year), lastValue } });
  }

  // ───────── 지출 ─────────
  console.log("▶ 지출");
  let expenseCount = 0;
  const expense = async (e: { category: string; description: string; spentAt: Date; total: number; hasTaxInvoice: boolean; vendorId?: string; projectId?: string }) => {
    if (e.spentAt > today) return;
    const amounts = splitVat(e.total, e.hasTaxInvoice);
    await prisma.expense.create({
      data: {
        companyId, category: e.category, description: e.description, spentAt: e.spentAt,
        hasTaxInvoice: e.hasTaxInvoice, vendorId: e.vendorId, projectId: e.projectId, ...amounts,
      },
    });
    expenseCount++;
  };
  for (let m = 11; m >= 0; m--) {
    const y = today.getUTCFullYear();
    const mo = today.getUTCMonth() - m;
    const at = (day: number) => new Date(Date.UTC(y, mo, day));
    await expense({ category: "임차료", description: "공유오피스 월 이용료", spentAt: at(1), total: 1_100_000, hasTaxInvoice: true });
    await expense({ category: "소프트웨어·구독", description: "디자인·협업 툴 구독", spentAt: at(5), total: between(88_000, 132_000), hasTaxInvoice: true });
    await expense({ category: "통신비", description: "인터넷·휴대폰", spentAt: at(10), total: between(66_000, 88_000), hasTaxInvoice: true });
    await expense({ category: "교통·출장", description: "고객사 미팅 교통비", spentAt: at(between(8, 26)), total: between(20_000, 90_000), hasTaxInvoice: false });
    await expense({ category: "식대·접대", description: "고객 미팅 식대", spentAt: at(between(8, 26)), total: between(35_000, 160_000), hasTaxInvoice: false });
    if (rand() < 0.45) {
      await expense({
        category: "외주비", description: "프론트엔드 외주 개발", spentAt: at(between(12, 24)),
        total: between(15, 40) * 110_000, hasTaxInvoice: true, vendorId: vendor.id, projectId: pick(projects).id,
      });
    }
    if (rand() < 0.25) {
      await expense({ category: "장비·비품", description: "모니터·주변기기", spentAt: at(between(3, 27)), total: between(150_000, 900_000), hasTaxInvoice: true });
    }
    if (rand() < 0.3) {
      await expense({ category: "광고·마케팅", description: "포트폴리오 광고 집행", spentAt: at(between(3, 27)), total: between(110_000, 550_000), hasTaxInvoice: true });
    }
  }

  console.log(`✔ 완료: 거래처 ${clients.length + 1}, 품목 ${items.length}, 프로젝트 ${projects.length}, 문서 ${docCount}, 지출 ${expenseCount}`);
  console.log(`  로그인 → ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
