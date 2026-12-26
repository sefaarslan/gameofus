import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { decideSsv, verifySsvQuery } from "@/lib/admob-ssv";

const text = (body: string, status: number) => new NextResponse(body, { status, headers: { "Content-Type": "text/plain" } });
/** Günlüğe yazılacak, istemci kaynaklı kısa değerler (satır sonu/uzunluk temizlenir) */
const short = (v: string | null) => (v ?? "").replace(/[^\w./:-]/g, "?").slice(0, 80);

/**
 * AdMob ödüllü reklam SSV geri çağrısı (kimliksiz; Google çağırır). İmza doğrulanır, reklam birimi izin listesinde olmalı
 * (`ADMOB_AD_UNITS`). Geçerli kayıt `ad_reward_verifications`'a yazılır; `coins/earn` (`AD_SSV_ENFORCE=true`) bunu tüketir.
 * Geçersiz imza → 400. İmza geçerli ama kullanıcı/işlem/refId yoksa ya da geçersizse (ör. AdMob konsolundaki doğrulama isteği) kayıt
 * yazılmadan 200 (bu kontrol birim/ağ kontrolünden ÖNCEDİR); kayıt yazılacak istekte izinsiz birim/ağ → 400. Her 400'ün nedeni loglanır.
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
  if (!check.ok) {
    // Neden: malformed (imza/key_id yok) | unknown_key | bad_signature. Kullanıcı, custom_data ve imza LOGLANMAZ; key_id bir sır değildir.
    console.error("[ssv] 400", { reason: check.reason, key_id: short(new URLSearchParams(raw).get("key_id")) });
    return text(check.reason, 400);
  }

  const p = check.payload;
  const decision = decideSsv(p);
  if (decision.action === "ignore") return text("ok", 200);
  if (decision.action === "reject") {
    console.error("[ssv] 400", { reason: decision.reason, ad_unit: short(p.adUnit), ad_network: short(p.adNetwork) });
    return text("ad unit not allowed", 400);
  }

  const { error } = await createAdminClient()
    .from("ad_reward_verifications")
    .upsert(
      {
        transaction_id: p.transactionId!,
        user_id: p.userId!,
        ref_id: p.customData!,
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
