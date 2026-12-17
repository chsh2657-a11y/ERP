import { Document, Font, Image as PdfImage, Page, StyleSheet, Text, View, pdf } from "@react-pdf/renderer";
import { DOCUMENT_TYPE_META, VAT_MODE_LABEL } from "@/lib/constants";
import { formatBizNo, formatDate, formatNumber, numberToKorean } from "@/lib/format";
import type { DocumentView, PartyInfo } from "@/data/dto";

// 한글 PDF: 브라우저 안에서 만듭니다(서버 없음). 폰트는 public/fonts 의 Noto Sans KR 서브셋을
// 같은 사이트 주소에서 받아 옵니다. 이 파일은 PDF 버튼을 누를 때만 동적으로 불러옵니다.
const fontDir = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/fonts`;
let registered = false;
function ensureFonts() {
  if (registered) return;
  Font.register({
    family: "NotoSansKR",
    fonts: [
      { src: `${fontDir}/NotoSansKR-Regular.ttf`, fontWeight: 400 },
      { src: `${fontDir}/NotoSansKR-Bold.ttf`, fontWeight: 700 },
    ],
  });
  // 한글 단어가 하이픈으로 쪼개지지 않도록
  Font.registerHyphenationCallback((word) => [word]);
  registered = true;
}

const C = { ink: "#111827", sub: "#6b7280", line: "#d1d5db", soft: "#f3f4f6", rose: "#fff1f2", sky: "#f0f9ff" };

const s = StyleSheet.create({
  page: { fontFamily: "NotoSansKR", fontSize: 9, color: C.ink, padding: 36, lineHeight: 1.45 },
  header: { alignItems: "center", borderBottomWidth: 2, borderBottomColor: C.ink, paddingBottom: 10, marginBottom: 14 },
  // react-pdf 는 상속된 lineHeight 를 부모 글자 크기 기준으로 계산하므로, 큰 글자에는 lineHeight 를 직접 지정합니다.
  title: { fontSize: 20, fontWeight: 700, letterSpacing: 6, lineHeight: 1.3 },
  meta: { fontSize: 8, color: C.sub, marginTop: 3 },
  row: { flexDirection: "row" },
  col: { flex: 1 },
  label: { fontSize: 8, color: C.sub, fontWeight: 700, marginBottom: 3 },
  cellK: { width: 62, borderWidth: 0.5, borderColor: C.line, backgroundColor: C.soft, padding: 3, color: C.sub },
  cellV: { flex: 1, borderWidth: 0.5, borderColor: C.line, padding: 3 },
  amountBox: { marginTop: 12, backgroundColor: C.soft, padding: 8, flexDirection: "row", justifyContent: "space-between" },
  th: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.ink, paddingVertical: 4, color: C.sub, fontWeight: 700 },
  td: { borderBottomWidth: 0.5, borderColor: C.line, paddingVertical: 4 },
  right: { textAlign: "right" },
  center: { textAlign: "center" },
  totals: { marginTop: 8, marginLeft: "auto", width: 200 },
  totalRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 1.5 },
  box: { marginTop: 12, borderWidth: 0.5, borderColor: C.line, padding: 8 },
  small: { fontSize: 7.5, color: C.sub },
});

function Party({ title, party, signature }: { title: string; party: PartyInfo | null; signature?: string | null }) {
  const rows: [string, string][] = [
    ["등록번호", formatBizNo(party?.bizNo)],
    ["상호", party?.name ?? ""],
    ["대표자", party?.ceoName ?? ""],
    ["주소", party?.address ?? ""],
    ["업태 / 종목", [party?.bizType, party?.bizItem].filter(Boolean).join(" / ")],
    ["연락처", [party?.phone, party?.email].filter(Boolean).join(" · ")],
  ];
  return (
    <View style={s.col}>
      <Text style={s.label}>{title}</Text>
      {rows.map(([k, v]) =>
        k === "대표자" && signature ? (
          // 서명은 '대표자' 칸 안에 넣어 다른 칸을 가리지 않게 합니다.
          <View key={k} style={s.row}>
            <Text style={s.cellK}>{k}</Text>
            <View style={{ ...s.cellV, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 1 }}>
              <Text>{v || " "}</Text>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Text style={{ fontSize: 6.5, color: C.sub, marginRight: 2 }}>(서명)</Text>
                <PdfImage src={signature} style={{ height: 16, width: 48, objectFit: "contain" }} />
              </View>
            </View>
          </View>
        ) : (
          <View key={k} style={s.row}>
            <Text style={s.cellK}>{k}</Text>
            <Text style={s.cellV}>{v || " "}</Text>
          </View>
        ),
      )}
    </View>
  );
}

function TaxParty({ title, party, bg }: { title: string; party: PartyInfo | null; bg: string }) {
  const k = { ...s.cellK, backgroundColor: bg, width: 48 };
  return (
    <View style={s.col}>
      <Text style={{ ...s.label, color: C.ink }}>{title}</Text>
      <View style={s.row}>
        <Text style={k}>등록번호</Text>
        <Text style={{ ...s.cellV, fontWeight: 700 }}>{formatBizNo(party?.bizNo) || " "}</Text>
      </View>
      <View style={s.row}>
        <Text style={k}>상호</Text>
        <Text style={s.cellV}>{party?.name || " "}</Text>
        <Text style={{ ...k, width: 30 }}>성명</Text>
        <Text style={s.cellV}>{party?.ceoName || " "}</Text>
      </View>
      <View style={s.row}>
        <Text style={k}>사업장</Text>
        <Text style={s.cellV}>{party?.address || " "}</Text>
      </View>
      <View style={s.row}>
        <Text style={k}>업태</Text>
        <Text style={s.cellV}>{party?.bizType || " "}</Text>
        <Text style={{ ...k, width: 30 }}>종목</Text>
        <Text style={s.cellV}>{party?.bizItem || " "}</Text>
      </View>
    </View>
  );
}

function LinesTable({ doc, withDate }: { doc: DocumentView; withDate?: boolean }) {
  const showVat = doc.vatMode !== "EXEMPT";
  const d = new Date(doc.issueDate);
  return (
    <View style={{ marginTop: 12 }}>
      <View style={s.row} fixed>
        <Text style={{ ...s.th, width: withDate ? 34 : 22, ...s.center }}>{withDate ? "월/일" : "No"}</Text>
        <Text style={{ ...s.th, flex: 1 }}>품목</Text>
        <Text style={{ ...s.th, width: 60 }}>규격</Text>
        <Text style={{ ...s.th, width: 40, ...s.right }}>수량</Text>
        <Text style={{ ...s.th, width: 64, ...s.right }}>단가</Text>
        <Text style={{ ...s.th, width: 74, ...s.right }}>공급가액</Text>
        {showVat ? <Text style={{ ...s.th, width: 60, ...s.right }}>세액</Text> : null}
      </View>
      {doc.lines.map((l, i) => (
        <View key={i} style={s.row} wrap={false}>
          <Text style={{ ...s.td, width: withDate ? 34 : 22, ...s.center, color: C.sub }}>
            {withDate ? `${d.getUTCMonth() + 1}/${d.getUTCDate()}` : i + 1}
          </Text>
          <View style={{ ...s.td, flex: 1 }}>
            <Text>{l.name}</Text>
            {l.note ? <Text style={s.small}>{l.note}</Text> : null}
          </View>
          <Text style={{ ...s.td, width: 60, color: C.sub }}>{l.spec ?? ""}</Text>
          <Text style={{ ...s.td, width: 40, ...s.right }}>{formatNumber(l.quantity)}</Text>
          <Text style={{ ...s.td, width: 64, ...s.right }}>{formatNumber(l.unitPrice)}</Text>
          <Text style={{ ...s.td, width: 74, ...s.right }}>{formatNumber(l.supplyAmount)}</Text>
          {showVat ? <Text style={{ ...s.td, width: 60, ...s.right }}>{formatNumber(l.vatAmount)}</Text> : null}
        </View>
      ))}
    </View>
  );
}

function Totals({ doc }: { doc: DocumentView }) {
  return (
    <View style={s.totals}>
      <View style={s.totalRow}>
        <Text style={{ color: C.sub }}>공급가액</Text>
        <Text>₩{formatNumber(doc.supplyAmount)}</Text>
      </View>
      <View style={s.totalRow}>
        <Text style={{ color: C.sub }}>부가세 ({VAT_MODE_LABEL[doc.vatMode]})</Text>
        <Text>₩{formatNumber(doc.vatAmount)}</Text>
      </View>
      <View style={{ ...s.totalRow, borderTopWidth: 1, borderColor: C.ink, marginTop: 2, paddingTop: 3 }}>
        <Text style={{ fontWeight: 700 }}>합계</Text>
        <Text style={{ fontWeight: 700 }}>₩{formatNumber(doc.totalAmount)}</Text>
      </View>
    </View>
  );
}

const TITLE: Record<DocumentView["type"], string> = {
  QUOTE: "견 적 서",
  INVOICE: "청 구 서",
  CONTRACT: "계 약 서",
  TAX_INVOICE: "세 금 계 산 서",
  PURCHASE: "구 매 내 역 서",
};

export function DocumentPdf({ doc }: { doc: DocumentView }) {
  const verb = doc.type === "QUOTE" ? "견적" : doc.type === "INVOICE" ? "청구" : "계약";
  return (
    <Document title={`${DOCUMENT_TYPE_META[doc.type].label} ${doc.number}`} author={doc.supplier.name} creator="DreamERP" language="ko">
      <Page size="A4" style={s.page}>
        <View style={s.header}>
          <Text style={s.title}>{TITLE[doc.type]}</Text>
          <Text style={s.meta}>
            No. {doc.number} · {doc.type === "PURCHASE" ? "구매일" : "작성일"} {formatDate(doc.issueDate)}
            {doc.status === "DRAFT" ? " · 작성중(초안)" : doc.status === "CANCELED" ? " · 취소됨" : ""}
          </Text>
          {doc.project ? (
            <Text style={s.meta}>
              프로젝트 {doc.project.code ?? ""} {doc.project.name}
            </Text>
          ) : null}
        </View>

        {doc.type === "TAX_INVOICE" ? (
          <>
            <View style={{ ...s.row, gap: 8 }}>
              <TaxParty title="공급자" party={doc.supplier} bg={C.rose} />
              <TaxParty title="공급받는자" party={doc.client} bg={C.sky} />
            </View>
            <View style={{ ...s.row, marginTop: 10 }}>
              <Text style={{ ...s.cellK, width: 70 }}>작성일자</Text>
              <Text style={s.cellV}>{formatDate(doc.issueDate)}</Text>
              <Text style={{ ...s.cellK, width: 60 }}>공급가액</Text>
              <Text style={{ ...s.cellV, ...s.right }}>{formatNumber(doc.supplyAmount)}</Text>
              <Text style={{ ...s.cellK, width: 40 }}>세액</Text>
              <Text style={{ ...s.cellV, ...s.right }}>{formatNumber(doc.vatAmount)}</Text>
            </View>
            <LinesTable doc={doc} withDate />
            <View style={{ ...s.box, flexDirection: "row", justifyContent: "space-between" }}>
              <Text>
                합계금액 <Text style={{ fontWeight: 700, fontSize: 11 }}>₩{formatNumber(doc.totalAmount)}</Text>
              </Text>
              <Text style={{ fontWeight: 700 }}>이 금액을 {doc.receiptType ? "영수" : "청구"}함</Text>
            </View>
            <Text style={{ ...s.small, marginTop: 6 }}>
              ※ 본 양식은 내부 관리용 사본입니다. 법적 효력이 있는 전자세금계산서는 국세청 홈택스 또는 ASP 를 통해 발행해야 합니다.
            </Text>
          </>
        ) : (
          <>
            <View style={{ ...s.row, gap: 14 }}>
              {doc.type === "PURCHASE" ? (
                <View style={{ ...s.col, justifyContent: "space-between" }}>
                  <View>
                    <Text style={s.label}>구매처</Text>
                    <Text style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.35 }}>{doc.supplier.name}</Text>
                  </View>
                  <View>
                    <Text style={{ fontWeight: 700 }}>건명: {doc.title}</Text>
                    <Text>공급받는자: {doc.client?.name ?? "-"}</Text>
                    <Text>매입 세금계산서: {doc.taxInvoiceReceived ? "받음 (매입세액 공제 대상)" : "받지 않음"}</Text>
                    <Text style={{ color: C.sub }}>아래와 같이 구매하였습니다.</Text>
                  </View>
                </View>
              ) : (
              <View style={{ ...s.col, justifyContent: "space-between" }}>
                <View>
                  <Text style={s.label}>수신</Text>
                  <Text style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.35 }}>
                    {doc.client?.name ?? "(거래처 미지정)"} <Text style={{ fontSize: 9, fontWeight: 400 }}>귀하</Text>
                  </Text>
                  {doc.client?.contactName ? <Text style={s.small}>담당: {doc.client.contactName}</Text> : null}
                </View>
                <View>
                  <Text style={{ fontWeight: 700 }}>건명: {doc.title}</Text>
                  {doc.type === "QUOTE" && doc.validUntil ? <Text>유효기간: {formatDate(doc.validUntil)}까지</Text> : null}
                  {doc.type === "INVOICE" && doc.dueDate ? <Text>결제기한: {formatDate(doc.dueDate)}</Text> : null}
                  {doc.type === "CONTRACT" && (doc.contractStart || doc.contractEnd) ? (
                    <Text>
                      계약기간: {formatDate(doc.contractStart)} ~ {formatDate(doc.contractEnd)}
                    </Text>
                  ) : null}
                  <Text style={{ color: C.sub }}>아래와 같이 {verb}합니다.</Text>
                </View>
              </View>
              )}
              <Party
                title={doc.type === "PURCHASE" ? "공급자 (구매처)" : "공급자"}
                party={doc.supplier}
                signature={doc.type === "CONTRACT" || doc.type === "PURCHASE" ? null : doc.supplierSignature}
              />
            </View>

            <View style={s.amountBox}>
              <Text style={{ color: C.sub }}>합계금액 ({doc.vatMode === "EXEMPT" ? "면세·영세" : "부가세 포함"})</Text>
              <Text style={{ fontWeight: 700, fontSize: 11, lineHeight: 1.35 }}>
                일금 {numberToKorean(doc.totalAmount)}원정 (₩{formatNumber(doc.totalAmount)})
              </Text>
            </View>

            <LinesTable doc={doc} />
            <Totals doc={doc} />

            {doc.type === "INVOICE" && (doc.bank.bankName || doc.bank.bankAccount) ? (
              <View style={s.box}>
                <Text style={{ fontWeight: 700 }}>입금 안내</Text>
                <Text>
                  {doc.bank.bankName} {doc.bank.bankAccount} (예금주 {doc.bank.bankHolder || doc.supplier.name})
                </Text>
                {doc.dueDate ? <Text style={{ color: C.sub }}>{formatDate(doc.dueDate)}까지 입금 부탁드립니다.</Text> : null}
              </View>
            ) : null}

            {doc.type === "CONTRACT" ? (
              <View>
                {doc.terms ? (
                  <View style={{ ...s.box, backgroundColor: C.soft }}>
                    <Text style={{ fontWeight: 700, marginBottom: 3 }}>계약 조건</Text>
                    <Text>{doc.terms}</Text>
                  </View>
                ) : null}
                <Text style={{ ...s.center, marginTop: 10 }}>
                  위 계약을 증명하기 위하여 계약서를 작성하고 당사자가 서명합니다. {formatDate(doc.issueDate, "yyyy년 M월 d일")}
                </Text>
                <View style={{ ...s.row, gap: 10, marginTop: 8 }} wrap={false}>
                  {[
                    { role: "공급자", name: doc.supplier.name, who: doc.supplier.ceoName, sig: doc.supplierSignature, at: null },
                    { role: "수급자", name: doc.client?.name ?? "", who: doc.clientSignerName || doc.client?.ceoName, sig: doc.clientSignature, at: doc.clientSignedAt },
                  ].map((p) => (
                    <View key={p.role} style={{ ...s.col, borderWidth: 0.5, borderColor: C.line, padding: 8 }}>
                      <Text style={{ fontWeight: 700 }}>{p.role}</Text>
                      <Text>{p.name}</Text>
                      <Text style={{ color: C.sub }}>대표/서명인: {p.who || "-"}</Text>
                      <View style={{ height: 48, marginTop: 4, alignItems: "center", justifyContent: "center", backgroundColor: C.soft }}>
                        {p.sig ? <PdfImage src={p.sig} style={{ height: 44, width: 140, objectFit: "contain" }} /> : <Text style={s.small}>서명 대기</Text>}
                      </View>
                      {p.at ? <Text style={s.small}>서명일시 {formatDate(p.at, "yyyy-MM-dd HH:mm")}</Text> : null}
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
          </>
        )}

        {doc.notes ? (
          <View style={{ marginTop: 12 }}>
            <Text style={{ fontWeight: 700 }}>비고</Text>
            <Text style={{ color: "#374151" }}>{doc.notes}</Text>
          </View>
        ) : null}

        <Text
          style={{ position: "absolute", bottom: 18, left: 36, right: 36, ...s.small, textAlign: "center" }}
          render={({ pageNumber, totalPages }) => `${doc.supplier.name} · ${doc.number} · ${pageNumber} / ${totalPages}`}
          fixed
        />
      </Page>
    </Document>
  );
}

export function pdfFileName(doc: DocumentView) {
  return `${DOCUMENT_TYPE_META[doc.type].label}_${doc.number}.pdf`;
}

/** 문서 PDF 를 브라우저에서 만들어 Blob 으로 돌려줍니다. */
export async function renderDocumentPdf(doc: DocumentView): Promise<Blob> {
  ensureFonts();
  return pdf(<DocumentPdf doc={doc} />).toBlob();
}
