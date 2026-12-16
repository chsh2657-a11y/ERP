// GitHub REST API (Git Database API) 로 비공개 데이터 저장소를 읽고 씁니다.
// 필요한 토큰 권한: 미세 권한 토큰(fine-grained), 해당 저장소 하나만, Contents: Read and write.
// 확인: github/rest-api-description · github/docs (2026-12). 최신 API 버전은 2026-03-10 이지만,
// 브라우저에서 부르는 API 라 X-GitHub-Api-Version 헤더를 보내지 않습니다. GitHub 문서의 CORS 허용 헤더
// 목록(Authorization, Content-Type, If-* …)에 이 헤더가 없어 사전 요청(preflight)에서 막힐 수 있기 때문입니다.
// 여기서 쓰는 엔드포인트(repos, git/refs·commits·trees·blobs, contents)는 버전 간 동작 차이가 없습니다.

export const API = "https://api.github.com";

export interface GitHubTarget {
  owner: string;
  repo: string;
  token: string;
}

export class GitHubError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "GitHubError";
  }
}

export class NotFastForwardError extends GitHubError {}

function explain(status: number, body: string, path: string) {
  if (status === 401) return "GitHub 토큰이 올바르지 않거나 만료되었습니다.";
  if (status === 403) {
    if (/rate limit/i.test(body)) return "GitHub API 사용 한도를 넘었습니다. 잠시 뒤 다시 시도하세요.";
    return "토큰에 이 저장소의 Contents 읽기·쓰기 권한이 없습니다.";
  }
  if (status === 404) return "저장소를 찾을 수 없습니다. 저장소 이름과 토큰이 그 저장소에 접근할 수 있는지 확인하세요.";
  return `GitHub 요청 실패 (${status}) ${path}`;
}

async function call<T>(t: GitHubTarget, method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}/repos/${encodeURIComponent(t.owner)}/${encodeURIComponent(t.repo)}${path}`, {
      method,
      // GET 응답은 GitHub 가 60초 캐시를 허용하므로, 최신 상태를 읽도록 캐시를 끕니다.
      cache: "no-store",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${t.token}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new GitHubError("인터넷에 연결되어 있지 않거나 GitHub 에 접속할 수 없습니다.", 0);
  }
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    if (res.status === 422 && method === "PATCH" && /fast.?forward/i.test(text)) {
      throw new NotFastForwardError("다른 기기가 먼저 저장했습니다.", 422);
    }
    if (res.status === 409 && /empty/i.test(text)) throw new GitHubError("EMPTY_REPOSITORY", 409);
    throw new GitHubError(explain(res.status, text, path), res.status);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export interface RepoInfo {
  private: boolean;
  default_branch: string;
  full_name: string;
}

export const getRepo = (t: GitHubTarget) => call<RepoInfo>(t, "GET", "");

/** 브랜치의 최신 커밋. 저장소가 비어 있으면 null */
export async function getHead(t: GitHubTarget, branch: string) {
  try {
    const ref = await call<{ object: { sha: string } }>(t, "GET", `/git/ref/heads/${encodeURIComponent(branch)}`);
    return ref.object.sha;
  } catch (e) {
    if (e instanceof GitHubError && (e.message === "EMPTY_REPOSITORY" || e.status === 404)) return null;
    throw e;
  }
}

export interface TreeEntry {
  path: string;
  sha: string;
  type: string;
}

/** 커밋의 전체 파일 목록 (경로 → blob sha) */
export async function getTree(t: GitHubTarget, commitSha: string) {
  const commit = await call<{ tree: { sha: string } }>(t, "GET", `/git/commits/${commitSha}`);
  const tree = await call<{ tree: TreeEntry[]; truncated: boolean }>(t, "GET", `/git/trees/${commit.tree.sha}?recursive=1`);
  if (tree.truncated) throw new GitHubError("데이터 파일이 너무 많아 한 번에 읽을 수 없습니다.", 0);
  const files = new Map<string, string>();
  for (const e of tree.tree) if (e.type === "blob") files.set(e.path, e.sha);
  return { treeSha: commit.tree.sha, files };
}

export async function getBlobText(t: GitHubTarget, sha: string) {
  const blob = await call<{ content: string; encoding: string }>(t, "GET", `/git/blobs/${sha}`);
  if (blob.encoding !== "base64") return blob.content;
  const bin = atob(blob.content.replace(/\s/g, ""));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/** 빈 저장소를 첫 커밋(README)으로 초기화합니다. Git Database API 는 빈 저장소에서 동작하지 않습니다. */
export async function initRepository(t: GitHubTarget) {
  const readme =
    "# DreamERP 데이터\n\n이 저장소는 DreamERP 가 쓰는 **암호화된** 장부 데이터입니다. 직접 수정하지 마세요.\n" +
    "암호를 모르면 누구도 내용을 읽을 수 없습니다. 반드시 비공개(Private)로 유지하세요.\n";
  await call(t, "PUT", "/contents/README.md", {
    message: "DreamERP 데이터 저장소 초기화",
    content: btoa(String.fromCharCode(...new TextEncoder().encode(readme))),
  });
}

/** 여러 파일을 한 커밋으로 올립니다(content 가 null 이면 삭제). 다른 기기가 먼저 올렸으면 NotFastForwardError */
export async function commitFiles(
  t: GitHubTarget,
  branch: string,
  parentSha: string,
  baseTreeSha: string,
  files: { path: string; content: string | null }[],
  message: string,
) {
  const tree = await call<{ sha: string }>(t, "POST", "/git/trees", {
    base_tree: baseTreeSha,
    tree: files.map((f) =>
      f.content === null
        ? { path: f.path, mode: "100644", type: "blob", sha: null }
        : { path: f.path, mode: "100644", type: "blob", content: f.content },
    ),
  });
  const commit = await call<{ sha: string }>(t, "POST", "/git/commits", {
    message,
    tree: tree.sha,
    parents: [parentSha],
  });
  await call(t, "PATCH", `/git/refs/heads/${encodeURIComponent(branch)}`, { sha: commit.sha, force: false });
  return { commitSha: commit.sha, treeSha: tree.sha };
}
