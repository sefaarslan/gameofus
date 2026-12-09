import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { adNetworkAllowed, adUnitAllowed, verifySsvQuery } from "@/lib/admob-ssv";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text = (body: string, status: number) => new NextResponse(body, { status, headers: { "Content-Type": "text/plain" } });

/**
 * AdMob ödüllü reklam SSV geri çağrısı (kimliksiz; Google çağırır). İmza doğrulanır, reklam birimi izin listesinde olmalı
 * (`ADMOB_AD_UNITS`). Geçerli kayıt `ad_reward_verifications`'a yazılır; `coins/earn` (`AD_SSV_ENFORCE=true`) bunu tüketir.
 * Geçersiz imza/birim → 400; imza geçerli ama kullanıcı/refId yoksa (ör. konsoldaki doğrulama isteği) kayıt yazılmadan 200.
 * Anahtar ya da veritabanı hatasında 503 (Google yeniden dener).
 */
export async function GET(req: NextRequest) {
  const raw = new URL(req.url).search.replace(/^\?/, "");
  let check;
  try {
    check = await verifySsvQuery(raw);
  } catch {
    console.error("[ssv] doğrulama anahtarları alınamadı");
    return text("unavailable", 503);
  }
  if (!check.ok) return text(check.reason, 400);

  const p = check.payload;
  if (!adUnitAllowed(p.adUnit) || !adNetworkAllowed(p.adNetwork)) {
    console.error("[ssv] izinsiz reklam birimi/ağı");
    return text("ad unit not allowed", 400);
  }
  if (!p.transactionId || !p.userId || !UUID_RE.test(p.userId) || !p.customData || p.customData.length > 100) {
    return text("ok", 200);
  }

  const { error } = await createAdminClient()
    .from("ad_reward_verifications")
    .upsert(
      {
        transaction_id: p.transactionId,
        user_id: p.userId,
        ref_id: p.customData,
        ad_unit: p.adUnit!,
        ad_network: p.adNetwork,
        reward_amount: p.rewardAmount,
      },
      { onConflict: "transaction_id", ignoreDuplicates: true },
    );
  if (error) {
    // Kullanıcı yok (silinmiş hesap): yeniden denemenin anlamı yok
    if (error.code === "23503") return text("ok", 200);
    console.error("[ssv] kayıt yazılamadı", { code: error.code });
    return text("unavailable", 503);
  }
  return text("ok", 200);
}
