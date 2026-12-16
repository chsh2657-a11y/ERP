import type { Metadata } from "next";
import { Suspense } from "react";
import { CompanyForm } from "@/components/forms/company-form";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { requireCompany } from "@/server/context";

export const metadata: Metadata = { title: "설정" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="설정" description="사업자 정보, 입금 계좌, 기본 서명을 관리합니다." />
      <Suspense fallback={<Skeleton className="h-[40rem]" />}>
        <SettingsContent />
      </Suspense>
    </>
  );
}

async function SettingsContent() {
  const { company, user } = await requireCompany();
  return (
    <div className="max-w-3xl space-y-6">
      <p className="text-sm text-muted-foreground">
        로그인 계정: <span className="font-medium text-foreground">{user.email}</span>
      </p>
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
    </div>
  );
}
