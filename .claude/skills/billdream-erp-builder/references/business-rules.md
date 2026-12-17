# Business rules for a Korean SMB ERP

## Documents

| Type | Korean | Number prefix | Extra fields |
| --- | --- | --- | --- |
| QUOTE | 견적서 | `Q-2026-0001` | 유효기간 (validUntil) |
| INVOICE | 청구서 | `INV-2026-0001` | 결제기한 (dueDate), 입금 안내 (bank account in notes) |
| CONTRACT | 계약서 | `CT-2026-0001` | 계약기간, 계약 조건 (제1조 …), 공급자/수급자 서명 |
| TAX_INVOICE | 세금계산서 | `TAX-2026-0001` | 영수/청구 flag, 공급자/공급받는자 grid layout, e-tax state (Popbill) |
| PURCHASE | 구매내역서 (매입) | `PUR-2026-0001` | vendor = 공급자, own company = 공급받는자, 세금계산서 수취 flag; ISSUED is shown as "확정" |

- Project number: `P-YYYY-NNN`, unique, shown on every document, searchable everywhere.

- Status: DRAFT (작성중) → ISSUED (발행) → CANCELED (취소). Only drafts can be deleted, and only if no
  payments exist. Cancelling clears the share token.
- Numbering: per company, type and year, incremented inside a transaction (`DocumentSequence` upsert with
  `increment: 1`). Seeds must write the final counter values so the app continues the sequence.
- Snapshots: when a document is issued, store the supplier and client party info as JSON, so later edits to
  a client do not rewrite issued paperwork.
- Conversions: quote → contract / invoice / tax invoice; contract → invoice / tax invoice; invoice → tax
  invoice. Store `sourceId` and show the chain on the detail page. Duplicate = copy without `sourceId`.
- Amount in words: "일금 이백칠십오만원정 (₩2,750,000)".

## VAT (부가가치세, 10%)

Compute per line with one shared function used by both the live preview and the server save:

| Mode | Supply amount (공급가액) | VAT (세액) |
| --- | --- | --- |
| 별도 EXCLUSIVE | round(qty × unit price) | floor(supply × 0.1) |
| 포함 INCLUSIVE | round(gross ÷ 1.1), gross = qty × unit price | gross − supply |
| 면세·영세 EXEMPT | qty × unit price | 0 |

Document totals are sums of line results. The server recomputes everything and ignores totals sent by the
client.

Expenses: if a tax invoice was received (`hasTaxInvoice`), split the total into supply = round(total ÷ 1.1)
and VAT = total − supply; that VAT is deductible (매입세액). Otherwise VAT is 0.

## Revenue, collections, receivables

- Revenue = supply amount of ISSUED invoices and tax invoices, by issue date.
- A tax invoice converted from an ISSUED invoice is the tax evidence for the same sale: exclude it from
  revenue, receivables and VAT totals (Prisma: `NOT: { type: "TAX_INVOICE", source: { is: { type: "INVOICE", status: "ISSUED" } } }`),
  block payments on it and point the user to the invoice. If the invoice is cancelled, the tax invoice
  counts on its own.
- Payment state: PAID (paid ≥ total), OVERDUE (due date passed), PARTIAL, UNPAID; N/A for non-billable or
  non-issued documents. A payment can never exceed the remaining balance.
- Aging buckets for open balances: not yet due, 1–30 days overdue, 31–60, 61+.
- Collected = payments by paid date (cash view), shown next to revenue (accrual view).

## VAT filing periods (individual/general taxpayers)

| Period | Months |
| --- | --- |
| 1기 예정 | 1–3 |
| 1기 확정 | 4–6 |
| 2기 예정 | 7–9 |
| 2기 확정 | 10–12 |

Payable estimate = sales VAT − deductible purchase VAT; a negative value is a refund estimate.

## Legal notes to show in the app

- Tax invoices made here are internal copies. Legally valid e-tax invoices are issued through 국세청
  홈택스 or an ASP. Say this on the tax invoice preview and PDF.
- With the Popbill relay the app issues through the ASP: Popbill files it with 국세청 and e-mails the
  buyer. Per-issue fee, a registered 공동인증서 and Popbill keys are the user's; test in the Popbill test
  environment first. Once requested, the invoice is locked in the app; corrections are 수정세금계산서 in
  Popbill or 홈택스. Not supported yet: 면세 계산서, individuals/foreigners as buyers, 수정세금계산서.
- VAT reports are estimates from data entered in the app; recommend checking with 홈택스 data and a tax
  professional.
- Demo data must use fictional companies, business numbers (e.g. 000-00-00001), phones and `.example` email
  domains.

## Remote signature

- Share link = random token (`randomBytes(18).toString("base64url")`), revocable.
- Only an ISSUED contract without a client signature can be signed, once; accept PNG data URLs up to about
  400 KB and store signer name and time.
- The public page works without login, on a phone, and offers the PDF.
