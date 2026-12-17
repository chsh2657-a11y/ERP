"use client";

import { useEffect, useSyncExternalStore } from "react";

// 문서 보기·작성 화면(/documents/view?id=…)은 주소만으로 유형을 알 수 없습니다.
// 그 화면이 '어느 메뉴에 속하는지'(예: /tax-invoices)를 알려 주면 왼쪽 메뉴가 그 유형을 표시합니다.
let hint: string | null = null;
const listeners = new Set<() => void>();

function setHint(next: string | null) {
  if (hint === next) return;
  hint = next;
  for (const l of listeners) l();
}

export function useNavHintValue() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => hint,
    () => null,
  );
}

/** 이 화면이 보이는 동안 메뉴에서 href 를 활성으로 표시합니다. */
export function useNavHint(href: string | null | undefined) {
  useEffect(() => {
    if (!href) return;
    setHint(href);
    return () => setHint(null);
  }, [href]);
}
