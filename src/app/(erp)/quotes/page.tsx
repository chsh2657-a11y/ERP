import type { Metadata } from "next";
import { DocumentListView } from "@/components/documents/document-list-view";

export const metadata: Metadata = { title: "견적서" };

export default function Page() {
  return <DocumentListView fixedType="QUOTE" />;
}
