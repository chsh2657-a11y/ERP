import {
  ChartColumn,
  FileText,
  FolderKanban,
  HandCoins,
  LayoutDashboard,
  Package,
  Receipt,
  Settings,
  Users,
} from "lucide-react";

export const NAV_GROUPS = [
  {
    label: "개요",
    items: [{ href: "/dashboard", label: "대시보드", icon: LayoutDashboard }],
  },
  {
    label: "영업",
    items: [
      { href: "/documents", label: "문서", icon: FileText },
      { href: "/clients", label: "거래처", icon: Users },
      { href: "/projects", label: "프로젝트", icon: FolderKanban },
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
