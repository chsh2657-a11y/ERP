"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Input } from "@/components/ui/input";

/** URL 의 ?q= 값을 바꾸는 검색창. 다른 쿼리 파라미터는 params 로 전달받아 유지합니다. */
export function SearchBox({
  defaultValue = "",
  placeholder = "검색",
  params = {},
}: {
  defaultValue?: string;
  placeholder?: string;
  params?: Record<string, string | undefined>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [value, setValue] = useState(defaultValue);
  const [pending, startTransition] = useTransition();
  return (
    <form
      role="search"
      className="relative w-full sm:w-64"
      onSubmit={(e) => {
        e.preventDefault();
        const sp = new URLSearchParams();
        for (const [k, v] of Object.entries(params)) if (v) sp.set(k, v);
        if (value.trim()) sp.set("q", value.trim());
        startTransition(() => router.push(`${pathname}${sp.size ? `?${sp}` : ""}`));
      }}
    >
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        className="pl-8"
        aria-busy={pending}
      />
    </form>
  );
}
