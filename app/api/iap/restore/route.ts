import { NextRequest } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { corsOptions } from "@/lib/cors";
import { apiError, apiOk } from "@/lib/api";
import { checkRateLimitWindow } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/server";
import { IapUnavailableError, isIapProductId, listRevenueCatPurchases, type OwnedPurchase } from "@/lib/iap";
import { applyPurchase } from "@/lib/iap-apply";

export function OPTIONS() {
  return corsOptions();
}

const LIMIT = { limit: 10, windowMs: 60_000 };

/** Yalnızca geliştirmede, `IAP_ALLOW_TEST_OVERRIDE=1` ile: satın alma listesi başlıktan okunur (entegrasyon testleri). */
function testPurchases(req: NextRequest): OwnedPurchase[] | "unavailable" | null {
  if (process.env.NODE_ENV === "production" || process.env.IAP_ALLOW_TEST_OVERRIDE !== "1") return null;
  const v = req.headers.get("x-iap-test-purchases");
  if (!v) return null;
  if (v === "unavailable") return "unavailable";
  return (JSON.parse(v) as OwnedPurchase[]).filter((p) => isIapProductId(p.productId));
}

/**
 * Satın alımları geri yükler. Bearer Supabase JWT, gövde `{}` (okunmaz: istemci hiçbir işlem bilgisi göndermez).
 * Kullanıcının RevenueCat'teki geçerli satın almaları listelenir ve her biri `iap_apply` ile uygulanır (idempotent).
 * Yanıt: `{ balance, tier, applied }`. Kurallar: docs/API_SPEC.md §10a "Satın almalar".
 */
export async function POST(req: NextRequest) {
  const user = await getAuthUser(req);
  if (!user) return apiError("UNAUTHORIZED", "Giriş gereklidir.", 401);
  if (!(await checkRateLimitWindow(`u:${user.id}`, "iap_restore", LIMIT))) {
    return apiError("RATE_LIMITED", "Çok fazla deneme. Biraz sonra tekrar dene.", 429);
  }

  let purchases: OwnedPurchase[];
  try {
    const t = testPurchases(req);
    if (t === "unavailable") throw new IapUnavailableError("upstream");
    purchases = t ?? (await listRevenueCatPurchases(user.id));
  } catch (e) {
    const kind = e instanceof IapUnavailableError ? e.kind : "unknown";
    console.error("[iap] geri yükleme yapılamadı", { kind }); // kişisel veri yok
    return apiError("IAP_UNAVAILABLE", "Satın almalar şu an geri yüklenemiyor. Lütfen biraz sonra tekrar dene.", 503);
  }

  // `applied`: yeni işlenen ya da silinmiş bir hesaptan bu hesaba taşınan işlem sayısı
  let applied = 0;
  for (const p of purchases) {
    const result = await applyPurchase(user.id, p);
    if ("error" in result) {
      if (result.error === "user_mismatch") continue; // başka (yaşayan) hesabın işlemi: atlanır
      return apiError("INTERNAL_ERROR", "Satın alma uygulanamadı.", 500);
    }
    if (result.row.applied || result.row.restored) applied++;
  }

  const { data, error } = await createAdminClient().from("users").select("room_credits, tier").eq("id", user.id).single();
  if (error || !data) return apiError("INTERNAL_ERROR", "Hesap okunamadı.", 500);
  return apiOk({ balance: data.room_credits, tier: data.tier, applied });
}
