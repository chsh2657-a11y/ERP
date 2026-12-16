#!/usr/bin/env bash
# Print the current npm versions, dist-tags and key peer ranges for the ERP stack.
# Usage: bash check-latest.sh [extra-package ...]
# Compare the output with references/latest-stack.md before writing code.
set -euo pipefail

PKGS=(
  next react react-dom typescript create-next-app eslint-config-next
  tailwindcss @tailwindcss/postcss shadcn radix-ui cn lucide-react
  prisma @prisma/client @prisma/adapter-pg pg
  better-auth next-auth
  zod react-hook-form @hookform/resolvers
  recharts @react-pdf/renderer signature_pad
  sonner next-themes date-fns tsx
  "$@"
)

printf '%-26s %-14s %s\n' "package" "latest" "other dist-tags"
printf '%-26s %-14s %s\n' "-------" "------" "---------------"
for p in "${PKGS[@]}"; do
  tags=$(npm view "$p" dist-tags --json 2>/dev/null || echo '{}')
  node -e '
    const p = process.argv[1]; let t = {};
    try { t = JSON.parse(process.argv[2] || "{}"); } catch {}
    const latest = t.latest ?? "?";
    const rest = Object.entries(t).filter(([k]) => k !== "latest").map(([k, v]) => `${k}=${v}`).slice(0, 4).join("  ");
    console.log(p.padEnd(26), String(latest).padEnd(14), rest);
  ' "$p" "$tags"
done

echo
echo "Peer ranges worth checking:"
for p in better-auth @prisma/adapter-pg @react-pdf/renderer; do
  printf '%s -> ' "$p"
  npm view "$p" peerDependencies --json 2>/dev/null | tr -d '\n' | head -c 400
  echo
done

echo
echo "Next steps: read node_modules/next/dist/docs after scaffolding, run 'npx prisma init' in a scratch dir,"
echo "and check peer ranges before taking any 'latest' that is a major jump or a release candidate."
