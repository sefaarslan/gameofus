// Uygulama içi satın alma (mobil): ürün kataloğu ve mağaza işleminin sunucuda doğrulanması (RevenueCat REST API v2).
//
// KURAL: istemci coin ya da tier göndermez; yalnızca ürün kimliği ve mağaza işlem kimliği gelir. Sunucu işlemi RevenueCat'te arar,
// işlemin bu kullanıcıya (RevenueCat appUserID = Supabase kullanıcı kimliği) ve bu ürüne ait olduğunu doğrular, sonra
// `iap_apply` (SQL, atomik + idempotent) ile uygular. `premium` tier'a ulaşan HİÇBİR ürün yoktur (satışta değil; bkz. CLAUDE.md).
// (Node'un tür soyma özelliği ile doğrudan çalışsın diye bağımsız modül.)

export type IapProductId = "tier_lite" | "coins_1000" | "coins_2500";
export type IapPlatform = "ios" | "android";

export interface IapProduct {
  kind: "tier" | "coins";
  /** Tier ürününde ulaşılan tier (yalnızca yükselir) */
  tier?: "lite";
  /** Tier ürününde hediye coin (hesap başına bir kez), coin paketinde paket miktarı */
  coins: number;
}

/** Mobil `src/constants/products.ts` ile AYNI tutulur. */
export const IAP_PRODUCTS: Record<IapProductId, IapProduct> = {
  tier_lite: { kind: "tier", tier: "lite", coins: 1000 },
  coins_1000: { kind: "coins", coins: 1000 },
  coins_2500: { kind: "coins", coins: 2500 },
};

/**
 * Mağaza (App Store Connect / Play Console) ürün kimlikleri. Mobil `STORE_IDS` ile aynı (şu an yer tutucu: mağaza ürünleri açılınca
 * gerçek kimliklerle güncellenir). `IAP_STORE_PRODUCT_IDS` ortam değişkeni (JSON, ör. {"tier_lite":"prod1a2b"}) bunları geçersiz kılar:
 * RevenueCat v2 `product_id` mağaza kimliği değil kendi ürün kimliğiyse oradan eşlenir.
 */
const DEFAULT_STORE_IDS: Record<IapProductId, string> = {
  tier_lite: "gameofus.tier.lite",
  coins_1000: "gameofus.coins.1000",
  coins_2500: "gameofus.coins.2500",
};

export function storeIdsFor(productId: IapProductId): string[] {
  const ids = [DEFAULT_STORE_IDS[productId]];
  try {
    const override = JSON.parse(process.env.IAP_STORE_PRODUCT_IDS || "{}") as Record<string, string | string[]>;
    const extra = override[productId];
    if (extra) ids.push(...(Array.isArray(extra) ? extra : [extra]));
  } catch {
    /* geçersiz JSON: yalnızca varsayılanlar */
  }
  return ids;
}

export const isIapProductId = (v: unknown): v is IapProductId => typeof v === "string" && v in IAP_PRODUCTS;
export const storeOf = (p: IapPlatform) => (p === "ios" ? "app_store" : "play_store");

export type VerifyResult =
  | { ok: true; sandbox: boolean }
  | { ok: false; reason: "not_found" | "user_mismatch" | "product_mismatch" | "store_mismatch" };

export class IapUnavailableError extends Error {
  kind: "not_configured" | "upstream";
  constructor(kind: "not_configured" | "upstream") {
    super(kind);
    this.name = "IapUnavailableError";
    this.kind = kind;
  }
}

interface RcPurchase {
  customer_id?: string;
  product_id?: string;
  store?: string;
  store_purchase_identifier?: string;
  environment?: string;
}

/**
 * İşlemi RevenueCat'te arar: `GET /v2/projects/{project}/purchases?store_purchase_identifier=<işlem>` (v2 gizli anahtar,
 * `customer_information:purchases:read` izni). Ortam: `REVENUECAT_API_KEY`, `REVENUECAT_PROJECT_ID`.
 * NOT: alanlar RevenueCat belgesine göre yazıldı; ilk sandbox satın almasında doğrulanmalı (`product_id` mağaza kimliği mi?).
 */
export async function verifyWithRevenueCat(input: {
  userId: string;
  productId: IapProductId;
  transactionId: string;
  platform: IapPlatform;
}): Promise<VerifyResult> {
  const key = process.env.REVENUECAT_API_KEY;
  const project = process.env.REVENUECAT_PROJECT_ID;
  if (!key || !project) throw new IapUnavailableError("not_configured");

  const url = `https://api.revenuecat.com/v2/projects/${encodeURIComponent(project)}/purchases?store_purchase_identifier=${encodeURIComponent(input.transactionId)}`;
  let res: Response;
  try {
    res = await fetch(url, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10_000) });
  } catch {
    throw new IapUnavailableError("upstream");
  }
  if (res.status === 404) return { ok: false, reason: "not_found" };
  if (!res.ok) throw new IapUnavailableError("upstream");
  const data = (await res.json().catch(() => null)) as { items?: RcPurchase[] } | null;
  const items = (data?.items ?? []).filter((p) => p.store_purchase_identifier === input.transactionId);
  if (items.length === 0) return { ok: false, reason: "not_found" };

  const mine = items.filter((p) => p.customer_id === input.userId);
  if (mine.length === 0) return { ok: false, reason: "user_mismatch" };
  const sameStore = mine.filter((p) => p.store === storeOf(input.platform));
  if (sameStore.length === 0) return { ok: false, reason: "store_mismatch" };
  const allowed = storeIdsFor(input.productId);
  const match = sameStore.find((p) => !!p.product_id && allowed.includes(p.product_id));
  if (!match) return { ok: false, reason: "product_mismatch" };
  return { ok: true, sandbox: match.environment === "sandbox" };
}
