"use client";

import { Suspense } from "react";
import { PopbillSettings } from "@/components/etax/popbill-settings";
import { CompanyForm } from "@/components/forms/company-form";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { SecuritySettings } from "@/components/vault/security-settings";
import { useDataset, useSession } from "@/data/session";

export default function SettingsView() {
  return (
    <>
      <PageHeader title="설정" description="사업자 정보, 입금 계좌, 기본 서명과 동기화·잠금·백업, 전자세금계산서(팝빌) 연동을 관리합니다." />
      <Suspense fallback={<Skeleton className="h-[40rem]" />}>
        <SettingsContent />
      </Suspense>
    </>
  );
}

function SettingsContent() {
  const db = useDataset();
  const company = db.company;
  const { phase } = useSession();
  return (
    <div className="max-w-3xl space-y-6">
      <CompanyForm
        defaultValues={{
          name: company.name,
          bizNo: company.bizNo,
          ceoName: company.ceoName,
          address: company.address,
          bizType: company.bizType,
          bizItem: company.bizItem,
          phone: company.phone,
          email: company.email,
          bankName: company.bankName,
          bankAccount: company.bankAccount,
          bankHolder: company.bankHolder,
          signature: company.signature,
        }}
      />
      {phase === "unlocked" ? <SecuritySettings /> : null}
      {phase === "unlocked" ? <PopbillSettings /> : null}
    </div>
  );
}
