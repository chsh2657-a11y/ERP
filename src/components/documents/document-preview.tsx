import type { DocumentView, PartyInfo } from "@/data/dto";
import { DOCUMENT_TYPE_META, VAT_MODE_LABEL } from "@/lib/constants";
import { formatBizNo, formatDate, formatNumber, numberToKorean } from "@/lib/format";
import { cn } from "@/lib/utils";

// 서버/클라이언트 양쪽에서 쓰는 문서 미리보기 (훅 없음).
// 화면이 다크 모드여도 문서는 종이처럼 보이도록 고정 색을 사용합니다.

const TITLE_SPACED: Record<DocumentView["type"], string> = {
  QUOTE: "견 적 서",
  INVOICE: "청 구 서",
  CONTRACT: "계 약 서",
  TAX_INVOICE: "세 금 계 산 서",
  PURCHASE: "구 매 내 역 서",
};

function PartyTable({ title, party, signature }: { title: string; party: PartyInfo | null; signature?: string | null }) {
  const rows: [string, string | null | undefined][] = [
    ["등록번호", formatBizNo(party?.bizNo)],
    ["상호", party?.name],
    ["대표자", party?.ceoName],
    ["주소", party?.address],
    ["업태 / 종목", [party?.bizType, party?.bizItem].filter(Boolean).join(" / ")],
    ["연락처", [party?.phone, party?.email].filter(Boolean).join(" · ")],
  ];
  // 서명은 표 위에 겹쳐 놓지 않고 '대표자' 칸 안에 넣습니다 ("홍길동 (서명)" 형식).
  return (
    <div>
      <p className="mb-1 text-[11px] font-semibold tracking-wide text-neutral-500">{title}</p>
      <table className="w-full border-collapse text-[11px]">
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k}>
              <th className="w-20 whitespace-nowrap border border-neutral-300 bg-neutral-50 px-2 py-1 text-left font-medium text-neutral-600">{k}</th>
              <td className="border border-neutral-300 px-2 py-1 text-neutral-900">
                {k === "대표자" && signature ? (
                  <span className="flex items-center justify-between gap-2">
                    <span>{v || " "}</span>
                    <span className="flex shrink-0 items-center gap-1 text-[10px] text-neutral-400">
                      (서명)
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={signature} alt="공급자 서명" data-testid="supplier-signature" className="h-7 w-20 object-contain mix-blend-multiply" />
                    </span>
                  </span>
                ) : (
                  v || " "
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TaxInvoiceParty({ title, party, accent }: { title: string; party: PartyInfo | null; accent: string }) {
  return (
    <div className="flex">
      <div className={cn("flex w-6 items-center justify-center border text-center text-[11px] font-semibold leading-tight [writing-mode:vertical-rl]", accent)}>
        {title}
      </div>
      <table className="w-full border-collapse text-[11px]">
        <tbody>
          <tr>
            <th className={cn("w-16 whitespace-nowrap border px-1.5 py-1 text-left font-medium", accent)}>등록번호</th>
            <td colSpan={3} className="border border-neutral-300 px-1.5 py-1 font-medium tracking-wider">
              {formatBizNo(party?.bizNo) || " "}
            </td>
          </tr>
          <tr>
            <th className={cn("whitespace-nowrap border px-1.5 py-1 text-left font-medium", accent)}>상호</th>
            <td className="border border-neutral-300 px-1.5 py-1">{party?.name || " "}</td>
            <th className={cn("w-10 whitespace-nowrap border px-1.5 py-1 text-left font-medium", accent)}>성명</th>
            <td className="border border-neutral-300 px-1.5 py-1">{party?.ceoName || " "}</td>
          </tr>
          <tr>
            <th className={cn("whitespace-nowrap border px-1.5 py-1 text-left font-medium", accent)}>사업장</th>
            <td colSpan={3} className="border border-neutral-300 px-1.5 py-1">{party?.address || " "}</td>
          </tr>
          <tr>
            <th className={cn("whitespace-nowrap border px-1.5 py-1 text-left font-medium", accent)}>업태</th>
            <td className="border border-neutral-300 px-1.5 py-1">{party?.bizType || " "}</td>
            <th className={cn("whitespace-nowrap border px-1.5 py-1 text-left font-medium", accent)}>종목</th>
            <td className="border border-neutral-300 px-1.5 py-1">{party?.bizItem || " "}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function TaxInvoiceBody({ doc }: { doc: DocumentView }) {
  const supplierAccent = "border-rose-300 bg-rose-50 text-rose-800";
  const buyerAccent = "border-sky-300 bg-sky-50 text-sky-800";
  const date = new Date(doc.issueDate);
  return (
    <div className="space-y-3">
      <div className="grid gap-2 md:grid-cols-2">
        <TaxInvoiceParty title="공급자" party={doc.supplier} accent={supplierAccent} />
        <TaxInvoiceParty title="공급받는자" party={doc.client} accent={buyerAccent} />
      </div>
      <table className="w-full border-collapse text-[11px]">
        <thead>
          <tr className="bg-neutral-50 text-neutral-600">
            <th className="border border-neutral-300 px-1.5 py-1 font-medium">작성일자</th>
            <th className="border border-neutral-300 px-1.5 py-1 font-medium">공급가액</th>
            <th className="border border-neutral-300 px-1.5 py-1 font-medium">세액</th>
            <th className="border border-neutral-300 px-1.5 py-1 font-medium">비고</th>
          </tr>
        </thead>
        <tbody>
          <tr className="text-center">
            <td className="border border-neutral-300 px-1.5 py-1">{formatDate(doc.issueDate)}</td>
            <td className="num border border-neutral-300 px-1.5 py-1 text-right">{formatNumber(doc.supplyAmount)}</td>
            <td className="num border border-neutral-300 px-1.5 py-1 text-right">{formatNumber(doc.vatAmount)}</td>
            <td className="border border-neutral-300 px-1.5 py-1">{doc.title}</td>
          </tr>
        </tbody>
      </table>
      <div className="overflow-x-auto">
      <table className="w-full min-w-[30rem] border-collapse text-[11px] sm:min-w-0">
        <thead>
          <tr className="bg-neutral-50 text-neutral-600">
            <th className="w-10 border border-neutral-300 px-1 py-1 font-medium">월/일</th>
            <th className="border border-neutral-300 px-1.5 py-1 font-medium">품목</th>
            <th className="w-16 border border-neutral-300 px-1.5 py-1 font-medium">규격</th>
            <th className="w-12 border border-neutral-300 px-1.5 py-1 font-medium">수량</th>
            <th className="w-20 border border-neutral-300 px-1.5 py-1 font-medium">단가</th>
            <th className="w-24 border border-neutral-300 px-1.5 py-1 font-medium">공급가액</th>
            <th className="w-20 border border-neutral-300 px-1.5 py-1 font-medium">세액</th>
          </tr>
        </thead>
        <tbody>
          {doc.lines.map((l, i) => (
            <tr key={i}>
              <td className="border border-neutral-300 px-1 py-1 text-center">
                {date.getUTCMonth() + 1}/{date.getUTCDate()}
              </td>
              <td className="border border-neutral-300 px-1.5 py-1">{l.name}</td>
              <td className="border border-neutral-300 px-1.5 py-1">{l.spec}</td>
              <td className="num border border-neutral-300 px-1.5 py-1 text-right">{formatNumber(l.quantity)}</td>
              <td className="num border border-neutral-300 px-1.5 py-1 text-right">{formatNumber(l.unitPrice)}</td>
              <td className="num border border-neutral-300 px-1.5 py-1 text-right">{formatNumber(l.supplyAmount)}</td>
              <td className="num border border-neutral-300 px-1.5 py-1 text-right">{formatNumber(l.vatAmount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      <div className="flex items-center justify-between rounded border border-neutral-300 px-3 py-2 text-[12px]">
        <span>
          합계금액 <strong className="num ml-1 text-[14px]">₩{formatNumber(doc.totalAmount)}</strong>
        </span>
        <span className="font-semibold">이 금액을 {doc.receiptType ? "영수" : "청구"}함</span>
      </div>
      <p className="text-[10px] text-neutral-500">
        ※ 본 양식은 내부 관리용 사본입니다. 법적 효력이 있는 전자세금계산서는 국세청 홈택스 또는 ASP 를 통해 발행해야 합니다.
      </p>
    </div>
  );
}

export function DocumentPreview({ doc, className }: { doc: DocumentView; className?: string }) {
  const meta = DOCUMENT_TYPE_META[doc.type];
  const showVat = doc.vatMode !== "EXEMPT";
  return (
    <article
      className={cn(
        "print-area mx-auto w-full min-w-0 max-w-[820px] rounded-lg border border-neutral-200 bg-white p-6 text-neutral-900 shadow-sm sm:p-10",
        className,
      )}
      aria-label={`${meta.label} 미리보기`}
    >
      <header className="mb-6 flex flex-col items-center gap-1 border-b-2 border-neutral-900 pb-4">
        <h2 className="text-2xl font-bold tracking-[0.3em] text-neutral-900">{TITLE_SPACED[doc.type]}</h2>
        <p className="text-[11px] text-neutral-500">
          No. {doc.number} · {doc.type === "PURCHASE" ? "구매일" : "작성일"} {formatDate(doc.issueDate)}
          {doc.status === "DRAFT" ? " · 작성중" : doc.status === "CANCELED" ? " · 취소됨" : ""}
        </p>
        {doc.project ? (
          <p className="text-[11px] text-neutral-500" data-testid="preview-project">
            프로젝트 {doc.project.code ? <span className="font-medium text-neutral-700">{doc.project.code}</span> : null} {doc.project.name}
          </p>
        ) : null}
      </header>

      {doc.type === "TAX_INVOICE" ? (
        <TaxInvoiceBody doc={doc} />
      ) : (
        <>
          <div className="grid gap-5 md:grid-cols-2">
            {doc.type === "PURCHASE" ? (
              <div className="flex flex-col justify-between gap-4">
                <div>
                  <p className="text-[11px] font-semibold tracking-wide text-neutral-500">구매처</p>
                  <p className="mt-1 text-lg font-semibold">{doc.supplier.name}</p>
                </div>
                <div className="space-y-1 text-[12px]">
                  <p className="font-medium">건명: {doc.title}</p>
                  <p>공급받는자: {doc.client?.name ?? "-"}</p>
                  <p>매입 세금계산서: {doc.taxInvoiceReceived ? "받음 (매입세액 공제 대상)" : "받지 않음"}</p>
                  <p className="text-neutral-500">아래와 같이 구매하였습니다.</p>
                </div>
              </div>
            ) : (
            <div className="flex flex-col justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold tracking-wide text-neutral-500">수신</p>
                <p className="mt-1 text-lg font-semibold">
                  {doc.client?.name ?? "(거래처 미지정)"} <span className="text-sm font-normal">귀하</span>
                </p>
                {doc.client?.contactName ? (
                  <p className="text-xs text-neutral-500">담당: {doc.client.contactName}</p>
                ) : null}
              </div>
              <div className="space-y-1 text-[12px]">
                <p className="font-medium">건명: {doc.title}</p>
                {doc.type === "QUOTE" && doc.validUntil ? (
                  <p>유효기간: {formatDate(doc.validUntil)}까지</p>
                ) : null}
                {doc.type === "INVOICE" && doc.dueDate ? <p>결제기한: {formatDate(doc.dueDate)}</p> : null}
                {doc.type === "CONTRACT" && (doc.contractStart || doc.contractEnd) ? (
                  <p>
                    계약기간: {formatDate(doc.contractStart)} ~ {formatDate(doc.contractEnd)}
                  </p>
                ) : null}
                <p className="text-neutral-500">아래와 같이 {doc.type === "QUOTE" ? "견적" : doc.type === "INVOICE" ? "청구" : "계약"}합니다.</p>
              </div>
            </div>
            )}
            <PartyTable
              title={doc.type === "PURCHASE" ? "공급자 (구매처)" : "공급자"}
              party={doc.supplier}
              signature={doc.type === "CONTRACT" || doc.type === "PURCHASE" ? null : doc.supplierSignature}
            />
          </div>

          <div className="mt-5 flex flex-wrap items-baseline justify-between gap-2 rounded-md bg-neutral-100 px-4 py-3">
            <span className="text-[12px] text-neutral-600">
              합계금액 ({showVat ? VAT_MODE_LABEL.INCLUSIVE : VAT_MODE_LABEL.EXEMPT})
            </span>
            <span className="text-[15px] font-semibold">
              일금 {numberToKorean(doc.totalAmount)}원정{" "}
              <span className="num text-neutral-600">(₩{formatNumber(doc.totalAmount)})</span>
            </span>
          </div>

          <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[30rem] border-collapse text-[11.5px] sm:min-w-0">
            <thead>
              <tr className="border-y border-neutral-900 whitespace-nowrap text-neutral-600">
                <th className="w-8 py-1.5 font-medium">No</th>
                <th className="py-1.5 text-left font-medium">품목</th>
                <th className="hidden py-1.5 text-left font-medium sm:table-cell">규격</th>
                <th className="w-14 py-1.5 text-right font-medium">수량</th>
                <th className="w-24 py-1.5 text-right font-medium">단가</th>
                <th className="w-28 py-1.5 text-right font-medium">공급가액</th>
                {showVat ? <th className="w-24 py-1.5 text-right font-medium">세액</th> : null}
              </tr>
            </thead>
            <tbody>
              {doc.lines.map((l, i) => (
                <tr key={i} className="border-b border-neutral-200 align-top">
                  <td className="py-1.5 text-center text-neutral-500">{i + 1}</td>
                  <td className="py-1.5 break-keep">
                    {l.name}
                    {l.note ? <span className="block text-[10.5px] text-neutral-500">{l.note}</span> : null}
                  </td>
                  <td className="hidden py-1.5 text-neutral-600 sm:table-cell">{l.spec}</td>
                  <td className="num py-1.5 text-right">{formatNumber(l.quantity)}</td>
                  <td className="num py-1.5 text-right">{formatNumber(l.unitPrice)}</td>
                  <td className="num py-1.5 text-right">{formatNumber(l.supplyAmount)}</td>
                  {showVat ? <td className="num py-1.5 text-right">{formatNumber(l.vatAmount)}</td> : null}
                </tr>
              ))}
            </tbody>
          </table>
          </div>

          <dl className="ml-auto mt-3 w-full max-w-xs space-y-1 text-[12px]">
            <div className="flex justify-between">
              <dt className="text-neutral-600">공급가액</dt>
              <dd className="num">₩{formatNumber(doc.supplyAmount)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-neutral-600">부가세 ({VAT_MODE_LABEL[doc.vatMode]})</dt>
              <dd className="num">₩{formatNumber(doc.vatAmount)}</dd>
            </div>
            <div className="flex justify-between border-t border-neutral-900 pt-1 text-[13px] font-semibold">
              <dt>합계</dt>
              <dd className="num">₩{formatNumber(doc.totalAmount)}</dd>
            </div>
          </dl>

          {doc.type === "INVOICE" && (doc.bank.bankName || doc.bank.bankAccount) ? (
            <div className="mt-5 rounded-md border border-neutral-300 px-4 py-3 text-[12px]">
              <p className="mb-1 font-semibold">입금 안내</p>
              <p>
                {doc.bank.bankName} {doc.bank.bankAccount} (예금주 {doc.bank.bankHolder || doc.supplier.name})
              </p>
              {doc.dueDate ? <p className="text-neutral-600">{formatDate(doc.dueDate)}까지 입금 부탁드립니다.</p> : null}
            </div>
          ) : null}

          {doc.type === "CONTRACT" ? (
            <div className="mt-5 space-y-4">
              {doc.terms ? (
                <section>
                  <p className="mb-1 text-[12px] font-semibold">계약 조건</p>
                  <div className="whitespace-pre-wrap rounded-md border border-neutral-200 bg-neutral-50 px-4 py-3 text-[11.5px] leading-relaxed">
                    {doc.terms}
                  </div>
                </section>
              ) : null}
              <p className="text-center text-[12px]">
                위 계약을 증명하기 위하여 계약서를 작성하고 당사자가 서명합니다. {formatDate(doc.issueDate, "yyyy년 M월 d일")}
              </p>
              <div className="grid grid-cols-2 gap-4">
                {[
                  { role: "공급자", name: doc.supplier.name, who: doc.supplier.ceoName, sig: doc.supplierSignature, at: null },
                  {
                    role: "수급자",
                    name: doc.client?.name ?? "",
                    who: doc.clientSignerName || doc.client?.ceoName,
                    sig: doc.clientSignature,
                    at: doc.clientSignedAt,
                  },
                ].map((p) => (
                  <div key={p.role} className="rounded-md border border-neutral-300 p-3 text-[11.5px]">
                    <p className="font-semibold">{p.role}</p>
                    <p>{p.name}</p>
                    <p className="text-neutral-600">대표/서명인: {p.who || "-"}</p>
                    <div className="mt-2 flex h-16 items-center justify-center rounded border border-dashed border-neutral-300 bg-neutral-50">
                      {p.sig ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.sig} alt={`${p.role} 서명`} className="h-14 w-auto mix-blend-multiply" />
                      ) : (
                        <span className="text-[10.5px] text-neutral-400">서명 대기</span>
                      )}
                    </div>
                    {p.at ? <p className="mt-1 text-[10px] text-neutral-500">서명일시 {formatDate(p.at, "yyyy-MM-dd HH:mm")}</p> : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </>
      )}

      {doc.notes ? (
        <section className="mt-5 text-[11.5px]">
          <p className="mb-1 font-semibold">비고</p>
          <p className="whitespace-pre-wrap text-neutral-700">{doc.notes}</p>
        </section>
      ) : null}
    </article>
  );
}
