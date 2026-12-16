"use client";

import { ExternalLink } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PassphraseInput } from "./passphrase-input";

/** "owner/repo", "github.com/owner/repo", "https://github.com/owner/repo.git" 모두 받습니다. */
export function parseRepo(text: string): { owner: string; repo: string } | null {
  const cleaned = text
    .trim()
    .replace(/^https?:\/\//, "")
    .replace(/^(www\.)?github\.com\//, "")
    .replace(/\.git$/, "")
    .replace(/\/+$/, "");
  const m = /^([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100})$/.exec(cleaned);
  return m ? { owner: m[1], repo: m[2] } : null;
}

const NEW_REPO_URL = "https://github.com/new?name=dreamerp-data&visibility=private&description=DreamERP+encrypted+ledger";
const NEW_TOKEN_URL =
  "https://github.com/settings/personal-access-tokens/new?name=DreamERP+sync&description=DreamERP+ledger+sync&contents=write&expires_in=366";

export function GitHubGuide() {
  return (
    <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
      <li>
        장부를 담을{" "}
        <a className="inline-flex items-center gap-0.5 font-medium text-primary hover:underline" href={NEW_REPO_URL} target="_blank" rel="noreferrer">
          비공개 저장소를 새로 만듭니다 <ExternalLink className="size-3" />
        </a>{" "}
        (예: dreamerp-data, <strong>Private</strong> 선택).
      </li>
      <li>
        <a className="inline-flex items-center gap-0.5 font-medium text-primary hover:underline" href={NEW_TOKEN_URL} target="_blank" rel="noreferrer">
          세분화된 토큰(Fine-grained token)을 만듭니다 <ExternalLink className="size-3" />
        </a>
        : Repository access → <strong>Only select repositories</strong> 에서 위 저장소 하나만 고르고, Permissions → Contents 를{" "}
        <strong>Read and write</strong> 로 둡니다.
      </li>
      <li>저장소 이름과 토큰을 아래에 넣습니다. 토큰은 이 기기에 장부 암호로 잠가 보관되고, GitHub 외의 곳으로는 보내지 않습니다.</li>
    </ol>
  );
}

export function GitHubFields({
  repo,
  token,
  onRepo,
  onToken,
}: {
  repo: string;
  token: string;
  onRepo: (v: string) => void;
  onToken: (v: string) => void;
}) {
  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor="gh-repo">데이터 저장소 (사용자/저장소)</Label>
        <Input
          id="gh-repo"
          value={repo}
          onChange={(e) => onRepo(e.target.value)}
          placeholder="my-id/dreamerp-data"
          autoCapitalize="off"
          spellCheck={false}
          required
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="gh-token">GitHub 토큰</Label>
        <PassphraseInput id="gh-token" value={token} onChange={(e) => onToken(e.target.value)} placeholder="github_pat_…" autoComplete="off" required />
      </div>
    </>
  );
}
