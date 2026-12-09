import { NextRequest } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { corsOptions } from "@/lib/cors";
import { apiError, apiOkEtag } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/server";

export function OPTIONS() {
  return corsOptions();
}

/**
 * Mobil: kullanıcının satın almaları (en yeni önce). Bearer Supabase JWT. Yanıt düz dizidir; ETag/`If-None-Match` desteklenir.
 * Coin ve tier'ın kaynağı `GET /api/users/me`'dir; bu liste yalnızca geçmiş/destek içindir.
 */
export async function GET(req: NextRequest) {
  const user = await getAuthUser(req);
  if (!user) return apiError("UNAUTHORIZED", "Giriş gereklidir.", 401);
  const { data, error } = await createAdminClient()
    .from("purchases")
    .select("product_id, product_type, provider, provider_transaction_id, coins_granted, tier_granted, status, sandbox, restored_at, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) return apiError("INTERNAL_ERROR", "Satın almalar okunamadı.", 500);
  return apiOkEtag(
    req,
    (data ?? []).map((p) => ({
      productId: p.product_id,
      kind: p.product_type,
      platform: p.provider === "app_store" ? "ios" : "android",
      transactionId: p.provider_transaction_id,
      coins: p.coins_granted,
      tier: p.tier_granted,
      status: p.status,
      sandbox: p.sandbox,
      restoredAt: p.restored_at,
      createdAt: p.created_at,
    })),
  );
}
