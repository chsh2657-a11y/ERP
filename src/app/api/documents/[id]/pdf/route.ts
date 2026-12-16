import { getSession } from "@/server/context";
import { prisma } from "@/lib/prisma";
import { toDocumentView } from "@/server/dto";
import { pdfResponse, renderDocumentPdf } from "@/pdf/document-pdf";

export async function GET(_request: Request, ctx: RouteContext<"/api/documents/[id]/pdf">) {
  const session = await getSession();
  if (!session) return new Response("로그인이 필요합니다.", { status: 401 });
  const { id } = await ctx.params;
  const doc = await prisma.document.findFirst({
    where: { id, company: { ownerId: session.user.id } },
    include: { lines: true, client: true, company: true },
  });
  if (!doc) return new Response("문서를 찾을 수 없습니다.", { status: 404 });
  const view = toDocumentView(doc);
  return pdfResponse(await renderDocumentPdf(view), view);
}
