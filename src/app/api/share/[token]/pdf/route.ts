import { getSharedDocument } from "@/server/queries";
import { pdfResponse, renderDocumentPdf } from "@/pdf/document-pdf";

export async function GET(_request: Request, ctx: RouteContext<"/api/share/[token]/pdf">) {
  const { token } = await ctx.params;
  const view = await getSharedDocument(token);
  if (!view) return new Response("유효하지 않은 링크입니다.", { status: 404 });
  return pdfResponse(await renderDocumentPdf(view), view);
}
