# DreamERP

프리랜서·소상공인을 위한 웹 ERP입니다. 견적서·청구서·계약서·세금계산서를 만들고, 거래처·프로젝트·수금·지출·부가세 리포트까지 한 곳에서 관리합니다.

[빌드림(Bill-Dream)](https://github.com/Bill-Dream)이 공개한 제품 소개(문서 4종, 부가세 자동 계산, 실시간 미리보기, PDF, 전자서명, 거래처·프로젝트, 대시보드, PWA)와 로드맵(수금 상태·미수금 알림, 문서 복제, 통계)을 바탕으로 ERP 기능을 더해 새로 구현했습니다. Bill-Dream의 본 저장소는 비공개라 코드는 가져오지 않았습니다.

![대시보드](docs/screenshots/dashboard.png)

| 문서 작성 + 실시간 미리보기 | 수금·미수금(채권 연령) |
| --- | --- |
| ![문서 편집기](docs/screenshots/editor.png) | ![미수금](docs/screenshots/receivables.png) |

## 주요 기능

| 영역 | 내용 |
| --- | --- |
| 문서 | 견적서·청구서·계약서·세금계산서. 부가세 별도/포함/면세 자동 계산, 입력 즉시 미리보기, 유형·연도별 자동 채번(`INV-2026-0007`), 임시 저장 → 발행 → 취소 |
| 문서 흐름 | 견적서 → 계약서·청구서·세금계산서 전환, 청구서 → 세금계산서 전환, 복제. 원본·파생 문서를 서로 연결해 보여 줍니다 |
| PDF·인쇄 | 한글 폰트를 넣은 서버 PDF(`@react-pdf/renderer`), 브라우저 인쇄용 스타일 |
| 전자서명 | 공급자 기본 서명/직인, 공유 링크로 거래처가 **로그인 없이 휴대폰에서 계약서에 서명** |
| 공유 | 문서별 공유 링크 발급·비활성화, 열람자 PDF 다운로드, 메일 앱으로 보내기 |
| 수금 | 문서별 입금 등록(부분 입금), 진행률, 연체 표시, 채권 연령 분석(기한 내 · 1–30일 · 31–60일 · 61일 이상 연체) |
| 지출 | 카테고리·거래처·프로젝트별 지출, 세금계산서 수취분은 매입세액 자동 분리 |
| 리포트 | 월별 손익, 부가세 신고 기간(1기 예정·확정, 2기 예정·확정)별 납부 예상액, CSV(엑셀) 내보내기 |
| 대시보드 | 이번 달 매출·수금·미수금·영업이익, 12개월 추이 차트(표 보기 전환), 미결제 알림, 거래처 Top 5, 견적 전환율 |
| 기준 정보 | 거래처, 프로젝트(예산 대비 진행), 품목(단가 마스터) |
| 기타 | 이메일·비밀번호 로그인, 라이트/다크 모드, 모바일 레이아웃, PWA 설치(바로가기 포함) |

## 기술 스택 (2026년 12월에 npm 레지스트리에서 버전 확인)

| 분류 | 사용 기술 | 참고 |
| --- | --- | --- |
| 프레임워크 | **Next.js 16.5.2** (App Router, Turbopack) · **React 19.3** | `cacheComponents`, `partialPrefetching`, React Compiler 사용. 미들웨어 대신 `src/proxy.ts` |
| 언어 | TypeScript 5.9 | 최신 7.0은 아직 `create-next-app` 기본값이 아니라 5.x를 씁니다 |
| UI | Tailwind CSS 4.3.5 · shadcn/ui(new-york v4, `radix-ui` 통합 패키지) · lucide-react 1.x · sonner · next-themes | |
| 차트 | Recharts 3 | |
| 폼·검증 | React Hook Form 7 · Zod 4 · @hookform/resolvers 7 | |
| DB | PostgreSQL · **Prisma 7.10** (`prisma-client` 생성기, `@prisma/adapter-pg` 드라이버 어댑터, `prisma7.config.ts`) | npm `latest` 태그는 8.0 RC를 가리키지만, Better Auth 어댑터가 아직 Prisma 8을 지원하지 않아 7.10.1로 고정했습니다 |
| 인증 | **Better Auth 1.7** | Auth.js(NextAuth) 팀이 2025년 9월 Better Auth에 합류해, 새 프로젝트에는 Better Auth를 권장합니다 |
| PDF·서명 | @react-pdf/renderer 4 · signature_pad 5 | 폰트: `assets/fonts` 의 Noto Sans KR(SIL OFL) 부분 집합 |

> `package.json` 의 `overrides` 는 Prisma CLI 내부 의존성 `effect` 를 3.20.0 → 3.22.6 으로 올립니다(ReDoS 경고 [GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw)). `npm audit` 이 제안하는 Prisma 6.12 다운그레이드 대신 쓴 방법이며, Prisma 가 고친 버전을 내면 지워도 됩니다.

> 이 저장소의 `AGENTS.md`는 Next.js가 만든 파일입니다. 코딩 에이전트가 `node_modules/next/dist/docs/` 에 들어 있는 해당 버전 문서를 읽도록 안내합니다.

## 빠르게 시작하기

필요한 것: Node.js 20.19+ / 22.12+ / 24+, PostgreSQL 14 이상

```bash
npm install
```

```bash
cp .env.example .env
```

`.env` 를 채웁니다.

```dotenv
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/dream_erp?schema=public"
BETTER_AUTH_SECRET="(openssl rand -base64 32 로 만든 값)"
BETTER_AUTH_URL="http://localhost:3000"   # 브라우저로 여는 주소와 정확히 같아야 합니다
```

DB 테이블을 만들고 데모 데이터를 넣습니다.

```bash
npm run db:migrate
```

```bash
npm run db:seed
```

```bash
npm run dev
```

<http://localhost:3000> 에서 **demo@dreamerp.kr / demo1234!** 로 로그인합니다. 시드는 오늘 날짜를 기준으로 최근 12개월의 거래(문서 약 100건, 수금, 지출 70건)를 만듭니다. 데모의 상호·사업자번호·연락처는 모두 가상의 값입니다.

> `BETTER_AUTH_URL` 이 실제 접속 주소(포트 포함)와 다르면 로그인할 때 `Invalid origin` 오류가 납니다.

### 스크립트

| 명령 | 설명 |
| --- | --- |
| `npm run dev` / `build` / `start` | 개발 서버 / 프로덕션 빌드 / 프로덕션 실행 |
| `npm run typecheck` | 라우트 타입 생성(`next typegen`) 후 `tsc --noEmit` |
| `npm run lint` | ESLint 10 (eslint-config-next) |
| `npm run db:migrate` | 개발용 마이그레이션 (`prisma migrate dev`) |
| `npm run db:deploy` | 운영 DB에 마이그레이션 적용 (`prisma migrate deploy`) |
| `npm run db:seed` | 데모 계정과 데이터를 다시 만듭니다(다른 계정은 그대로) |
| `npm run db:reset` | DB 초기화 후 마이그레이션과 시드를 다시 실행 |
| `npm run studio` | Prisma Studio |

`npm install` 때 `postinstall` 에서 `prisma generate` 가 실행됩니다(Prisma 7부터 `migrate dev` 가 클라이언트를 자동 생성하지 않습니다).

## 프로젝트 구조

```text
prisma/
  schema.prisma          # Better Auth 모델 + ERP 모델(Company, Client, Project, Item, Document, Payment, Expense …)
  migrations/            # SQL 마이그레이션
  seed.ts                # 데모 데이터
prisma7.config.ts        # Prisma 7.10 설정(스키마·마이그레이션·시드·DB URL)
src/
  proxy.ts               # 로그인하지 않은 사용자를 /sign-in 으로 보냄 (Next 16: middleware → proxy)
  app/
    (auth)/              # 로그인·회원가입
    (erp)/               # dashboard, documents, clients, projects, items, receivables, expenses, reports, settings
    s/[token]/           # 공유 문서 열람·원격 서명(로그인 불필요)
    api/                 # Better Auth, PDF, CSV
    manifest.ts          # PWA
  components/            # 화면 컴포넌트 (ui/ 는 shadcn)
  lib/                   # 부가세 계산, 검증 스키마, 포맷, 상수 (서버·클라이언트 공용)
  server/                # 서버 전용: 조회 쿼리, Server Actions, 채번, DTO
  pdf/                   # PDF 템플릿
assets/fonts/            # PDF용 한글 폰트
vercel.json              # Vercel 빌드 명령(마이그레이션 → 빌드)·서울 리전
Dockerfile               # 자체 호스팅 이미지 (Node.js 26 LTS)
docker-compose.yml       # 앱 + PostgreSQL 19, 기본으로 이 PC에서만 접속
```

## 업무 규칙

- **부가세 계산** (`src/lib/calc.ts`, 화면 미리보기와 서버 저장이 같은 함수를 씁니다)
  - 별도: 공급가액 = 수량 × 단가(원 미만 반올림), 세액 = 공급가액 × 10%(원 미만 절사)
  - 포함: 합계 = 수량 × 단가, 공급가액 = 합계 ÷ 1.1(반올림), 세액 = 합계 − 공급가액
  - 면세·영세: 세액 0
  - 지출: 세금계산서를 받은 지출만 합계의 10/110 을 매입세액으로 분리합니다.
- **금액은 서버에서 다시 계산합니다.** 클라이언트가 보낸 합계는 쓰지 않습니다.
- **매출 인식**: 발행된 청구서·세금계산서의 공급가액. 청구서에서 전환해 발행한 세금계산서는 같은 거래의 증빙이므로 매출·미수금에서 한 번만 집계하고, 수금은 원 청구서에서 등록합니다(원 청구서를 취소하면 세금계산서가 단독으로 집계됩니다).
- **발행 시 스냅샷**: 발행하는 순간의 공급자·거래처 정보를 문서에 저장합니다. 나중에 거래처 정보를 고쳐도 발행된 문서는 바뀌지 않습니다.
- **채번**: 사업장·문서 유형·연도별 일련번호를 DB 트랜잭션으로 올립니다.
- **공유 링크**: 추측하기 어려운 무작위 토큰을 씁니다. 문서를 취소하거나 링크를 비활성화하면 바로 막힙니다. 원격 서명은 발행된 계약서에 한 번만 할 수 있습니다.
- **권한**: 모든 조회와 Server Action은 로그인한 사용자의 사업장(Company) 범위로만 동작합니다.

## 비공개(개인용) 모드

기본값은 혼자 쓰는 비공개 모드입니다.

- **처음 가입한 계정 하나만** 쓸 수 있습니다. 그 뒤의 회원가입은 서버에서 거절합니다(`403`). 여러 사람이 각자 가입해 쓰게 하려면 `ALLOW_PUBLIC_SIGNUP=true` 를 넣습니다.
- 첫 화면(`/`)은 소개 페이지 없이 바로 대시보드(로그인 화면)로 갑니다.
- 검색엔진 수집을 막습니다(`robots.txt` 전체 차단 + `noindex`).
- 로그인 화면의 데모 계정 안내는 개발 모드에서만 보입니다.
- 데모 시드는 운영 환경(Vercel 포함)이나 실제 사용자가 있는 DB에서는 실행되지 않습니다. 꼭 필요하면 `ALLOW_DEMO_SEED=true` 를 붙입니다.
- 계약서 서명 링크(`/s/…`)만 로그인 없이 열립니다. 추측할 수 없는 긴 토큰을 써서, 링크를 받은 거래처만 열 수 있습니다.

> 개발 DB에 데모 시드를 넣었다면 데모 계정이 이미 "소유자"라서 새 가입이 막힙니다. 데모 계정으로 로그인하거나 `npm run db:reset` 후 가입하세요.

## 배포

두 가지 방법이 있습니다. 어디서나 휴대폰으로 쓰고 거래처에게 서명 링크를 보내려면 **A(Vercel + Neon)**, 데이터를 내 PC·NAS 밖으로 내보내지 않으려면 **B(Docker)** 를 고르세요.

### A. Vercel + Neon (인터넷 주소로 쓰기)

토큰을 누구에게 건넬 필요 없이 브라우저에서 클릭으로 끝납니다. `vercel.json` 에 빌드 명령(`prisma migrate deploy` → `next build`)과 서울 리전(`icn1`)이 들어 있어서 따로 설정할 것은 비밀키 하나뿐입니다.

1. <https://vercel.com/new> 에 GitHub 계정으로 로그인하고 이 저장소(`chsh2657-a11y/erp`)를 **Import** 합니다. 저장소의 기본 브랜치(`chhc`)가 프로덕션 브랜치가 됩니다.
2. **Environment Variables** 에 `BETTER_AUTH_SECRET` 을 넣습니다. 값은 터미널에서 `openssl rand -base64 32` 로 만들거나, 32자 이상의 무작위 문자열을 씁니다. 그다음 **Deploy** 를 누릅니다. 아직 DB가 없어서 이 첫 빌드는 실패해도 정상입니다.
3. 프로젝트의 **Storage** 탭(또는 [Vercel Marketplace의 Neon](https://vercel.com/marketplace/neon))에서 Neon Postgres를 만듭니다.
   - 지역은 한국과 가까운 아시아 지역을 고릅니다.
   - **Auth** 옵션은 끕니다. 이 앱은 자체 로그인(Better Auth)을 씁니다.
   - **Connect a Project** 에서 이 프로젝트를 고릅니다. `DATABASE_URL`(풀링)과 `DATABASE_URL_UNPOOLED`(직접 연결)가 자동으로 들어가고, 마이그레이션은 직접 연결을 씁니다(`prisma7.config.ts`).
4. **Deployments** 에서 마지막 배포를 **Redeploy** 합니다. 빌드할 때 테이블이 만들어집니다.
5. `https://<프로젝트>.vercel.app` 에 접속해 **바로 회원가입**합니다. 이 계정이 소유자가 되고, 이후 가입은 막힙니다.

알아 둘 점

- `BETTER_AUTH_URL` 은 넣지 않아도 Vercel의 프로덕션 주소(`VERCEL_PROJECT_PRODUCTION_URL`)를 씁니다. 개인 도메인을 연결했다면 그 주소를 `BETTER_AUTH_URL` 로 넣고 다시 배포하세요. 로그인은 프로덕션 주소로 하세요. 배포마다 생기는 미리보기 주소에서는 `Invalid origin` 이 날 수 있습니다.
- 미리보기 배포도 같은 DB를 쓰게 되므로, 브랜치를 따로 쓸 일이 있으면 Neon 연결 설정에서 **Preview 브랜칭**을 켜세요.
- Vercel 무료(Hobby) 요금제로 사업용 데이터를 다뤄도 되는지(상업적 이용 범위)는 Vercel 요금제 안내에서 확인하세요. 걱정된다면 B(Docker)가 비용도 약관 걱정도 없습니다.

### B. Docker Compose (내 PC·NAS에서 완전 비공개)

앱과 PostgreSQL 19를 한 번에 띄웁니다. 기본으로 **이 PC에서만** 열립니다.

```bash
git clone https://github.com/chsh2657-a11y/erp.git dream-erp
```

```bash
cd dream-erp && cp .env.docker.example .env.docker
```

`.env.docker` 에 `POSTGRES_PASSWORD`(`openssl rand -hex 16`)와 `BETTER_AUTH_SECRET`(`openssl rand -base64 32`)를 채웁니다.

```bash
docker compose --env-file .env.docker up -d --build
```

<http://localhost:3000> 에서 회원가입하면 그 계정이 소유자가 됩니다. 컨테이너가 시작될 때마다 마이그레이션을 먼저 적용합니다.

- 같은 와이파이의 휴대폰에서 쓰려면 `APP_BIND=0.0.0.0`, `BETTER_AUTH_URL=http://<PC의 내부 IP>:3000` 으로 바꾸고 다시 `up -d` 합니다.
- 밖에서 접속하거나 거래처에게 서명 링크를 보내려면 HTTPS 주소가 필요합니다. 포트를 직접 열기보다 Tailscale·Cloudflare Tunnel 같은 터널을 쓰고, 그 주소를 `BETTER_AUTH_URL` 로 넣으세요.

백업과 업데이트

```bash
docker compose --env-file .env.docker exec db pg_dump -U erp dream_erp > dream-erp-backup.sql
```

```bash
git pull && docker compose --env-file .env.docker up -d --build
```

PDF용 한글 폰트는 `next.config.ts` 의 `outputFileTracingIncludes` 로 PDF 라우트에 함께 묶이므로, 두 방법 모두 따로 할 일은 없습니다.

## 검증한 내용

- `npm run lint`, `npm run typecheck`, `next build` 통과 (25개 라우트, 대부분 Partial Prerender)
- Docker 이미지 빌드 → 빈 DB에서 마이그레이션 자동 적용 → 첫 가입 성공, 두 번째 가입 403 → 같은 22개 시나리오 통과 (컨테이너 안에서 실행한 앱 기준)
- Playwright로 실제 서버를 띄워 22개 시나리오 통과: 로그인 → 메뉴 8개 → 견적서 작성(미리보기 금액 확인)·발행 → PDF 다운로드 → 청구서 전환·발행 → 부분 입금 → 세금계산서 전환(이중 집계 방지 확인) → 계약서 서명 링크 → 휴대폰 화면에서 로그인 없이 서명 → 서명된 계약서 PDF → CSV 내보내기 → 로그인 없는 PDF 요청 차단 → 모바일 10개 화면 가로 넘침 없음 → 브라우저 콘솔 오류 없음

## 알아 둘 점

- 여기서 만드는 세금계산서는 **내부 관리용 사본**입니다. 법적 효력이 있는 전자세금계산서는 국세청 홈택스나 전자세금계산서 발행 대행 서비스(ASP)로 발행해야 합니다.
- 부가세 리포트는 앱에 입력한 자료만으로 낸 추정치입니다. 실제 신고 전에 홈택스 자료와 세무 전문가의 확인을 거치세요.
- 이메일 발송은 메일 앱을 여는 방식(mailto)입니다. 직접 발송하려면 메일 발송 서비스(Resend, SES 등)를 연결해야 합니다.

## 다음 단계 아이디어 (Bill-Dream 로드맵 기준)

- 메일 직접 발송과 열람 추적, 결제기한 전 자동 리마인드
- 국세청(홈택스) 전자세금계산서 발행 대행 API 연동
- 회계 프로그램 연동용 분개 내보내기
- 매출·현금흐름 예측
- 팀원 초대와 권한(사장/직원/세무사)

## 크레딧

- 제품 구성 참고: [Bill-Dream](https://github.com/Bill-Dream) (조직 소개 README 기준, MIT 라이선스로 표기)
- 폰트: Noto Sans KR — SIL Open Font License 1.1 (`assets/fonts/README.md`)
