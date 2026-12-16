// 장부 데이터 암호화: 암호(passphrase) → PBKDF2-SHA256(60만 회) → AES-GCM 256비트 키.
// 키는 메모리에만 두고 저장하지 않습니다. 암호를 잊으면 누구도(개발자 포함) 데이터를 복구할 수 없습니다.

export const KDF_ITERATIONS = 600_000;

export interface VaultParams {
  app: "DreamERP";
  format: 1;
  kdf: { name: "PBKDF2"; hash: "SHA-256"; iterations: number; salt: string };
  /** 암호 확인용: 고정 문구를 암호화한 값 */
  check: Sealed;
}

export interface Sealed {
  iv: string;
  data: string;
  /** 압축 후 암호화했는지 */
  gzip?: boolean;
}

export class WrongPassphraseError extends Error {
  constructor() {
    super("암호가 올바르지 않습니다.");
    this.name = "WrongPassphraseError";
  }
}

const CHECK_TEXT = "DreamERP vault check v1";
const enc = new TextEncoder();
const dec = new TextDecoder();

export function toBase64(bytes: Uint8Array) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function fromBase64(text: string) {
  const binary = atob(text.replace(/\s/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function randomBytes(length: number) {
  return crypto.getRandomValues(new Uint8Array(length));
}

export async function sha256Hex(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function deriveKey(passphrase: string, salt: Uint8Array, iterations = KDF_ITERATIONS) {
  const material = await crypto.subtle.importKey("raw", enc.encode(passphrase.normalize("NFC")), "PBKDF2", false, [
    "deriveKey",
  ]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream) {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

const canGzip = () => typeof CompressionStream !== "undefined" && typeof DecompressionStream !== "undefined";

/** 문자열을 (가능하면 gzip 압축 후) 암호화합니다. aad 는 저장 위치를 묶어 다른 파일과 바꿔치기를 막습니다. */
export async function seal(key: CryptoKey, plaintext: string, aad: string): Promise<Sealed> {
  const iv = randomBytes(12);
  let bytes = enc.encode(plaintext);
  const gzip = canGzip() && bytes.length > 512;
  if (gzip) bytes = await pipe(bytes, new CompressionStream("gzip"));
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv as BufferSource, additionalData: enc.encode(aad) },
    key,
    bytes as BufferSource,
  );
  return { iv: toBase64(iv), data: toBase64(new Uint8Array(cipher)), ...(gzip ? { gzip: true } : {}) };
}

export async function unseal(key: CryptoKey, sealed: Sealed, aad: string): Promise<string> {
  let plain: Uint8Array;
  try {
    const buf = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64(sealed.iv) as BufferSource, additionalData: enc.encode(aad) },
      key,
      fromBase64(sealed.data) as BufferSource,
    );
    plain = new Uint8Array(buf);
  } catch {
    throw new WrongPassphraseError();
  }
  if (sealed.gzip) plain = await pipe(plain, new DecompressionStream("gzip"));
  return dec.decode(plain);
}

/** 새 금고: 무작위 salt 로 키를 만들고 확인값을 붙입니다. */
export async function createVault(passphrase: string) {
  const salt = randomBytes(16);
  const key = await deriveKey(passphrase, salt);
  const params: VaultParams = {
    app: "DreamERP",
    format: 1,
    kdf: { name: "PBKDF2", hash: "SHA-256", iterations: KDF_ITERATIONS, salt: toBase64(salt) },
    check: await seal(key, CHECK_TEXT, "vault-check"),
  };
  return { key, params };
}

/** 암호가 맞으면 키를, 틀리면 WrongPassphraseError 를 돌려줍니다. */
export async function openVault(passphrase: string, params: VaultParams) {
  if (params.app !== "DreamERP" || params.kdf?.name !== "PBKDF2") throw new Error("DreamERP 데이터가 아닙니다.");
  const key = await deriveKey(passphrase, fromBase64(params.kdf.salt), params.kdf.iterations);
  const text = await unseal(key, params.check, "vault-check");
  if (text !== CHECK_TEXT) throw new WrongPassphraseError();
  return key;
}
