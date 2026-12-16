"use client";

/** 브라우저에서 만든 파일을 내려받게 합니다. */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** 휴대폰 공유 시트(카카오톡·메일 등)로 파일을 보냅니다. 지원하지 않으면 false. */
export async function shareFile(blob: Blob, filename: string, title: string) {
  const file = new File([blob], filename, { type: blob.type });
  if (typeof navigator === "undefined" || !navigator.canShare?.({ files: [file] })) return false;
  try {
    await navigator.share({ files: [file], title });
  } catch (e) {
    // 사용자가 공유 창을 닫은 경우
    if (e instanceof DOMException && e.name === "AbortError") return true;
    throw e;
  }
  return true;
}
