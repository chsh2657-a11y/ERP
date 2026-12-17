import { calcLine, splitVat } from "@/lib/calc";
import { DOCUMENT_TYPE_META } from "@/lib/constants";
import { CONTRACT_TERMS_TEMPLATE, isoDay } from "@/lib/document-defaults";
import type { DocumentStatus, DocumentType, PaymentMethod, ProjectStatus, VatMode } from "@/lib/enums";
import { partyFromClient, supplierSnapshot } from "./dto";
import type { Client, Company, Dataset, ErpDocument, Expense, Item, Payment, Project } from "./types";

// 데모 데이터: 오늘 날짜를 기준으로 최근 12개월의 견적→계약→청구→세금계산서 흐름, 수금, 지출을 만듭니다.
// 데모 모드는 저장도 동기화도 하지 않습니다. 모든 상호·사업자번호·연락처는 가상의 예시입니다.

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

const PROJECTS: { name: string; client: number; status: ProjectStatus; budget: number; monthsAgo: number }[] = [
  { name: "한빛커머스 리뉴얼", client: 0, status: "IN_PROGRESS", budget: 18_000_000, monthsAgo: 5 },
  { name: "푸른숲 신제품 런칭", client: 1, status: "COMPLETED", budget: 7_500_000, monthsAgo: 10 },
  { name: "스카이랩 학습 플랫폼", client: 2, status: "IN_PROGRESS", budget: 25_000_000, monthsAgo: 3 },
  { name: "바른치과 예약 시스템", client: 4, status: "COMPLETED", budget: 9_000_000, monthsAgo: 8 },
  { name: "모아핀테크 대시보드", client: 5, status: "ON_HOLD", budget: 12_000_000, monthsAgo: 2 },
];

export function makeDemoData(now = new Date()): Dataset {
  // 재현 가능한 의사 난수 (mulberry32)
  let seedState = 20261216;
  const rand = () => {
    seedState |= 0;
    seedState = (seedState + 0x6d2b79f5) | 0;
    let t = Math.imul(seedState ^ (seedState >>> 15), 1 | seedState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)];
  const between = (min: number, max: number) => Math.floor(min + rand() * (max - min + 1));

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const addDays = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
  const minDate = (a: Date, b: Date) => (a < b ? a : b);
  let counter = 0;
  const id = (prefix: string) => `demo-${prefix}-${(++counter).toString(36)}`;
  const stamp = (d: Date) => new Date(d.getTime() + 9 * 3_600_000).toISOString();

  const created = stamp(addDays(today, -400));
  const company: Company = { ...COMPANY, signature: null, updatedAt: created };
  const clients: Client[] = CLIENTS.map((c) => ({ ...c, memo: null, id: id("c"), createdAt: created, updatedAt: created }));
  const vendor: Client = { ...VENDOR, id: id("c"), createdAt: created, updatedAt: created };
  const items: Item[] = ITEMS.map((it) => ({ ...it, memo: null, id: id("i"), createdAt: created, updatedAt: created }));
  const projects: Project[] = PROJECTS.map((p) => {
    const start = new Date(today.getFullYear(), today.getMonth() - p.monthsAgo, 3);
    return {
      id: id("p"),
      code: null,
      clientId: clients[p.client].id,
      name: p.name,
      status: p.status,
      budget: p.budget,
      startDate: isoDay(start),
      endDate: isoDay(addDays(start, p.status === "COMPLETED" ? 75 : 150)),
      description: `${CLIENTS[p.client].name} 의뢰 프로젝트`,
      createdAt: stamp(start),
      updatedAt: stamp(start),
    };
  });

  // 프로젝트 번호: 시작한 해 안에서 시작 순서대로 P-YYYY-001, 002 …
  const projectSeq = new Map<string, number>();
  for (const p of [...projects].sort((a, b) => (a.startDate ?? "").localeCompare(b.startDate ?? ""))) {
    const year = (p.startDate ?? isoDay(today)).slice(0, 4);
    const n = (projectSeq.get(year) ?? 0) + 1;
    projectSeq.set(year, n);
    p.code = `P-${year}-${String(n).padStart(3, "0")}`;
  }

  const documents: ErpDocument[] = [];
  const payments: Payment[] = [];
  const seq = new Map<string, number>();
  const nextNumber = (type: DocumentType, issueDate: Date) => {
    const key = `${type}:${issueDate.getFullYear()}`;
    const v = (seq.get(key) ?? 0) + 1;
    seq.set(key, v);
    return `${DOCUMENT_TYPE_META[type].prefix}-${issueDate.getFullYear()}-${String(v).padStart(4, "0")}`;
  };

  type NewDoc = {
    type: DocumentType;
    title: string;
    clientIdx: number;
    projectId?: string | null;
    issueDate: Date;
    lines: LineSpec[];
    vatMode?: VatMode;
    status?: DocumentStatus;
    sourceId?: string;
    receiptType?: boolean;
  };

  const createDoc = (d: NewDoc) => {
    const vatMode = d.vatMode ?? "EXCLUSIVE";
    const status = d.status ?? "ISSUED";
    const client = clients[d.clientIdx];
    const lines = d.lines.map((l) => {
      const it = items[l.item];
      const a = calcLine({ quantity: l.qty, unitPrice: it.unitPrice }, vatMode);
      return {
        itemId: it.id,
        name: it.name,
        spec: it.spec || null,
        quantity: l.qty,
        unitPrice: it.unitPrice,
        supplyAmount: a.supplyAmount,
        vatAmount: a.vatAmount,
        note: null,
      };
    });
    const supply = lines.reduce((s, l) => s + l.supplyAmount, 0);
    const vat = lines.reduce((s, l) => s + l.vatAmount, 0);
    const isBillable = d.type === "INVOICE" || d.type === "TAX_INVOICE";
    const at = stamp(d.issueDate);
    const doc: ErpDocument = {
      id: id("d"),
      type: d.type,
      number: nextNumber(d.type, d.issueDate),
      title: d.title,
      status,
      clientId: client.id,
      projectId: d.projectId ?? null,
      issueDate: isoDay(d.issueDate),
      dueDate: isBillable ? isoDay(addDays(d.issueDate, 30)) : null,
      validUntil: d.type === "QUOTE" ? isoDay(addDays(d.issueDate, 30)) : null,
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
      contractStart: d.type === "CONTRACT" ? isoDay(d.issueDate) : null,
      contractEnd: d.type === "CONTRACT" ? isoDay(addDays(d.issueDate, 90)) : null,
      terms: d.type === "CONTRACT" ? CONTRACT_TERMS_TEMPLATE : null,
      supplierSignature: null,
      clientSignature: null,
      clientSignerName: null,
      clientSignedAt: null,
      receiptType: d.receiptType ?? false,
      supplierSnapshot: status === "ISSUED" ? supplierSnapshot(company) : null,
      clientSnapshot: status === "ISSUED" ? partyFromClient(client) : null,
      sourceId: d.sourceId ?? null,
      issuedAt: status === "ISSUED" ? at : null,
      lines,
      createdAt: at,
      updatedAt: at,
    };
    documents.push(doc);
    return doc;
  };

  const pay = (documentId: string, amount: number, paidAt: Date, method: PaymentMethod = "TRANSFER") => {
    if (amount <= 0) return;
    const when = minDate(paidAt, today);
    payments.push({
      id: id("pay"),
      documentId,
      amount,
      paidAt: isoDay(when),
      method,
      memo: method === "TRANSFER" ? "계좌 입금" : null,
      createdAt: stamp(when),
      updatedAt: stamp(when),
    });
  };

  for (let m = 11; m >= 0; m--) {
    const monthStart = new Date(today.getFullYear(), today.getMonth() - m, 1);
    const deals = between(2, 4);
    for (let k = 0; k < deals; k++) {
      const tpl = pick(DEAL_TEMPLATES);
      const clientIdx = between(0, CLIENTS.length - 1);
      const project = projects.find((p) => p.clientId === clients[clientIdx].id) ?? null;
      const quoteDate = minDate(addDays(monthStart, between(0, 20)), today);
      const lines = tpl.lines.map((l) => ({ item: l.item, qty: Math.max(1, l.qty + between(-1, 2)) }));
      const quote = createDoc({ type: "QUOTE", title: `${tpl.title} 견적`, clientIdx, projectId: project?.id, issueDate: quoteDate, lines });

      const roll = rand();
      if (m === 0 && roll < 0.5) continue; // 이번 달 견적 일부는 아직 회신 대기
      if (roll < 0.15) continue; // 수주 실패

      let sourceId = quote.id;
      const big = lines.reduce((s, l) => s + items[l.item].unitPrice * l.qty, 0) >= 5_000_000;
      if (big) {
        const contract = createDoc({
          type: "CONTRACT",
          title: `${tpl.title} 용역 계약`,
          clientIdx,
          projectId: project?.id,
          issueDate: minDate(addDays(quoteDate, 3), today),
          lines,
          sourceId,
        });
        sourceId = contract.id;
      }

      const invoiceDate = minDate(addDays(quoteDate, between(5, 12)), today);
      const invoice = createDoc({ type: "INVOICE", title: `${tpl.title} 대금 청구`, clientIdx, projectId: project?.id, issueDate: invoiceDate, lines, sourceId });

      // 청구서 → 세금계산서 전환(절반 정도). 매출·수금은 원 청구서에서 한 번만 집계됩니다.
      if (rand() < 0.5) {
        createDoc({ type: "TAX_INVOICE", title: tpl.title, clientIdx, projectId: project?.id, issueDate: invoiceDate, lines, sourceId: invoice.id });
      }

      const total = invoice.totalAmount;
      const age = (today.getTime() - invoiceDate.getTime()) / 86_400_000;
      const r = rand();
      if (age > 60) {
        if (r < 0.88) pay(invoice.id, total, addDays(invoiceDate, between(7, 35)));
        else pay(invoice.id, Math.round(total * 0.5), addDays(invoiceDate, 20)); // 장기 미수 일부
      } else if (age > 20) {
        if (r < 0.55) pay(invoice.id, total, addDays(invoiceDate, between(5, 18)));
        else if (r < 0.8) pay(invoice.id, Math.round(total * 0.3), addDays(invoiceDate, 10)); // 선금 30%
      } else if (r < 0.25) {
        pay(invoice.id, total, addDays(invoiceDate, between(1, 5)), "CARD");
      }
    }

    // 월 정액 유지보수: 세금계산서 단독 발행(영수)
    if (m <= 8) {
      const issueDate = minDate(new Date(monthStart.getFullYear(), monthStart.getMonth(), 25), today);
      if (issueDate.getMonth() === monthStart.getMonth()) {
        const tax = createDoc({
          type: "TAX_INVOICE",
          title: "웹사이트 유지보수·호스팅",
          clientIdx: 4,
          projectId: projects[3].id,
          issueDate,
          lines: [{ item: 4, qty: 1 }, { item: 5, qty: 1 }],
          receiptType: true,
        });
        if (m > 0) pay(tax.id, tax.totalAmount, addDays(issueDate, 3));
      }
    }
  }

  // 작성 중 문서·취소 문서 예시
  createDoc({ type: "QUOTE", title: "하늘공방 온라인 스토어 견적(작성 중)", clientIdx: 6, issueDate: today, lines: [{ item: 7, qty: 3 }, { item: 8, qty: 1 }], status: "DRAFT" });
  createDoc({ type: "INVOICE", title: "모아핀테크 대시보드 1차 청구(작성 중)", clientIdx: 5, projectId: projects[4].id, issueDate: today, lines: [{ item: 3, qty: 1 }], status: "DRAFT" });
  createDoc({ type: "INVOICE", title: "온새미로 이벤트 페이지(취소)", clientIdx: 3, issueDate: addDays(today, -40), lines: [{ item: 1, qty: 1 }], status: "CANCELED" });

  const expenses: Expense[] = [];
  const expense = (e: { category: string; description: string; spentAt: Date; total: number; hasTaxInvoice: boolean; vendorId?: string; projectId?: string }) => {
    if (e.spentAt > today) return;
    const at = stamp(e.spentAt);
    expenses.push({
      id: id("e"),
      category: e.category,
      description: e.description,
      spentAt: isoDay(e.spentAt),
      hasTaxInvoice: e.hasTaxInvoice,
      vendorId: e.vendorId ?? null,
      projectId: e.projectId ?? null,
      memo: null,
      ...splitVat(e.total, e.hasTaxInvoice),
      createdAt: at,
      updatedAt: at,
    });
  };
  for (let m = 11; m >= 0; m--) {
    const at = (day: number) => new Date(today.getFullYear(), today.getMonth() - m, day);
    expense({ category: "임차료", description: "공유오피스 월 이용료", spentAt: at(1), total: 1_100_000, hasTaxInvoice: true });
    expense({ category: "소프트웨어·구독", description: "디자인·협업 툴 구독", spentAt: at(5), total: between(88_000, 132_000), hasTaxInvoice: true });
    expense({ category: "통신비", description: "인터넷·휴대폰", spentAt: at(10), total: between(66_000, 88_000), hasTaxInvoice: true });
    expense({ category: "교통·출장", description: "고객사 미팅 교통비", spentAt: at(between(8, 26)), total: between(20_000, 90_000), hasTaxInvoice: false });
    expense({ category: "식대·접대", description: "고객 미팅 식대", spentAt: at(between(8, 26)), total: between(35_000, 160_000), hasTaxInvoice: false });
    if (rand() < 0.45) {
      expense({
        category: "외주비",
        description: "프론트엔드 외주 개발",
        spentAt: at(between(12, 24)),
        total: between(15, 40) * 110_000,
        hasTaxInvoice: true,
        vendorId: vendor.id,
        projectId: pick(projects).id,
      });
    }
    if (rand() < 0.25) expense({ category: "장비·비품", description: "모니터·주변기기", spentAt: at(between(3, 27)), total: between(150_000, 900_000), hasTaxInvoice: true });
    if (rand() < 0.3) expense({ category: "광고·마케팅", description: "포트폴리오 광고 집행", spentAt: at(between(3, 27)), total: between(110_000, 550_000), hasTaxInvoice: true });
  }

  // 구매내역서(매입): 프로젝트에 들어간 자재·외주를 품목별로 기록합니다. 거래처 자리는 구매처입니다.
  const purchase = (p: {
    title: string;
    projectId: string;
    issueDate: Date;
    lines: { name: string; spec?: string; qty: number; unitPrice: number }[];
    status?: DocumentStatus;
    taxInvoiceReceived?: boolean;
  }) => {
    const status = p.status ?? "ISSUED";
    const lines = p.lines.map((l) => {
      const a = calcLine({ quantity: l.qty, unitPrice: l.unitPrice }, "EXCLUSIVE");
      return { itemId: null, name: l.name, spec: l.spec ?? null, quantity: l.qty, unitPrice: l.unitPrice, supplyAmount: a.supplyAmount, vatAmount: a.vatAmount, note: null };
    });
    const supply = lines.reduce((s, l) => s + l.supplyAmount, 0);
    const vat = lines.reduce((s, l) => s + l.vatAmount, 0);
    const at = stamp(p.issueDate);
    documents.push({
      id: id("d"),
      type: "PURCHASE",
      number: nextNumber("PURCHASE", p.issueDate),
      title: p.title,
      status,
      clientId: vendor.id,
      projectId: p.projectId,
      issueDate: isoDay(p.issueDate),
      dueDate: null,
      validUntil: null,
      vatMode: "EXCLUSIVE",
      supplyAmount: supply,
      vatAmount: vat,
      totalAmount: supply + vat,
      notes: null,
      contractStart: null,
      contractEnd: null,
      terms: null,
      supplierSignature: null,
      clientSignature: null,
      clientSignerName: null,
      clientSignedAt: null,
      receiptType: false,
      taxInvoiceReceived: p.taxInvoiceReceived ?? true,
      supplierSnapshot: status === "ISSUED" ? supplierSnapshot(company) : null,
      clientSnapshot: status === "ISSUED" ? partyFromClient(vendor) : null,
      sourceId: null,
      issuedAt: status === "ISSUED" ? at : null,
      lines,
      createdAt: at,
      updatedAt: at,
    });
  };
  const hanbit = projects[0];
  const skylab = projects[2];
  purchase({
    title: "한빛커머스 리뉴얼 — 외주 퍼블리싱",
    projectId: hanbit.id,
    issueDate: addDays(today, -40),
    lines: [
      { name: "반응형 퍼블리싱", spec: "외주", qty: 8, unitPrice: 250_000 },
      { name: "크로스브라우징 점검", qty: 1, unitPrice: 300_000 },
    ],
  });
  purchase({
    title: "스카이랩 학습 플랫폼 — 서버 장비",
    projectId: skylab.id,
    issueDate: addDays(today, -12),
    lines: [
      { name: "테스트용 태블릿", spec: "10인치", qty: 2, unitPrice: 390_000 },
      { name: "스톡 이미지 라이선스", qty: 1, unitPrice: 180_000 },
    ],
  });
  purchase({
    title: "스카이랩 학습 플랫폼 — 영상 촬영 외주(작성 중)",
    projectId: skylab.id,
    issueDate: today,
    lines: [{ name: "강의 영상 촬영", spec: "1일", qty: 1, unitPrice: 900_000 }],
    status: "DRAFT",
  });

  return {
    format: 1,
    company,
    clients: [...clients, vendor],
    projects,
    items,
    documents,
    payments,
    expenses,
    deleted: {},
  };
}
