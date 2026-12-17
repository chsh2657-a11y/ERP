import type { Metadata } from "next";
import { DocumentListView } from "@/components/documents/document-list-view";

export const metadata: Metadata = { title: "세금계산서" };

export default function Page() {
  return <DocumentListView fixedType="TAX_INVOICE" />;
}
