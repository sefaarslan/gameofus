import { NextRequest } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { corsOptions } from "@/lib/cors";
import { apiError, apiOk } from "@/lib/api";
import { checkRateLimitWindow } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/server";
import { IAP_PRODUCTS, IapUnavailableError, isIapProductId, storeOf, verifyWithRevenueCat, type IapPlatform, type VerifyResult } from "@/lib/iap";

export function OPTIONS() {
  return corsOptions();
}

const LIMIT = { limit: 20, windowMs: 60_000 };

/** Yalnızca geliştirmede, açıkça izin verilirse (`IAP_ALLOW_TEST_OVERRIDE=1`) doğrulama sonucu başlıkla seçilir (entegrasyon testleri). */
function testVerdict(req: NextRequest): VerifyResult | "unavailable" | null {
  if (process.env.NODE_ENV === "production" || process.env.IAP_ALLOW_TEST_OVERRIDE !== "1") return null;
  const v = req.headers.get("x-iap-test");
  if (v === "valid" || v === "sandbox") return { ok: true, sandbox: v === "sandbox" };
  if (v === "not_found" || v === "user_mismatch" || v === "product_mismatch" || v === "store_mismatch") return { ok: false, reason: v };
  if (v === "unavailable") return "unavailable";
  return null;
}

/**
 * Mobil satın almayı doğrular ve uygular. Bearer Supabase JWT. Gövde: `{ productId, transactionId, platform: "ios" | "android" }`.
 * Yanıt: `{ balance, tier, applied, restored }`. `applied:false` = bu işlem daha önce işlenmişti (coin eklenmedi; tier ürünü tier'ı
 * geri yükler). Kurallar ve hata kodları: docs/API_SPEC.md §10a "IAP".
 */
export async function POST(req: NextRequest) {
  const user = await getAuthUser(req);
  if (!user) return apiError("UNAUTHORIZED", "Giriş gereklidir.", 401);
  if (!(await checkRateLimitWindow(`u:${user.id}`, "iap_verify", LIMIT))) {
    return apiError("RATE_LIMITED", "Çok fazla deneme. Biraz sonra tekrar dene.", 429);
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return apiError("INVALID_PAYLOAD", "Geçersiz istek gövdesi.");
  }
  const { productId, transactionId, platform } = body;
  if (!isIapProductId(productId)) return apiError("INVALID_PAYLOAD", "Geçersiz ürün.");
  if (typeof transactionId !== "string" || !/^[\w.:-]{1,200}$/.test(transactionId)) return apiError("INVALID_PAYLOAD", "Geçersiz işlem kimliği.");
  if (platform !== "ios" && platform !== "android") return apiError("INVALID_PAYLOAD", "Geçersiz platform.");

  // 1) Mağaza işlemini doğrula (RevenueCat)
  let verdict: VerifyResult;
  try {
    const t = testVerdict(req);
    if (t === "unavailable") throw new IapUnavailableError("upstream");
    verdict = t ?? (await verifyWithRevenueCat({ userId: user.id, productId, transactionId, platform: platform as IapPlatform }));
  } catch (e) {
    const kind = e instanceof IapUnavailableError ? e.kind : "unknown";
    console.error("[iap] doğrulama yapılamadı", { kind }); // kişisel veri yok
    return apiError("IAP_UNAVAILABLE", "Satın alma şu an doğrulanamıyor. Lütfen biraz sonra tekrar dene.", 503);
  }
  if (!verdict.ok) {
    if (verdict.reason === "user_mismatch") return apiError("PURCHASE_USER_MISMATCH", "Bu satın alma başka bir hesaba ait.", 409);
    return apiError("PURCHASE_INVALID", "Satın alma doğrulanamadı.", 403, { reason: verdict.reason });
  }

  // 2) Uygula (atomik + idempotent)
  const product = IAP_PRODUCTS[productId];
  const { data, error } = await createAdminClient().rpc("iap_apply", {
    p_user: user.id,
    p_product: productId,
    p_kind: product.kind,
    p_tier: product.tier ?? null,
    p_coins: product.coins,
    p_provider: storeOf(platform as IapPlatform),
    p_tx: transactionId,
    p_sandbox: verdict.sandbox,
  });
  if (error) {
    if (error.message.includes("PURCHASE_USER_MISMATCH")) return apiError("PURCHASE_USER_MISMATCH", "Bu satın alma başka bir hesaba ait.", 409);
    console.error("[iap] uygulanamadı", { code: error.code });
    return apiError("INTERNAL_ERROR", "Satın alma uygulanamadı.", 500);
  }
  const row = (data as Array<{ balance: number; tier: string; applied: boolean; restored: boolean }> | null)?.[0];
  if (!row) return apiError("INTERNAL_ERROR", "Satın alma uygulanamadı.", 500);
  return apiOk({ balance: row.balance, tier: row.tier, applied: row.applied, restored: row.restored });
}
