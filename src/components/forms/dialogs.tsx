"use client";

// 서버 컴포넌트 페이지에서 바로 쓸 수 있는 등록/수정 버튼 (함수 props 없이 직렬화 가능한 값만 받음)
import { Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ClientForm } from "./client-form";
import { EntityDialog } from "./entity-dialog";
import { ExpenseForm } from "./expense-form";
import { ItemForm } from "./item-form";
import { ProjectForm } from "./project-form";

// DialogTrigger(asChild)가 넘겨주는 onClick·aria-* 속성을 실제 버튼까지 전달해야 대화상자가 열립니다.
function TriggerButton({ edit, label, ...props }: { edit?: boolean; label: string } & React.ComponentProps<typeof Button>) {
  return edit ? (
    <Button variant="ghost" size="sm" aria-label={label} {...props}>
      <Pencil /> 수정
    </Button>
  ) : (
    <Button {...props}>
      <Plus /> {label}
    </Button>
  );
}

export function ClientDialogButton({
  client,
}: {
  client?: { id: string } & Record<string, string | number | null | undefined>;
}) {
  const { id, ...rest } = client ?? { id: undefined };
  const defaults = Object.fromEntries(
    ["name", "bizNo", "ceoName", "contactName", "phone", "email", "address", "bizType", "bizItem", "memo"].map((k) => [
      k,
      (rest as Record<string, unknown>)[k] == null ? "" : String((rest as Record<string, unknown>)[k]),
    ]),
  );
  return (
    <EntityDialog
      wide
      title={id ? "거래처 수정" : "거래처 등록"}
      description="문서 작성 시 거래처 정보가 자동으로 채워집니다."
      trigger={<TriggerButton edit={Boolean(id)} label="거래처 등록" />}
    >
      {(close) => <ClientForm id={id} defaultValues={client ? defaults : undefined} onDone={close} />}
    </EntityDialog>
  );
}

export function ItemDialogButton({
  item,
}: {
  item?: { id: string; name: string; spec: string | null; unit: string | null; unitPrice: number; memo: string | null };
}) {
  return (
    <EntityDialog
      title={item ? "품목 수정" : "품목 등록"}
      description="자주 쓰는 상품·서비스를 등록하면 문서 작성 시 불러올 수 있습니다."
      trigger={<TriggerButton edit={Boolean(item)} label="품목 등록" />}
    >
      {(close) => <ItemForm id={item?.id} defaultValues={item} onDone={close} />}
    </EntityDialog>
  );
}

export function ProjectDialogButton({
  project,
  clients,
}: {
  project?: {
    id: string;
    name: string;
    clientId: string | null;
    status: "IN_PROGRESS" | "COMPLETED" | "ON_HOLD";
    startDate: string | null;
    endDate: string | null;
    budget: number | null;
    description: string | null;
  };
  clients: { id: string; name: string }[];
}) {
  return (
    <EntityDialog
      wide
      title={project ? "프로젝트 수정" : "프로젝트 등록"}
      trigger={<TriggerButton edit={Boolean(project)} label="프로젝트 등록" />}
    >
      {(close) => <ProjectForm id={project?.id} clients={clients} defaultValues={project} onDone={close} />}
    </EntityDialog>
  );
}

export function ExpenseDialogButton({
  projects,
  vendors,
}: {
  projects: { id: string; name: string }[];
  vendors: { id: string; name: string }[];
}) {
  return (
    <EntityDialog
      wide
      title="지출 등록"
      description="합계 금액을 입력하면 공급가액·세액이 자동으로 나뉩니다."
      trigger={<TriggerButton label="지출 등록" />}
    >
      {(close) => <ExpenseForm projects={projects} vendors={vendors} onDone={close} />}
    </EntityDialog>
  );
}
