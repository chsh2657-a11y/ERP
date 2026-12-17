import type { Metadata } from "next";
import { DocumentListView } from "@/components/documents/document-list-view";

export const metadata: Metadata = { title: "계약서" };

export default function Page() {
  return <DocumentListView fixedType="CONTRACT" />;
}
