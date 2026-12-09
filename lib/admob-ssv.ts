// AdMob ödüllü reklam sunucu doğrulaması (SSV): Google'ın imzalı geri çağrısını doğrular.
//
// İmzalanan metin, ham sorgu dizesinin `&signature=` öncesindeki kısmıdır (sıra bozulmadan, yeniden kodlanmadan). Algoritma
// ECDSA P-256 + SHA-256; imza URL-güvenli base64, DER. Açık anahtarlar Google'dan alınır ve bellekte tutulur; bilinmeyen `key_id`
// gelirse anahtarlar bir kez yenilenir. (Node'un tür soyma özelliği ile doğrudan çalışsın diye bağımsız modül.)

import { createPublicKey, verify, type KeyObject } from "node:crypto";

export const VERIFIER_KEYS_URL = "https://www.gstatic.com/admob/reward/verifier-keys.json";
const KEYS_TTL_MS = 24 * 60 * 60 * 1000;

let cache: { at: number; keys: Map<string, KeyObject> } | null = null;

/** Yalnızca testler için: anahtar önbelleğini sıfırlar. */
export function resetSsvKeyCache(): void {
  cache = null;
}

async function loadKeys(): Promise<Map<string, KeyObject>> {
  const res = await fetch(VERIFIER_KEYS_URL, { signal: AbortSignal.timeout(5_000) });
  if (!res.ok) throw new Error(`verifier keys ${res.status}`);
  const data = (await res.json()) as { keys?: Array<{ keyId: number | string; pem: string }> };
  const keys = new Map<string, KeyObject>();
  for (const k of data.keys ?? []) keys.set(String(k.keyId), createPublicKey(k.pem));
  cache = { at: Date.now(), keys };
  return keys;
}

async function keyFor(keyId: string): Promise<KeyObject | null> {
  if (!cache || Date.now() - cache.at > KEYS_TTL_MS) await loadKeys();
  let key = cache!.keys.get(keyId);
  if (!key) key = (await loadKeys()).get(keyId); // anahtar dönmüş olabilir: bir kez yenile
  return key ?? null;
}

export interface SsvPayload {
  adNetwork: string | null;
  adUnit: string | null;
  customData: string | null;
  rewardAmount: number | null;
  transactionId: string | null;
  userId: string | null;
}

export type SsvCheck = { ok: true; payload: SsvPayload } | { ok: false; reason: "malformed" | "unknown_key" | "bad_signature" };

/** Ham sorgu dizesini (`?` olmadan) doğrular. Anahtar alınamazsa hata fırlatır (geri çağrı 5xx ile yeniden denensin). */
export async function verifySsvQuery(rawQuery: string): Promise<SsvCheck> {
  const at = rawQuery.indexOf("&signature=");
  if (at <= 0) return { ok: false, reason: "malformed" };
  const message = rawQuery.slice(0, at);
  const params = new URLSearchParams(rawQuery);
  const signature = params.get("signature");
  const keyId = params.get("key_id");
  if (!signature || !keyId) return { ok: false, reason: "malformed" };

  const key = await keyFor(keyId);
  if (!key) return { ok: false, reason: "unknown_key" };
  const sig = Buffer.from(signature.replace(/-/g, "+").replace(/_/g, "/"), "base64");
  const valid = verify("sha256", Buffer.from(message), { key, dsaEncoding: "der" }, sig);
  if (!valid) return { ok: false, reason: "bad_signature" };

  const amount = Number(params.get("reward_amount"));
  return {
    ok: true,
    payload: {
      adNetwork: params.get("ad_network"),
      adUnit: params.get("ad_unit"),
      customData: params.get("custom_data"),
      rewardAmount: Number.isFinite(amount) ? amount : null,
      transactionId: params.get("transaction_id"),
      userId: params.get("user_id"),
    },
  };
}

/** Virgülle ayrılmış ortam listesi. Reklam birimi tam kimlik ("ca-app-pub-…/123") ya da yalnızca son kısım ("123") yazılabilir. */
const listOf = (v: string | undefined) => (v ?? "").split(",").map((x) => x.trim()).filter(Boolean);

export function adUnitAllowed(adUnit: string | null): boolean {
  if (!adUnit) return false;
  return listOf(process.env.ADMOB_AD_UNITS).some((u) => u === adUnit || u.split("/").pop() === adUnit);
}

/** `ADMOB_AD_NETWORKS` boşsa ağ denetlenmez (reklam birimi izin listesi zaten yalnızca bizim birimlerimizi kabul eder). */
export function adNetworkAllowed(adNetwork: string | null): boolean {
  const allowed = listOf(process.env.ADMOB_AD_NETWORKS);
  return allowed.length === 0 || (!!adNetwork && allowed.includes(adNetwork));
}

export const ssvEnforced = () => process.env.AD_SSV_ENFORCE === "true";
