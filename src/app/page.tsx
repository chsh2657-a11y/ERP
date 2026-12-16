import {
  ArrowRight,
  ChartColumn,
  FileText,
  FolderKanban,
  HandCoins,
  Repeat2,
  ShieldCheck,
  Signature,
  Smartphone,
} from "lucide-react";
import Link from "next/link";
import { Brand } from "@/components/app-shell/brand";
import { Button } from "@/components/ui/button";

const FEATURES = [
  { icon: FileText, title: "4종 거래 문서", body: "견적서·청구서·계약서·세금계산서를 유형별 맞춤 필드와 실시간 미리보기로 작성하고 PDF로 내려받습니다." },
  { icon: Repeat2, title: "견적 → 청구 자동 전환", body: "승인된 견적서를 클릭 한 번으로 계약서·청구서·세금계산서로 전환하고, 문서 계보를 추적합니다." },
  { icon: Signature, title: "원격 전자 서명", body: "공유 링크를 보내면 거래처가 로그인 없이 휴대폰에서 계약서에 서명합니다." },
  { icon: HandCoins, title: "수금·미수금 관리", body: "부분 입금, 연체 일수, 채권 연령(aging)을 한눈에 보고 입금을 바로 등록합니다." },
  { icon: FolderKanban, title: "프로젝트 손익", body: "프로젝트별 매출·지출·이익과 예산 소진율을 자동 집계합니다." },
  { icon: ChartColumn, title: "부가세 리포트", body: "매출세액·매입세액을 1기/2기 예정·확정 신고 기간별로 집계해 납부 예상세액을 보여줍니다." },
];

const FLOW = ["견적서", "계약서", "청구서·세금계산서", "수금", "리포트"];

export default function LandingPage() {
  return (
    <div className="min-h-svh bg-background">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <Brand href="/" />
        <nav className="flex items-center gap-2">
          <Button asChild variant="ghost">
            <Link href="/sign-in">로그인</Link>
          </Button>
          <Button asChild>
            <Link href="/sign-up">무료로 시작</Link>
          </Button>
        </nav>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-4 pt-16 pb-20 text-center">
          <p className="mx-auto mb-4 inline-flex items-center gap-2 rounded-full border bg-muted/50 px-3 py-1 text-xs text-muted-foreground">
            <ShieldCheck className="size-3.5" /> Next.js 16 · Prisma 7 · Better Auth 기반 오픈소스 ERP
          </p>
          <h1 className="mx-auto max-w-3xl text-4xl font-bold tracking-tight text-balance sm:text-5xl">
            견적부터 세금계산서·수금·부가세까지
            <br className="hidden sm:block" /> <span className="text-primary">1인 사업자를 위한 웹 ERP</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base text-muted-foreground text-pretty sm:text-lg">
            엑셀로 매번 만들던 거래 문서를 한 곳에서. 프리랜서와 소상공인이 겪는 문서 작성, 미수금 추적, 매출 파악의 번거로움을
            자동화합니다.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg">
              <Link href="/sign-up">
                지금 시작하기 <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/sign-in">데모 계정으로 둘러보기</Link>
            </Button>
          </div>
          <ol className="mx-auto mt-12 flex max-w-3xl flex-wrap items-center justify-center gap-2 text-sm" aria-label="업무 흐름">
            {FLOW.map((step, i) => (
              <li key={step} className="flex items-center gap-2">
                <span className="rounded-md border bg-card px-3 py-1.5 font-medium shadow-xs">{step}</span>
                {i < FLOW.length - 1 ? <ArrowRight className="size-4 text-muted-foreground" aria-hidden /> : null}
              </li>
            ))}
          </ol>
        </section>

        <section className="border-t bg-muted/30">
          <div className="mx-auto grid max-w-6xl gap-4 px-4 py-16 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="rounded-xl border bg-card p-6">
                <f.icon className="size-5 text-primary" aria-hidden />
                <h2 className="mt-3 font-semibold">{f.title}</h2>
                <p className="mt-1.5 text-sm text-muted-foreground">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto flex max-w-6xl flex-col items-center gap-3 px-4 py-16 text-center">
          <Smartphone className="size-6 text-primary" aria-hidden />
          <h2 className="text-2xl font-semibold">PC·태블릿·모바일 어디서나</h2>
          <p className="max-w-xl text-sm text-muted-foreground">
            반응형 디자인과 PWA 지원으로 홈 화면에 설치해 앱처럼 사용할 수 있습니다. 다크 모드도 지원합니다.
          </p>
        </section>
      </main>

      <footer className="border-t py-8 text-center text-xs text-muted-foreground">
        빌드림(Bill-Dream) 오픈소스 프로젝트의 문서 관리 컨셉을 바탕으로 ERP 로 확장했습니다 · MIT License
      </footer>
    </div>
  );
}
