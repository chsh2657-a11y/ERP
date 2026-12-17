import {
  ChartColumn,
  FileClock,
  FilePenLine,
  Files,
  FileText,
  FolderKanban,
  HandCoins,
  Landmark,
  LayoutDashboard,
  Package,
  Receipt,
  Settings,
  ShoppingCart,
  Users,
} from "lucide-react";

// 문서는 유형별로 따로 관리합니다. '전체 문서'는 모든 유형을 함께 찾을 때 씁니다.
export const NAV_GROUPS = [
  {
    label: "개요",
    items: [{ href: "/dashboard", label: "대시보드", icon: LayoutDashboard }],
  },
  {
    label: "문서",
    items: [
      { href: "/quotes", label: "견적서", icon: FileText },
      { href: "/invoices", label: "청구서", icon: FileClock },
      { href: "/contracts", label: "계약서", icon: FilePenLine },
      { href: "/tax-invoices", label: "세금계산서", icon: Landmark },
      { href: "/purchases", label: "구매내역서", icon: ShoppingCart },
      { href: "/documents", label: "전체 문서", icon: Files },
    ],
  },
  {
    label: "영업",
    items: [
      { href: "/projects", label: "프로젝트", icon: FolderKanban },
      { href: "/clients", label: "거래처", icon: Users },
      { href: "/items", label: "품목", icon: Package },
    ],
  },
  {
    label: "재무",
    items: [
      { href: "/receivables", label: "수금·미수금", icon: HandCoins },
      { href: "/expenses", label: "지출", icon: Receipt },
      { href: "/reports", label: "리포트·부가세", icon: ChartColumn },
    ],
  },
  {
    label: "관리",
    items: [{ href: "/settings", label: "설정", icon: Settings }],
  },
] as const;
