import type { Metadata } from "next";
import { Suspense } from "react";
import View from "./content";

export const metadata: Metadata = { title: "지출" };

export default function Page() {
  return (
    <Suspense>
      <View />
    </Suspense>
  );
}
