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
 * gerçek kimliklerle güncellenir). `IAP_STORE_PRODUCT_IDS` ortam değişkeni (JSON, ör. {"tier_lite":"prod1a2b"}) bunlara EK kimlik tanımlar.
 * RevenueCat v2 satın alma kaydındaki `product_id` mağaza kimliği değil RevenueCat'in kendi ürün kimliğidir (`prod…`): burada
 * tanımlı değilse ürün RevenueCat'ten okunup `store_identifier`'ı ile eşlenir (bkz. `matchProduct`).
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
  id?: string;
  customer_id?: string;
  product_id?: string;
  store?: string;
  store_purchase_identifier?: string;
  environment?: string;
  status?: string;
  purchased_at?: number;
}

function rcConfig() {
  const key = process.env.REVENUECAT_API_KEY;
  const project = process.env.REVENUECAT_PROJECT_ID;
  if (!key || !project) throw new IapUnavailableError("not_configured");
  return { key, base: `https://api.revenuecat.com/v2/projects/${encodeURIComponent(project)}` };
}

/** RevenueCat GET. 404 → null; diğer hatalar (yetki eksikliği dahil) → `upstream`. Log'a yalnızca durum kodu ve uç türü yazılır. */
async function rcGet<T>(path: string, endpoint: "purchase_search" | "customer_purchases" | "product"): Promise<T | null> {
  const { key, base } = rcConfig();
  let res: Response;
  try {
    res = await fetch(base + path, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10_000) });
  } catch {
    throw new IapUnavailableError("upstream");
  }
  if (res.status === 404) return null;
  if (!res.ok) {
    console.error("[iap] RevenueCat hatası", { endpoint, status: res.status }); // 401/403 = anahtar ya da izin eksik
    throw new IapUnavailableError("upstream");
  }
  const data = (await res.json().catch(() => null)) as T | null;
  if (!data) throw new IapUnavailableError("upstream");
  return data;
}

/** RevenueCat ürün kimliği → mağaza kimliği (değişmez; ürün ucu dakikada 60 istekle sınırlı olduğu için süreç içinde önbelleklenir). */
const storeIdCache = new Map<string, string>();

async function storeIdentifierOf(rcProductId: string): Promise<string | null> {
  const cached = storeIdCache.get(rcProductId);
  if (cached) return cached;
  const product = await rcGet<{ store_identifier?: string }>(`/products/${encodeURIComponent(rcProductId)}`, "product");
  const id = product?.store_identifier || null;
  if (id) storeIdCache.set(rcProductId, id);
  return id;
}

/** Satın alma kaydının `product_id`'si katalogdaki hangi ürün? Tanınmıyorsa null. İzin: `project_configuration:products:read`. */
async function matchProduct(rcProductId: string): Promise<IapProductId | null> {
  const ids = Object.keys(IAP_PRODUCTS) as IapProductId[];
  const direct = ids.find((p) => storeIdsFor(p).includes(rcProductId));
  if (direct) return direct;
  const storeId = await storeIdentifierOf(rcProductId);
  return (storeId && ids.find((p) => storeIdsFor(p).includes(storeId))) || null;
}

/**
 * İşlemi RevenueCat'te arar: `GET /v2/projects/{project}/purchases?store_purchase_identifier=<işlem>` (v2 gizli anahtar,
 * `customer_information:purchases:read`; ürün eşleme için ayrıca `project_configuration:products:read`).
 * Ortam: `REVENUECAT_API_KEY`, `REVENUECAT_PROJECT_ID`. İade edilmiş işlem `not_found` sayılır.
 */
export async function verifyWithRevenueCat(input: {
  userId: string;
  productId: IapProductId;
  transactionId: string;
  platform: IapPlatform;
}): Promise<VerifyResult> {
  const data = await rcGet<{ items?: RcPurchase[] }>(`/purchases?store_purchase_identifier=${encodeURIComponent(input.transactionId)}`, "purchase_search");
  const items = (data?.items ?? []).filter((p) => p.store_purchase_identifier === input.transactionId && p.status !== "refunded");
  if (items.length === 0) return { ok: false, reason: "not_found" };

  const mine = items.filter((p) => p.customer_id === input.userId);
  if (mine.length === 0) return { ok: false, reason: "user_mismatch" };
  const sameStore = mine.filter((p) => p.store === storeOf(input.platform));
  if (sameStore.length === 0) return { ok: false, reason: "store_mismatch" };
  for (const p of sameStore) {
    if (p.product_id && (await matchProduct(p.product_id)) === input.productId) return { ok: true, sandbox: p.environment === "sandbox" };
  }
  return { ok: false, reason: "product_mismatch" };
}

export interface OwnedPurchase {
  productId: IapProductId;
  transactionId: string;
  platform: IapPlatform;
  sandbox: boolean;
}

const MAX_PAGES = 10;

/**
 * Müşterinin (RevenueCat appUserID = Supabase kullanıcı kimliği) geçerli tek seferlik satın almaları, eskiden yeniye:
 * `GET /v2/projects/{project}/customers/{kullanıcı}/purchases`. Yalnızca `status: owned`, App Store / Play Store ve katalogdaki
 * ürünler döner. RevenueCat'in hiç görmediği müşteri (404) → boş liste.
 */
export async function listRevenueCatPurchases(userId: string): Promise<OwnedPurchase[]> {
  const found: Array<OwnedPurchase & { at: number }> = [];
  let after: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const query: string = `limit=100${after ? `&starting_after=${encodeURIComponent(after)}` : ""}`;
    const data: { items?: RcPurchase[]; next_page?: string | null } | null = await rcGet(
      `/customers/${encodeURIComponent(userId)}/purchases?${query}`,
      "customer_purchases",
    );
    const items = data?.items ?? [];
    for (const p of items) {
      if (p.status !== "owned" || !p.product_id || !p.store_purchase_identifier) continue;
      if (p.store !== "app_store" && p.store !== "play_store") continue;
      const productId = await matchProduct(p.product_id);
      if (!productId) continue;
      found.push({
        productId,
        transactionId: p.store_purchase_identifier,
        platform: p.store === "app_store" ? "ios" : "android",
        sandbox: p.environment === "sandbox",
        at: p.purchased_at ?? 0,
      });
    }
    after = items[items.length - 1]?.id ?? null;
    if (!data?.next_page || !after) break;
  }
  return found.sort((a, b) => a.at - b.at).map(({ productId, transactionId, platform, sandbox }) => ({ productId, transactionId, platform, sandbox }));
}
