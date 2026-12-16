"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { ConfirmAction } from "@/components/confirm-action";
import { Button } from "@/components/ui/button";
import { deleteClient, deleteExpense, deleteItem, deleteProject } from "@/server/actions/master";

const ACTIONS = {
  client: { fn: deleteClient, label: "거래처", note: "연결된 문서와 프로젝트의 거래처 정보는 비워집니다." },
  project: { fn: deleteProject, label: "프로젝트", note: "연결된 문서·지출의 프로젝트 정보는 비워집니다." },
  item: { fn: deleteItem, label: "품목", note: "이미 작성된 문서의 품목 행은 유지됩니다." },
  expense: { fn: deleteExpense, label: "지출", note: "삭제하면 되돌릴 수 없습니다." },
} as const;

export function DeleteButton({
  kind,
  id,
  redirectTo,
  iconOnly,
}: {
  kind: keyof typeof ACTIONS;
  id: string;
  redirectTo?: string;
  iconOnly?: boolean;
}) {
  const router = useRouter();
  const a = ACTIONS[kind];
  return (
    <ConfirmAction
      trigger={
        iconOnly ? (
          <Button variant="ghost" size="icon-sm" aria-label={`${a.label} 삭제`}>
            <Trash2 />
          </Button>
        ) : (
          <Button variant="ghost" size="sm" className="text-destructive">
            <Trash2 /> 삭제
          </Button>
        )
      }
      title={`${a.label}를 삭제할까요?`}
      description={a.note}
      confirmLabel="삭제"
      destructive
      action={() => a.fn(id)}
      successMessage={`${a.label}를 삭제했습니다.`}
      onDone={redirectTo ? () => router.push(redirectTo) : undefined}
    />
  );
}
