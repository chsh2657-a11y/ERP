# DreamERP — 나만 쓰는 장부

프리랜서·소상공인을 위한 웹 ERP입니다. 견적서·청구서·계약서·세금계산서를 만들고, 거래처·프로젝트·수금·지출·부가세 리포트까지 한 곳에서 관리합니다.

이 판은 **GitHub Pages(무료 정적 호스팅)** 에서 돌아가는 **개인용** 판입니다. 서버도 DB도 없습니다. 장부는 내 브라우저 안에서 **암호로 잠근 뒤에만** 저장되고, 원하면 **내 비공개 GitHub 저장소**에 암호화된 채로 동기화해 휴대폰·PC에서 같은 장부를 씁니다. 사이트 주소가 알려져도 화면 파일만 보일 뿐, 장부 내용은 암호를 아는 나만 열 수 있습니다.

[빌드림(Bill-Dream)](https://github.com/Bill-Dream)이 공개한 제품 소개(문서 4종, 부가세 자동 계산, 실시간 미리보기, PDF, 전자서명, 거래처·프로젝트, 대시보드, PWA)와 로드맵(수금 상태·미수금 알림, 문서 복제, 통계)을 바탕으로 ERP 기능을 더해 새로 구현했습니다. Bill-Dream의 본 저장소는 비공개라 코드는 가져오지 않았습니다.

![대시보드(데모 데이터)](docs/screenshots/dashboard.png)

| 첫 화면: 암호로 잠그는 개인 장부 | 문서 작성 + 실시간 미리보기 |
| --- | --- |
| ![첫 화면](docs/screenshots/welcome.png) | ![문서 편집기](docs/screenshots/editor.png) |

## 주요 기능

| 영역 | 내용 |
| --- | --- |
| 문서 | 견적서·청구서·계약서·세금계산서. 부가세 별도/포함/면세 자동 계산, 입력 즉시 미리보기, 유형·연도별 자동 채번(`INV-2026-0007`), 임시 저장 → 발행 → 취소 |
| 문서 흐름 | 견적서 → 계약서·청구서·세금계산서 전환, 청구서 → 세금계산서 전환, 복제. 원본·파생 문서를 서로 연결해 보여 줍니다 |
| PDF·공유 | 한글 폰트를 넣은 PDF를 **브라우저에서** 만들어 내려받기, 휴대폰 공유 시트(카카오톡·메일 등)로 보내기, 인쇄 |
| 전자서명 | 공급자 기본 서명/직인, 계약서 **대면 서명**(거래처가 내 휴대폰·태블릿에 직접 서명) |
| 수금 | 문서별 입금 등록(부분 입금), 진행률, 연체 표시, 채권 연령 분석(기한 내 · 1–30일 · 31–60일 · 61일 이상 연체) |
| 지출 | 카테고리·거래처·프로젝트별 지출, 세금계산서 수취분은 매입세액 자동 분리 |
| 리포트 | 월별 손익, 부가세 신고 기간(1기 예정·확정, 2기 예정·확정)별 납부 예상액, CSV(엑셀) 내보내기 |
| 대시보드 | 이번 달 매출·수금·미수금·영업이익, 12개월 추이 차트(표 보기 전환), 미결제 알림, 거래처 Top 5, 견적 전환율 |
| 기준 정보 | 거래처, 프로젝트(예산 대비 진행), 품목(단가 마스터) |
| 보안·동기화 | 장부 암호(AES-256-GCM), 자동 잠금, 비공개 GitHub 저장소 동기화(여러 기기), 암호 변경, 암호화 백업 파일 |
| 기타 | 데모 모드(저장 안 됨), 라이트/다크 모드, 모바일 레이아웃, PWA 설치 |

## GitHub Pages에 배포하기

처음 한 번만 아래를 하면, 그 뒤로는 `chhc` 브랜치에 올릴 때마다 GitHub Actions가 자동으로 빌드·배포합니다(`.github/workflows/pages.yml`).

1. **저장소를 공개로 바꿉니다.** 무료(GitHub Free) 계정은 공개 저장소에서만 Pages를 쓸 수 있습니다.
   저장소 **Settings → General → Danger Zone → Change repository visibility → Public**.
   공개되는 것은 코드뿐입니다. 장부 데이터·암호·토큰은 이 저장소에 들어가지 않습니다(커밋 이력에도 비밀값이 없음을 확인했습니다).
2. **Pages를 켭니다.** **Settings → Pages → Build and deployment → Source** 를 **GitHub Actions** 로 고릅니다.
3. **배포합니다.** **Actions** 탭 → **Deploy to GitHub Pages** → **Run workflow**(또는 `chhc` 에 push). 몇 분 뒤 아래 주소에서 열립니다.
   `https://chsh2657-a11y.github.io/ERP/`
4. 열린 화면에서 **새로 시작**을 눌러 상호와 장부 암호를 정합니다. 휴대폰에서는 브라우저 메뉴의 **홈 화면에 추가**로 앱처럼 쓸 수 있습니다.

> 저장소를 비공개로 두고 싶다면 GitHub Pro 이상이 필요합니다. 그때도 사이트 자체는 주소를 아는 누구나 열 수 있고(비공개 Pages 는 Enterprise Cloud 전용), 장부는 똑같이 암호로 보호됩니다.

### 여러 기기에서 쓰기: 비공개 데이터 저장소 연결(선택)

브라우저 하나에서만 쓰면 이 단계는 필요 없습니다. 휴대폰과 PC에서 같은 장부를 쓰거나, 브라우저 데이터가 지워질 때를 대비하려면 연결하세요.

1. 장부를 담을 **비공개 저장소**를 새로 만듭니다(예: `dreamerp-data`, **Private**). 앱 저장소(ERP)와는 다른 저장소여야 하고, 공개 저장소는 연결을 거절합니다.
2. **세분화된 토큰(Fine-grained personal access token)** 을 만듭니다. **Repository access → Only select repositories** 에서 방금 만든 저장소 하나만 고르고, **Permissions → Contents → Read and write** 만 줍니다. 앱 설정 화면의 링크를 누르면 이름·권한이 미리 채워진 생성 화면이 열립니다.
3. 앱의 **설정 → GitHub 동기화** 에 `사용자/저장소`, 토큰, 장부 암호를 넣고 **연결하고 동기화**를 누릅니다.
4. 다른 기기에서는 첫 화면의 **GitHub에서 불러오기** 에 같은 저장소·토큰·장부 암호를 넣습니다.

변경은 몇 초 뒤, 화면을 벗어날 때, 그리고 2분마다 자동으로 동기화됩니다. 두 기기에서 동시에 고쳐도 항목별로 더 나중에 고친 쪽이 남도록 합칩니다(삭제도 전파).

## 보안 모델

| 무엇이 | 어디에 | 보호 |
| --- | --- | --- |
| 화면 코드(HTML·JS) | GitHub Pages(공개) | 공개되어도 문제없음 |
| 장부 데이터·서명 이미지·GitHub 토큰 | 브라우저 IndexedDB, 비공개 데이터 저장소 | 장부 암호에서 PBKDF2-SHA256(60만 회)로 만든 키로 **AES-256-GCM** 암호화. 파일 경로를 추가 인증 데이터로 묶어 파일을 바꿔치기하면 열리지 않음 |
| 장부 암호와 복호화 키 | 메모리에만 | 어디에도 저장하지 않음. 새로 고침·잠금·자동 잠금(기본 15분) 때 사라짐 |
| 암호 확인용 값(salt 등) | IndexedDB, 데이터 저장소의 `vault.json` | 평문이지만 이것만으로는 아무것도 열 수 없음 |

- **암호를 잊으면 아무도 복구할 수 없습니다.** 따로 적어 두세요. 설정에서 바꿀 수 있고, 다른 기기는 다음 동기화 때 새 암호를 묻습니다.
- 키를 브라우저 저장소에 남기지 않는 이유: `*.github.io` 는 **같은 사용자의 다른 Pages 사이트와 출처(origin)를 공유**합니다. 그래서 저장소에는 암호문만 두고, 새로 고침하면 잠금 화면이 나옵니다(주소는 그대로라 잠금을 풀면 보던 화면으로 돌아갑니다).
- 콘텐츠 보안 정책(CSP)으로 이 사이트와 `api.github.com` 말고는 어디에도 연결하지 못하게 막습니다. 검색엔진 수집은 `noindex` 로 막습니다.
- 토큰은 저장소 하나의 Contents 권한만 주세요. 유출이 의심되면 GitHub 설정에서 토큰을 폐기하고 새로 연결하면 됩니다(데이터는 여전히 암호문).

## 제약과 서버판과의 차이

- 서버가 없어서 **원격 서명 링크**(거래처가 링크로 들어와 서명)와 **메일 직접 발송**은 없습니다. 계약서는 대면 서명, 문서는 PDF를 내려받거나 휴대폰 공유 시트로 보냅니다.
- 데이터는 기기마다 따로 저장됩니다. GitHub 동기화나 백업 파일을 쓰지 않으면, 브라우저 데이터를 지울 때 장부도 사라집니다. Safari는 오래 열지 않은 사이트의 저장 데이터를 지울 수 있으니 동기화나 정기 백업을 권합니다.
- 서버(PostgreSQL + 로그인 + 원격 서명) 판은 [`server-edition`](https://github.com/chsh2657-a11y/erp/tree/server-edition) 브랜치에 남겨 두었습니다(Vercel + Neon, Docker Compose 배포 안내 포함).

## 기술 스택 (2026년 12월에 npm 레지스트리·GitHub에서 버전 확인)

| 분류 | 사용 기술 | 참고 |
| --- | --- | --- |
| 프레임워크 | **Next.js 16.5.2** (App Router, Turbopack, `output: "export"`) · **React 19.3** · React Compiler | 정적 내보내기에서는 Cache Components·Server Actions·Route Handler·proxy 를 쓸 수 없어, 데이터 계층을 브라우저로 옮겼습니다 |
| 언어 | TypeScript 5.9 | |
| UI | Tailwind CSS 4.3 · shadcn/ui(`radix-ui` 통합 패키지) · lucide-react 1.x · sonner · next-themes | |
| 차트 | Recharts 3 | |
| 폼·검증 | React Hook Form 7 · Zod 4 | 저장할 때 같은 스키마로 다시 검증 |
| 저장·암호 | IndexedDB · Web Crypto(PBKDF2-SHA256 600,000회 → AES-256-GCM) · CompressionStream(gzip) | 외부 암호 라이브러리 없음 |
| 동기화 | GitHub REST API(Git Database API: refs·trees·commits·blobs) | 바뀐 조각만 한 커밋으로 올리고, 다른 기기가 먼저 올렸으면(fast-forward 실패) 다시 받아 합친 뒤 재시도 |
| PDF·서명 | @react-pdf/renderer 4(브라우저 생성) · signature_pad 5 | 폰트: `public/fonts` 의 Noto Sans KR(SIL OFL) 부분 집합 |
| 배포 | GitHub Actions: checkout v7 · setup-node v7(Node 26 LTS) · configure-pages v6 · upload-pages-artifact v5 · deploy-pages v5 | |

> 이 저장소의 `AGENTS.md`는 Next.js가 만든 파일입니다. 코딩 에이전트가 `node_modules/next/dist/docs/` 에 들어 있는 해당 버전 문서를 읽도록 안내합니다.

## 내 PC에서 실행하기

필요한 것: Node.js 20.19+ / 22.12+ / 24+ (배포는 26 LTS)

```bash
npm install
```

```bash
npm run dev
```

<http://localhost:3000> 에서 **새로 시작** 하거나 **데모 데이터로 먼저 둘러보기** 를 누릅니다. 데모의 상호·사업자번호·연락처는 모두 가상의 값이고, 데모에서 고친 내용은 저장되지 않습니다.

GitHub Pages 와 같은 경로(`/ERP`)로 빌드해 확인하려면:

```bash
BASE_PATH=/ERP npm run build
```

```bash
BASE_PATH=/ERP npm run preview
```

<http://localhost:4173/ERP/> 에서 열립니다.

### 스크립트

| 명령 | 설명 |
| --- | --- |
| `npm run dev` | 개발 서버 |
| `npm run build` | 정적 사이트를 `out/` 에 만듭니다. `BASE_PATH` 로 저장소 경로를 지정 |
| `npm run preview` | `out/` 을 `BASE_PATH` 아래에서 띄우는 간단한 정적 서버(`scripts/preview.mjs`) |
| `npm run typecheck` | 라우트 타입 생성(`next typegen`) 후 `tsc --noEmit` |
| `npm run lint` | ESLint |

## 프로젝트 구조

```text
.github/workflows/pages.yml   # 빌드 → GitHub Pages 배포
next.config.ts                # output: "export", basePath(BASE_PATH), trailingSlash
public/fonts/                 # PDF용 한글 폰트
scripts/preview.mjs           # 정적 미리보기 서버
src/
  app/
    layout.tsx                # CSP·noindex 메타 태그
    (erp)/                    # dashboard, documents(/new, /view?id=, /edit?id=), clients, projects, items,
                              # receivables, expenses, reports, settings — page.tsx(껍데기) + content.tsx(화면)
  components/
    vault/                    # 첫 화면·잠금 화면(AppGate), 암호 입력, GitHub 연결, 보안 설정
    app-shell/                # 사이드바, 동기화 상태·잠금 메뉴
    documents/ forms/ ui/     # 문서·입력 폼·shadcn 컴포넌트
  data/
    types.ts                  # 장부 데이터 구조(Dataset)
    session.ts                # 잠금·잠금 해제, 암호화 저장(IndexedDB), 자동 잠금, 동기화 일정
    actions.ts                # 저장·발행·전환·입금·삭제(검증과 금액 재계산 포함)
    queries.ts                # 대시보드·목록·리포트 계산
    crypto.ts                 # PBKDF2·AES-GCM·gzip
    shards.ts merge.ts        # 월별 조각 나누기, 두 기기 변경 합치기(나중 수정 우선, 삭제 기록)
    github.ts sync.ts         # GitHub Git Database API, 한 번의 동기화(받기 → 합치기 → 한 커밋으로 올리기)
    demo.ts                   # 데모 데이터(최근 12개월)
  lib/                        # 부가세 계산, 검증 스키마, 포맷, 상수
  pdf/                        # PDF 템플릿(브라우저 생성)
```

데이터 저장소 안의 모습(모두 암호문, `vault.json` 만 평문 매개변수):

```text
dreamerp/vault.json             # KDF 매개변수와 암호 확인값
dreamerp/master.enc             # 사업자 정보, 거래처, 프로젝트, 품목, 삭제 기록
dreamerp/docs/2026-12.enc       # 그 달에 작성한 문서
dreamerp/payments/2026-12.enc   # 그 달의 입금
dreamerp/expenses/2026-12.enc   # 그 달의 지출
dreamerp/assets/<sha256>.enc    # 서명 이미지(한 번 올리면 바뀌지 않음)
```

## 업무 규칙

- **부가세 계산** (`src/lib/calc.ts`, 화면 미리보기와 저장이 같은 함수를 씁니다)
  - 별도: 공급가액 = 수량 × 단가(원 미만 반올림), 세액 = 공급가액 × 10%(원 미만 절사)
  - 포함: 합계 = 수량 × 단가, 공급가액 = 합계 ÷ 1.1(반올림), 세액 = 합계 − 공급가액
  - 면세·영세: 세액 0
  - 지출: 세금계산서를 받은 지출만 합계의 10/110 을 매입세액으로 분리합니다.
- **금액은 저장할 때 다시 계산합니다.** 입력 폼이 넘긴 합계는 쓰지 않습니다.
- **매출 인식**: 발행된 청구서·세금계산서의 공급가액. 청구서에서 전환해 발행한 세금계산서는 같은 거래의 증빙이므로 매출·미수금에서 한 번만 집계하고, 수금은 원 청구서에서 등록합니다(원 청구서를 취소하면 세금계산서가 단독으로 집계됩니다).
- **발행 시 스냅샷**: 발행하는 순간의 공급자·거래처 정보를 문서에 저장합니다. 나중에 거래처 정보를 고쳐도 발행된 문서는 바뀌지 않습니다.
- **채번**: 유형·연도별 일련번호. 두 기기에서 동시에 만든 **작성중** 문서가 같은 번호를 받으면 합칠 때 나중 것의 번호를 다시 매깁니다.

## 검증한 내용

- `npm run lint`, `npm run typecheck`, `next build`(정적 21개 경로) 통과. Node 22와 Node 26.15(LTS)에서 빌드 확인
- Playwright로 `out/` 을 `/ERP` 경로에 띄우고, GitHub API는 메모리 속 Git 서버로 바꿔 **36개 시나리오 통과**
  - 장부 만들기(짧은 암호 거절) → IndexedDB 에 평문 없음 → 거래처 등록 → 청구서 작성(미리보기 550,000원)·발행 → 부분 입금 → 브라우저 PDF(Noto Sans KR 포함) → 계약서 발행·대면 서명 → CSV(BOM)
  - GitHub 연결 → 저장소 구조 확인 → **Node 에서 따로 복호화**해 내용·서명 이미지 확인, 저장소 파일에 평문 없음 → 공개 저장소 거절 → 틀린 암호 거절
  - 잠금 → 새로 고침 → 잠금 풀기(보던 주소 유지) → 두 번째 기기(iPhone 13 화면)에서 불러오기 → 동시 수정 + 일부러 만든 fast-forward 충돌 재시도 → 양쪽 병합 → 삭제 전파 → 암호 변경 후 다른 기기에서 새 암호 요구·적용
  - 모바일 10개 화면 가로 넘침 없음 → 데모 모드(새로 고침하면 사라짐)·전 메뉴 이동 → 콘솔 오류·CSP 위반 없음 → 사이트와 `api.github.com` 밖으로 나가는 요청 없음 → GitHub 요청에 CORS 허용 목록 밖의 헤더 없음
- 실제 GitHub 저장소·토큰으로 한 동기화는 이 작업 환경에서 할 수 없어서, 위의 모의 서버로 같은 API 흐름을 검증했습니다.

## 알아 둘 점

- 여기서 만드는 세금계산서는 **내부 관리용 사본**입니다. 법적 효력이 있는 전자세금계산서는 국세청 홈택스나 전자세금계산서 발행 대행 서비스(ASP)로 발행해야 합니다.
- 부가세 리포트는 앱에 입력한 자료만으로 낸 추정치입니다. 실제 신고 전에 홈택스 자료와 세무 전문가의 확인을 거치세요.
- GitHub Pages 는 사업용 온라인 서비스(SaaS) 운영 용도로는 쓰지 말라고 안내합니다. 이 판은 혼자 쓰는 개인 도구를 전제로 합니다.

## 다음 단계 아이디어 (Bill-Dream 로드맵 기준)

- 은행 거래내역 CSV를 올려 입금 자동 맞추기
- 결제기한 전 알림(브라우저 알림·캘린더 파일)
- 국세청(홈택스) 전자세금계산서 발행 대행 API 연동
- 회계 프로그램 연동용 분개 내보내기
- 매출·현금흐름 예측

## 크레딧

- 제품 구성 참고: [Bill-Dream](https://github.com/Bill-Dream) (조직 소개 README 기준, MIT 라이선스로 표기)
- 폰트: Noto Sans KR — SIL Open Font License 1.1 (`public/fonts/README.md`)
