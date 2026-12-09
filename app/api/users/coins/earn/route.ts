import { NextRequest } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { COIN_REWARDS, CoinError, applyCoins, dailyEarnStatus, type EarnReason } from "@/lib/coins";
import { corsOptions } from "@/lib/cors";
import { apiError, apiOk, type ApiErrorCode } from "@/lib/api";
import { ssvEnforced } from "@/lib/admob-ssv";
import { createAdminClient } from "@/lib/supabase/server";

export function OPTIONS() {
  return corsOptions();
}

const LIMIT_ERRORS: Record<EarnReason, { code: ApiErrorCode; message: string }> = {
  ad_reward: { code: "AD_LIMIT_REACHED", message: "Günlük reklam ödülü sınırına ulaşıldı." },
  story_share: { code: "STORY_LIMIT_REACHED", message: "Günlük story ödülü sınırına ulaşıldı." },
};

const isEarnReason = (v: unknown): v is EarnReason => typeof v === "string" && v in LIMIT_ERRORS;

/**
 * Coin kazanma: reklam ödülü (+20, günde 3) ve story paylaşımı (+25, günde 1; paylaşım doğrulanmaz, yalnızca günlük sınır korur).
 * Kayıt bonusu (+500) Auth trigger'ıyla, solo ödülü (+25) solo `complete` içinde, satın alma `iap/verify` ile verilir; bu endpoint onları vermez.
 * Reklam ödülü: `AD_SSV_ENFORCE=true` iken coin yalnızca AdMob SSV ile doğrulanmış izleme için verilir (`GET /api/ads/ssv`); doğrulama
 * henüz gelmediyse `409 AD_NOT_VERIFIED` (mobil aynı refId ile kısa aralıklarla yeniden dener). Kapalıyken eski davranış (günlük sınır).
 */
export async function POST(req: NextRequest) {
  const user = await getAuthUser(req);
  if (!user) return apiError("UNAUTHORIZED", "Giriş gereklidir.", 401);

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return apiError("INVALID_PAYLOAD", "Geçersiz istek gövdesi.");
  }
  const { reason, refId } = body;
  if (!isEarnReason(reason)) return apiError("INVALID_PAYLOAD", "Geçersiz neden.");
  if (typeof refId !== "string" || refId.length === 0 || refId.length > 100) {
    return apiError("INVALID_PAYLOAD", "refId gereklidir.");
  }

  // Günlük sınır: son 24 saatte aynı nedenle verilen ödül sayısı
  if ((await dailyEarnStatus(user.id))[reason].remaining === 0) {
    return apiError(LIMIT_ERRORS[reason].code, LIMIT_ERRORS[reason].message, 429);
  }

  try {
    // Reklam ödülü: AdMob SSV zorunluysa (AD_SSV_ENFORCE=true) coin, Google'ın doğruladığı izlemeyi tüketerek ATOMİK verilir
    if (reason === "ad_reward" && ssvEnforced()) {
      const { data, error } = await createAdminClient().rpc("consume_ad_reward", { p_user: user.id, p_ref: refId, p_amount: COIN_REWARDS.ad_reward });
      if (error) {
        if (error.message.includes("AD_NOT_VERIFIED")) {
          return apiError("AD_NOT_VERIFIED", "Reklam izlemesi henüz doğrulanmadı. Birkaç saniye sonra tekrar dene.", 409);
        }
        throw error;
      }
      const row = (data as Array<{ balance: number; applied: boolean }> | null)?.[0];
      if (!row) throw new Error("consume_ad_reward boş döndü");
      return apiOk({ balance: row.balance, applied: row.applied, earned: row.applied ? COIN_REWARDS.ad_reward : 0, daily: (await dailyEarnStatus(user.id))[reason] });
    }
    const { balance, applied } = await applyCoins(user.id, COIN_REWARDS[reason], reason, refId);
    return apiOk({ balance, applied, earned: applied ? COIN_REWARDS[reason] : 0, daily: (await dailyEarnStatus(user.id))[reason] });
  } catch (e) {
    if (e instanceof CoinError && e.code === "USER_NOT_FOUND") return apiError("INTERNAL_ERROR", "Kullanıcı kaydı bulunamadı.", 500);
    return apiError("INTERNAL_ERROR", "Coin eklenemedi.", 500);
  }
}
