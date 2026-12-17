"use client";

import { ChevronDown, Plus } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DOCUMENT_TYPE_META, DOCUMENT_TYPES } from "@/lib/constants";

/** query 는 모든 유형에 붙는 추가 파라미터. 구매내역서는 거래처가 '구매처'라서 purchaseQuery 로 따로 줄 수 있습니다. */
export function NewDocumentMenu({ query = "", purchaseQuery }: { query?: string; purchaseQuery?: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button>
          <Plus /> 새 문서 <ChevronDown className="opacity-70" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {DOCUMENT_TYPES.map((t) => (
          <DropdownMenuItem key={t} asChild>
            <Link
              href={`/documents/new?type=${DOCUMENT_TYPE_META[t].slug}${t === "PURCHASE" ? (purchaseQuery ?? query) : query}`} className="flex flex-col items-start gap-0.5">
              <span className="font-medium">{DOCUMENT_TYPE_META[t].label}</span>
              <span className="text-xs text-muted-foreground">{DOCUMENT_TYPE_META[t].description}</span>
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
