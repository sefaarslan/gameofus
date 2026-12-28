// Satın alma + reklam doğrulaması entegrasyon testi (gerçek Supabase + çalışan sunucu). ÖNCE migration'lar uygulanmalı:
//   20260625000000_iap.sql ve 20260626000000_ad_ssv.sql
// Sunucu: IAP_ALLOW_TEST_OVERRIDE=1 npx next dev -p 3001     sonra: BASE=http://localhost:3001 node --no-warnings scripts/test-iap-api.mjs
// Mağazaya/RevenueCat'e GİTMEZ: doğrulama sonucu `x-iap-test` başlığıyla seçilir. Geçici kullanıcılar açar, sonunda siler.
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const env = Object.fromEntries(readFileSync(".env", "utf8").split("\n").filter((l) => l.includes("=") && !l.startsWith("#")).map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^"|"$/g, "")]; }));
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const BASE = process.env.BASE ?? "http://localhost:3001";
const stamp = Date.now();
let fails = 0;
const ok = (c, m) => { console.log((c ? "✔ " : "✗ ") + m); if (!c) fails++; };
const users = [];
const txs = [];

async function call(method, path, { jwt, body, verdict, purchases, raw } = {}) {
  const headers = { "Content-Type": "application/json", ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}), ...(verdict ? { "x-iap-test": verdict } : {}), ...(purchases ? { "x-iap-test-purchases": typeof purchases === "string" ? purchases : JSON.stringify(purchases) } : {}) };
  const r = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: raw ? null : await r.json().catch(() => null), text: raw ? await r.text() : null };
}
const mkUser = async (tag) => {
  const email = `test-iap-${tag}-${stamp}@example.com`, password = `Pw-${stamp}-${tag}!`;
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true }); if (error) throw error;
  const cl = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const { data: s } = await cl.auth.signInWithPassword({ email, password });
  const u = { id: data.user.id, jwt: s.session.access_token }; users.push(u); return u;
};
const me = async (u) => (await db.from("users").select("room_credits, tier").eq("id", u.id).single()).data;
const tx = (n) => { const t = `TEST-${stamp}-${n}`; txs.push(t); return t; };
const verify = (u, productId, transactionId, verdict = "valid", platform = "ios") =>
  call("POST", "/api/iap/verify", { jwt: u.jwt, verdict, body: { productId, transactionId, platform } });

try {
  const A = await mkUser("a"), B = await mkUser("b");
  const start = (await me(A)).room_credits;

  // ── Kimlik ve gövde ──────────────────────────────────────────────────────
  ok((await call("POST", "/api/iap/verify", { body: { productId: "tier_lite", transactionId: "x", platform: "ios" } })).status === 401, "JWT yok → 401");
  ok((await call("POST", "/api/iap/verify", { jwt: A.jwt, body: { productId: "tier_premium", transactionId: "x", platform: "ios" } })).json?.error?.code === "INVALID_PAYLOAD", "bilinmeyen ürün (premium dahil) → 400");
  ok((await call("POST", "/api/iap/verify", { jwt: A.jwt, body: { productId: "tier_lite", transactionId: "x", platform: "web" } })).json?.error?.code === "INVALID_PAYLOAD", "geçersiz platform → 400");

  // ── Doğrulama sonuçları ──────────────────────────────────────────────────
  let r = await verify(A, "tier_lite", tx(1), "not_found");
  ok(r.status === 403 && r.json?.error?.code === "PURCHASE_INVALID" && (await me(A)).tier === "free", "makbuz bulunamadı → 403 PURCHASE_INVALID, tier değişmez");
  r = await verify(A, "tier_lite", tx(2), "user_mismatch");
  ok(r.status === 409 && r.json?.error?.code === "PURCHASE_USER_MISMATCH", "başka hesabın makbuzu → 409");
  r = await verify(A, "tier_lite", tx(3), "unavailable");
  ok(r.status === 503 && r.json?.error?.code === "IAP_UNAVAILABLE", "RevenueCat erişilemiyor → 503 IAP_UNAVAILABLE");

  // ── Uygulama ─────────────────────────────────────────────────────────────
  const tLite = tx(10);
  r = await verify(A, "tier_lite", tLite);
  ok(r.status === 200 && r.json.applied === true && r.json.tier === "lite" && r.json.balance === start + 1000, "Bir fincan kahve: tier lite + 1000 hediye coin");
  r = await verify(A, "tier_lite", tLite);
  ok(r.status === 200 && r.json.applied === false && r.json.balance === start + 1000, "aynı işlem tekrar (restore): coin eklenmez");
  r = await verify(A, "coins_2500", tx(11), "sandbox", "android");
  ok(r.json?.applied === true && r.json.balance === start + 3500, "2500 coin paketi (Android, sandbox)");
  r = await verify(B, "tier_lite", tLite);
  ok(r.status === 409 && r.json?.error?.code === "PURCHASE_USER_MISMATCH" && (await me(B)).tier === "free", "aynı işlem başka hesapta → 409, tier verilmez");

  // ── Liste ────────────────────────────────────────────────────────────────
  r = await call("GET", "/api/users/purchases", { jwt: A.jwt });
  ok(r.status === 200 && Array.isArray(r.json) && r.json.length === 2, "GET /api/users/purchases: 2 kayıt (düz dizi)");
  const lite = r.json.find((p) => p.productId === "tier_lite");
  const pack = r.json.find((p) => p.productId === "coins_2500");
  ok(lite?.coins === 1000 && lite.tier === "lite" && lite.platform === "ios" && pack?.coins === 2500 && pack.sandbox === true && pack.platform === "android", "liste alanları");
  ok((await call("GET", "/api/users/purchases", { jwt: B.jwt })).json?.length === 0, "başka kullanıcının satın almaları görünmez");
  ok((await call("GET", "/api/users/purchases")).status === 401, "liste JWT'siz → 401");

  // ── Geri yükleme ucu ─────────────────────────────────────────────────────
  const restore = (u, purchases) => call("POST", "/api/iap/restore", { jwt: u.jwt, body: {}, purchases });
  const owned = (productId, transactionId) => ({ productId, transactionId, platform: "ios", sandbox: true });
  ok((await call("POST", "/api/iap/restore", { body: {} })).status === 401, "restore JWT'siz → 401");
  r = await restore(B, "unavailable");
  ok(r.status === 503 && r.json?.error?.code === "IAP_UNAVAILABLE", "restore: RevenueCat erişilemiyor → 503");
  const bStart = (await me(B)).room_credits;
  r = await restore(B, []);
  ok(r.status === 200 && r.json.applied === 0 && r.json.tier === "free" && r.json.balance === bStart, "restore: satın alma yok → applied 0");
  r = await restore(B, [owned("tier_lite", tLite)]);
  ok(r.status === 200 && r.json.applied === 0 && r.json.tier === "free", "restore: başka hesabın işlemi atlanır");
  const bList = [owned("tier_lite", tx(20)), owned("coins_1000", tx(21))];
  r = await restore(B, bList);
  ok(r.json?.applied === 2 && r.json.tier === "lite" && r.json.balance === bStart + 2000, "restore: işlenmemiş işlemler uygulanır (hediye + paket)");
  r = await restore(B, bList);
  ok(r.json?.applied === 0 && r.json.balance === bStart + 2000, "restore tekrar: coin eklenmez");

  // ── Hesap silinince geri yükleme ─────────────────────────────────────────
  const del = await call("DELETE", "/api/users/me", { jwt: A.jwt, body: { confirm: true } });
  ok(del.status === 200 && del.json?.deleted === true && del.json.appleRevoke === null, "hesap silindi (Apple kullanıcısı değil: appleRevoke null)");
  const C = await mkUser("c");
  const cStart = (await me(C)).room_credits;
  r = await verify(C, "tier_lite", tLite);
  ok(r.status === 200 && r.json.applied === false && r.json.restored === true && r.json.tier === "lite" && r.json.balance === cStart, "silinmiş hesabın paketi yeni hesaba geri yüklenir, coin VERİLMEZ");
  r = await verify(C, "coins_2500", `TEST-${stamp}-11`);
  ok(r.json?.applied === false && r.json.balance === cStart, "silinmiş hesabın coin paketi tekrar kullanılamaz");

  // ── Reklam SSV ucu (imza) ────────────────────────────────────────────────
  r = await call("GET", "/api/ads/ssv?ad_unit=1&user_id=x", { raw: true });
  ok(r.status === 400, "imzasız SSV çağrısı → 400");
} catch (e) {
  ok(false, "hata: " + e.message);
} finally {
  for (const u of users) {
    try { await db.rpc("delete_user_account", { p_user: u.id }); } catch { /* zaten silinmiş olabilir */ }
    try { await db.auth.admin.deleteUser(u.id); } catch { /* zaten silinmiş olabilir */ }
    await db.from("rate_limits").delete().eq("key", `u:${u.id}`);
  }
  // Test satın alma kayıtları (normalde yasal süre saklanır; test olduğu için silinir)
  await db.from("purchases").delete().in("provider_transaction_id", txs);
  console.log(fails ? `\n${fails} test BAŞARISIZ` : "\nTüm testler geçti");
  process.exit(fails ? 1 : 0);
}
