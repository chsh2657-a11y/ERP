import type { Metadata } from "next";
import { DocumentListView } from "@/components/documents/document-list-view";

export const metadata: Metadata = { title: "청구서" };

export default function Page() {
  return <DocumentListView fixedType="INVOICE" />;
}
