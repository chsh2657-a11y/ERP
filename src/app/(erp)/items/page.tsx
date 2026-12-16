import type { Metadata } from "next";
import { Suspense } from "react";
import View from "./content";

export const metadata: Metadata = { title: "품목" };

export default function Page() {
  return (
    <Suspense>
      <View />
    </Suspense>
  );
}
