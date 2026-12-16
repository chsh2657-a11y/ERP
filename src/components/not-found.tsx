import Link from "next/link";
import { EmptyState } from "@/components/empty-state";

export function NotFound({ message = "찾는 항목이 없습니다. 삭제됐거나 다른 기기에서 아직 동기화되지 않았을 수 있습니다." }: { message?: string }) {
  return (
    <div className="space-y-4">
      <EmptyState title="항목을 찾을 수 없습니다" description={message} />
      <p className="text-center">
        <Link href="/dashboard" className="text-sm text-primary underline-offset-4 hover:underline">
          대시보드로 돌아가기
        </Link>
      </p>
    </div>
  );
}
