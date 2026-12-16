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

export function NewDocumentMenu({ query = "" }: { query?: string }) {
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
            <Link href={`/documents/new?type=${DOCUMENT_TYPE_META[t].slug}${query}`} className="flex flex-col items-start gap-0.5">
              <span className="font-medium">{DOCUMENT_TYPE_META[t].label}</span>
              <span className="text-xs text-muted-foreground">{DOCUMENT_TYPE_META[t].description}</span>
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
