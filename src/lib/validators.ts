import { z } from "zod";

const optionalText = z
  .string()
  .trim()
  .max(500)
  .optional()
  .transform((v) => (v ? v : undefined));

const optionalId = z
  .string()
  .optional()
  .transform((v) => (v && v !== "__none__" ? v : undefined));

const optionalDate = z
  .string()
  .optional()
  .refine((v) => !v || !Number.isNaN(Date.parse(v)), "날짜 형식이 올바르지 않습니다.")
  .transform((v) => (v ? v : undefined));

const bizNo = z
  .string()
  .trim()
  .optional()
  .refine((v) => !v || v.replace(/\D/g, "").length === 10, "사업자등록번호는 숫자 10자리입니다.")
  .transform((v) => (v ? v.replace(/\D/g, "") : undefined));

const email = z
  .string()
  .trim()
  .optional()
  .refine((v) => !v || z.email().safeParse(v).success, "이메일 형식이 올바르지 않습니다.")
  .transform((v) => (v ? v : undefined));

export const companySchema = z.object({
  name: z.string().trim().min(1, "상호를 입력하세요.").max(100),
  bizNo,
  ceoName: optionalText,
  address: optionalText,
  bizType: optionalText,
  bizItem: optionalText,
  phone: optionalText,
  email,
  bankName: optionalText,
  bankAccount: optionalText,
  bankHolder: optionalText,
  signature: z.string().optional(),
});

export const clientSchema = z.object({
  name: z.string().trim().min(1, "거래처명을 입력하세요.").max(100),
  bizNo,
  ceoName: optionalText,
  contactName: optionalText,
  phone: optionalText,
  email,
  address: optionalText,
  bizType: optionalText,
  bizItem: optionalText,
  memo: z.string().trim().max(2000).optional(),
});

export const projectSchema = z.object({
  code: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || /^[A-Za-z0-9][A-Za-z0-9_-]{0,23}$/.test(v), "프로젝트 번호는 영문·숫자·-·_ 24자 이내입니다.")
    .transform((v) => (v ? v.toUpperCase() : undefined)),
  name: z.string().trim().min(1, "프로젝트명을 입력하세요.").max(100),
  clientId: optionalId,
  status: z.enum(["IN_PROGRESS", "COMPLETED", "ON_HOLD"]),
  startDate: optionalDate,
  endDate: optionalDate,
  budget: z.coerce.number().min(0).optional(),
  description: z.string().trim().max(2000).optional(),
});

export const itemSchema = z.object({
  name: z.string().trim().min(1, "품목명을 입력하세요.").max(100),
  spec: optionalText,
  unit: optionalText,
  unitPrice: z.coerce.number().min(0, "단가는 0 이상이어야 합니다."),
  memo: optionalText,
});

export const documentLineSchema = z.object({
  itemId: z.string().optional(),
  name: z.string().trim().min(1, "품목명을 입력하세요."),
  spec: z.string().trim().optional(),
  quantity: z.coerce.number().positive("수량은 0보다 커야 합니다."),
  unitPrice: z.coerce.number().min(0, "단가는 0 이상"),
  note: z.string().trim().optional(),
});

export const documentSchema = z.object({
  type: z.enum(["QUOTE", "INVOICE", "CONTRACT", "TAX_INVOICE", "PURCHASE"]),
  title: z.string().trim().min(1, "문서 제목을 입력하세요.").max(200),
  clientId: z.string().optional(),
  projectId: z.string().optional(),
  issueDate: z.string().min(1, "작성일을 입력하세요."),
  dueDate: z.string().optional(),
  validUntil: z.string().optional(),
  vatMode: z.enum(["EXCLUSIVE", "INCLUSIVE", "EXEMPT"]),
  notes: z.string().optional(),
  contractStart: z.string().optional(),
  contractEnd: z.string().optional(),
  terms: z.string().optional(),
  supplierSignature: z.string().optional(),
  clientSignature: z.string().optional(),
  clientSignerName: z.string().optional(),
  receiptType: z.boolean(),
  taxInvoiceReceived: z.boolean().optional(),
  lines: z.array(documentLineSchema).min(1, "품목을 1개 이상 입력하세요."),
});

export type DocumentFormInput = z.input<typeof documentSchema>;
export type DocumentFormValues = z.output<typeof documentSchema>;

export const paymentSchema = z.object({
  documentId: z.string().min(1),
  amount: z.coerce.number().positive("입금액은 0보다 커야 합니다."),
  paidAt: z.string().min(1, "입금일을 입력하세요."),
  method: z.enum(["TRANSFER", "CARD", "CASH", "OTHER"]),
  memo: optionalText,
});

export const expenseSchema = z.object({
  category: z.string().min(1, "분류를 선택하세요."),
  description: z.string().trim().min(1, "내용을 입력하세요.").max(200),
  spentAt: z.string().min(1, "지출일을 입력하세요."),
  totalAmount: z.coerce.number().positive("금액은 0보다 커야 합니다."),
  hasTaxInvoice: z.boolean(),
  projectId: optionalId,
  vendorId: optionalId,
  memo: optionalText,
});

export const signatureSchema = z.object({
  documentId: z.string().min(1),
  signerName: z.string().trim().min(1, "서명자 이름을 입력하세요.").max(50),
  signature: z.string().startsWith("data:image/png;base64,", "서명 이미지가 올바르지 않습니다."),
});
