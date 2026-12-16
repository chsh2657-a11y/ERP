import Link from "next/link";

export function Brand({ href = "/dashboard" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2 font-semibold tracking-tight">
      <span className="grid size-8 place-items-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">
        D
      </span>
      <span className="text-base">
        Dream<span className="text-primary">ERP</span>
      </span>
    </Link>
  );
}
