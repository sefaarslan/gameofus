// Mağaza çıkışı birim testleri (ağ ve veritabanı yok; fetch taklit edilir): node --no-warnings scripts/test-store-launch.mjs
// Kapsam: Apple yetki iptali (ES256 istemci sırrı + akış), AdMob SSV imza doğrulaması, RevenueCat satın alma doğrulaması.
import { generateKeyPairSync, sign, verify, createPublicKey } from "node:crypto";
import { appleClientSecret, appleConfig, revokeAppleAuthorization } from "../lib/apple.ts";
import { adNetworkAllowed, adUnitAllowed, decideSsv, resetSsvKeyCache, verifySsvQuery, VERIFIER_KEYS_URL } from "../lib/admob-ssv.ts";
import { IAP_PRODUCTS, IapUnavailableError, listRevenueCatPurchases, storeIdsFor, verifyWithRevenueCat } from "../lib/iap.ts";

let fails = 0;
const ok = (c, m) => { console.log((c ? "✔ " : "✗ ") + m); if (!c) fails++; };
const rejects = async (fn, pred) => { try { await fn(); return false; } catch (e) { return pred(e); } };
const realFetch = globalThis.fetch;
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });

// ── Apple ────────────────────────────────────────────────────────────────────
const apple = generateKeyPairSync("ec", { namedCurve: "P-256" });
ok(appleConfig() === null, "Apple ortam değişkenleri yoksa yapılandırma yok");
ok((await revokeAppleAuthorization("x".repeat(40))) === "not_configured", "yapılandırma yoksa: not_configured");
Object.assign(process.env, {
  APPLE_TEAM_ID: "TEAM123456",
  APPLE_KEY_ID: "KEY1234567",
  APPLE_CLIENT_ID: "app.gameofus",
  APPLE_PRIVATE_KEY: apple.privateKey.export({ type: "pkcs8", format: "pem" }).replace(/\n/g, "\\n"),
});
// Ortam değişkeni panellerinde .p8 farklı biçimlerde girilebilir: hepsi aynı imzayı üretebilmeli
{
  const pem = apple.privateKey.export({ type: "pkcs8", format: "pem" });
  const forms = {
    "gerçek satır sonları": pem,
    "\\n yazıları": pem.replace(/\n/g, "\\n"),
    "tek satır, boşlukla": pem.trim().replace(/\n/g, " "),
    "tırnaklı": `"${pem.replace(/\n/g, "\\n")}"`,
  };
  for (const [name, value] of Object.entries(forms)) {
    process.env.APPLE_PRIVATE_KEY = value;
    let good = false;
    try {
      const [hh, pp, ss] = appleClientSecret(appleConfig(), 1_800_000_000).split(".");
      good = verify("sha256", Buffer.from(`${hh}.${pp}`), { key: apple.publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(ss, "base64url"));
    } catch {
      good = false;
    }
    ok(good, `APPLE_PRIVATE_KEY biçimi okunur: ${name}`);
  }
  process.env.APPLE_PRIVATE_KEY = pem.replace(/\n/g, "\\n");
}
const jwt = appleClientSecret(appleConfig(), 1_800_000_000);
const [h, p, s] = jwt.split(".");
const header = JSON.parse(Buffer.from(h, "base64url"));
const claims = JSON.parse(Buffer.from(p, "base64url"));
ok(header.alg === "ES256" && header.kid === "KEY1234567", "istemci sırrı başlığı: ES256 + kid");
ok(claims.iss === "TEAM123456" && claims.sub === "app.gameofus" && claims.aud === "https://appleid.apple.com" && claims.exp - claims.iat === 300, "istemci sırrı alanları");
ok(verify("sha256", Buffer.from(`${h}.${p}`), { key: apple.publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(s, "base64url")), "imza Apple anahtarıyla doğrulanıyor (\\n kaçışlı .p8 da okunur)");

let calls = [];
globalThis.fetch = async (url, init) => {
  calls.push({ url: String(url), body: Object.fromEntries(new URLSearchParams(String(init.body))) });
  return String(url).endsWith("/auth/token") ? json({ refresh_token: "rt-1", access_token: "at-1" }) : new Response("", { status: 200 });
};
ok((await revokeAppleAuthorization("c".repeat(40))) === "revoked", "kod → belirteç → iptal: revoked");
ok(calls.length === 2 && calls[0].body.grant_type === "authorization_code" && calls[0].body.code === "c".repeat(40), "önce kod belirtece çevrilir");
ok(calls[1].url.endsWith("/auth/revoke") && calls[1].body.token === "rt-1" && calls[1].body.token_type_hint === "refresh_token" && calls[1].body.client_id === "app.gameofus", "sonra yenileme belirteci iptal edilir");
ok((await revokeAppleAuthorization(undefined)) === "no_code" && (await revokeAppleAuthorization("kısa")) === "no_code", "kod yoksa/geçersizse: no_code (silme yine sürer)");
globalThis.fetch = async () => new Response("bad", { status: 400 });
ok((await revokeAppleAuthorization("c".repeat(40))) === "failed", "Apple hatası: failed (hata fırlatmaz)");
globalThis.fetch = async () => { throw new Error("ağ yok"); };
ok((await revokeAppleAuthorization("c".repeat(40))) === "failed", "ağ hatası: failed");

// ── AdMob SSV ─────────────────────────────────────────────────────────────────
const google = generateKeyPairSync("ec", { namedCurve: "P-256" });
const pem = google.publicKey.export({ type: "spki", format: "pem" });
let keyFetches = 0;
let keysJson = { keys: [{ keyId: 3335741209, pem, base64: "" }] };
globalThis.fetch = async (url) => {
  if (String(url) === VERIFIER_KEYS_URL) { keyFetches++; return json(keysJson); }
  throw new Error("beklenmeyen istek " + url);
};
const signQuery = (q, key = google.privateKey, keyId = 3335741209) => {
  const sig = sign("sha256", Buffer.from(q), { key, dsaEncoding: "der" }).toString("base64url");
  return `${q}&signature=${sig}&key_id=${keyId}`;
};
const base = "ad_network=5450213213286189855&ad_unit=1234567890&custom_data=ref-abc&reward_amount=1&reward_item=coin&timestamp=1700000000000&transaction_id=tx123&user_id=11111111-1111-1111-1111-111111111111";
resetSsvKeyCache();
let r = await verifySsvQuery(signQuery(base));
ok(r.ok && r.payload.customData === "ref-abc" && r.payload.userId === "11111111-1111-1111-1111-111111111111" && r.payload.transactionId === "tx123" && r.payload.adUnit === "1234567890", "geçerli imza: alanlar okunur");
r = await verifySsvQuery(signQuery(base).replace("custom_data=ref-abc", "custom_data=ref-xyz"));
ok(!r.ok && r.reason === "bad_signature", "değiştirilmiş sorgu reddedilir");
r = await verifySsvQuery(signQuery(base, generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey));
ok(!r.ok && r.reason === "bad_signature", "başka anahtarla imza reddedilir");
ok((await verifySsvQuery(base)).ok === false, "imzasız sorgu reddedilir (malformed)");
const before = keyFetches;
r = await verifySsvQuery(signQuery(base, google.privateKey, 999));
ok(!r.ok && r.reason === "unknown_key" && keyFetches === before + 1, "bilinmeyen key_id: anahtarlar bir kez yenilenir, sonra reddedilir");
const rotated = generateKeyPairSync("ec", { namedCurve: "P-256" });
keysJson = { keys: [...keysJson.keys, { keyId: 42, pem: rotated.publicKey.export({ type: "spki", format: "pem" }) }] };
r = await verifySsvQuery(signQuery(base, rotated.privateKey, 42));
ok(r.ok, "yeni eklenen Google anahtarı yenilemeyle bulunur");
process.env.ADMOB_AD_UNITS = "ca-app-pub-1111111111111111/1234567890, 999";
ok(adUnitAllowed("1234567890") && adUnitAllowed("999") && !adUnitAllowed("555") && !adUnitAllowed(null), "reklam birimi izin listesi (tam kimlik ya da son kısım)");
delete process.env.ADMOB_AD_UNITS;
ok(!adUnitAllowed("1234567890"), "liste tanımlı değilse hiçbir birim kabul edilmez");
ok(adNetworkAllowed("x") && adNetworkAllowed(null), "ağ listesi boşsa ağ denetlenmez");
process.env.ADMOB_AD_NETWORKS = "5450213213286189855";
ok(adNetworkAllowed("5450213213286189855") && !adNetworkAllowed("1"), "ağ izin listesi");
delete process.env.ADMOB_AD_NETWORKS;

// Geri çağrı kararı (decideSsv): önce "ödül kaydı mı?", sonra birim/ağ izni
{
  const U = "11111111-1111-1111-1111-111111111111";
  const full = { adNetwork: "5450213213286189855", adUnit: "1116316980", customData: "ref-abc", rewardAmount: 20, transactionId: "tx1", userId: U };
  process.env.ADMOB_AD_UNITS = "ca-app-pub-4753855479328158/1116316980";
  // AdMob konsolunun doğrulama isteği: örnek reklam birimi, kullanıcı/custom_data yok → 200, hiçbir şey yazılmaz (birim izinsiz olsa bile)
  const consolePing = { adNetwork: "5450213213286189855", adUnit: "1234567890", customData: null, rewardAmount: 5, transactionId: "123456789", userId: null };
  ok(decideSsv(consolePing).action === "ignore", "konsol doğrulama isteği (izinsiz birim, kullanıcı yok): yok sayılır, 400 değil");
  ok(decideSsv({ ...full, userId: "kullanici" }).action === "ignore", "geçersiz userId: yazmadan yok sayılır");
  ok(decideSsv({ ...full, customData: null }).action === "ignore" && decideSsv({ ...full, customData: "x".repeat(101) }).action === "ignore", "custom_data yok/çok uzun: yok sayılır");
  ok(decideSsv({ ...full, transactionId: null }).action === "ignore", "transaction_id yok: yok sayılır");
  ok(decideSsv(full).action === "record", "tam istek + izinli birim (kısa kimlik tam kimlikle eşleşir): kayıt yazılır");
  const bad = decideSsv({ ...full, adUnit: "555" });
  ok(bad.action === "reject" && bad.reason === "ad_unit_not_allowed", "kayıt yazılacak istekte izinsiz birim: 400 (nedeni ad_unit_not_allowed)");
  process.env.ADMOB_AD_NETWORKS = "5450213213286189855";
  const badNet = decideSsv({ ...full, adNetwork: "1" });
  ok(badNet.action === "reject" && badNet.reason === "ad_network_not_allowed" && decideSsv(full).action === "record", "izinsiz ağ: 400 (ad_network_not_allowed); izinli ağ: kayıt");
  delete process.env.ADMOB_AD_NETWORKS;
  delete process.env.ADMOB_AD_UNITS;
  ok(decideSsv(full).action === "reject", "ADMOB_AD_UNITS tanımlı değilse kayıt yazılacak istek reddedilir");
}

// ── RevenueCat (IAP) ─────────────────────────────────────────────────────────
const U = "11111111-1111-1111-1111-111111111111";
const input = { userId: U, productId: "tier_lite", transactionId: "1000000123", platform: "ios" };
ok(!("premium" in Object.fromEntries(Object.values(IAP_PRODUCTS).map((p) => [p.tier, 1]))), "hiçbir ürün premium tier'a ulaşmaz");
ok(IAP_PRODUCTS.tier_lite.coins === 1000 && IAP_PRODUCTS.coins_1000.coins === 1000 && IAP_PRODUCTS.coins_2500.coins === 2500, "ürün kataloğu (mobil ile aynı)");
ok(await rejects(() => verifyWithRevenueCat(input), (e) => e instanceof IapUnavailableError && e.kind === "not_configured"), "anahtar yoksa: not_configured");
process.env.REVENUECAT_API_KEY = "sk_test";
process.env.REVENUECAT_PROJECT_ID = "proj1";
let rcItems = [];
let rcStatus = 200;
let rcUrl = "";
globalThis.fetch = async (url, init) => { rcUrl = String(url); ok(init.headers.Authorization === "Bearer sk_test", "RevenueCat isteği gizli anahtarla"); return rcStatus === 200 ? json({ items: rcItems }) : new Response("x", { status: rcStatus }); };
const item = (over = {}) => ({ customer_id: U, product_id: "gameofus.tier.lite", store: "app_store", store_purchase_identifier: "1000000123", environment: "production", ...over });
rcItems = [item()];
r = await verifyWithRevenueCat(input);
ok(r.ok && r.sandbox === false && rcUrl.includes("/v2/projects/proj1/purchases?store_purchase_identifier=1000000123"), "eşleşen işlem: geçerli");
rcItems = [item({ environment: "sandbox" })];
ok((await verifyWithRevenueCat(input)).sandbox === true, "sandbox işaretlenir");
rcItems = [item({ customer_id: "baska" })];
ok((await verifyWithRevenueCat(input)).reason === "user_mismatch", "başka müşterinin işlemi: user_mismatch");
rcItems = [item({ store: "play_store" })];
ok((await verifyWithRevenueCat(input)).reason === "store_mismatch", "farklı mağaza: store_mismatch");
rcItems = [item({ product_id: "gameofus.coins.1000" })];
ok((await verifyWithRevenueCat(input)).reason === "product_mismatch", "başka ürün: product_mismatch (coin paketi tier olarak geçemez)");
rcItems = [item({ store_purchase_identifier: "999" })];
ok((await verifyWithRevenueCat(input)).reason === "not_found", "işlem kimliği eşleşmezse: not_found");
rcItems = [];
ok((await verifyWithRevenueCat(input)).reason === "not_found", "boş sonuç: not_found");
rcItems = [item({ product_id: "prodAbc" })];
process.env.IAP_STORE_PRODUCT_IDS = JSON.stringify({ tier_lite: "prodAbc" });
ok(storeIdsFor("tier_lite").includes("prodAbc") && (await verifyWithRevenueCat(input)).ok, "RevenueCat ürün kimliği ortam değişkeniyle eşlenebilir");
delete process.env.IAP_STORE_PRODUCT_IDS;
rcStatus = 500;
ok(await rejects(() => verifyWithRevenueCat(input), (e) => e instanceof IapUnavailableError && e.kind === "upstream"), "RevenueCat hatası: upstream (503)");
rcStatus = 404;
ok((await verifyWithRevenueCat(input)).reason === "not_found", "404: not_found");


// product_id RevenueCat'in kendi kimliği (prod…): ürün ucundan store_identifier okunur
rcStatus = 200;
const products = { prodLite: "gameofus.tier.lite", prodPack: "gameofus.coins.2500", prodOther: "baska.urun" };
let productCalls = 0;
globalThis.fetch = async (url) => {
  const m = String(url).match(/\/products\/(\w+)/);
  if (m) { productCalls++; return json({ store_identifier: products[m[1]] }); }
  return json({ items: rcItems });
};
rcItems = [item({ product_id: "prodLite" })];
ok((await verifyWithRevenueCat(input)).ok, "RevenueCat ürün kimliği mağaza kimliğine çözülür");
await verifyWithRevenueCat(input);
ok(productCalls === 1, "ürün çözümlemesi önbelleklenir");
rcItems = [item({ status: "refunded" })];
ok((await verifyWithRevenueCat(input)).reason === "not_found", "iade edilmiş işlem doğrulanmaz");

// ── Geri yükleme listesi ─────────────────────────────────────────────────────
const urls = [];
const owned = (id, over) => item({ id, status: "owned", store_purchase_identifier: "tx" + id, product_id: "prodLite", ...over });
const pages = [
  { items: [owned("1", { purchased_at: 2 }), owned("2", { status: "refunded" }), owned("3", { store: "stripe" })], next_page: "/next" },
  { items: [owned("4", { product_id: "prodPack", store: "play_store", environment: "sandbox", purchased_at: 1 }), owned("5", { product_id: "prodOther" })], next_page: null },
];
globalThis.fetch = async (url) => {
  const u = String(url);
  const m = u.match(/\/products\/(\w+)/);
  if (m) return json({ store_identifier: products[m[1]] });
  urls.push(u);
  return json(pages[urls.length - 1]);
};
const list = await listRevenueCatPurchases(U);
ok(urls[0].includes(`/v2/projects/proj1/customers/${U}/purchases?limit=100`) && urls[1].includes("starting_after=3"), "müşteri listesi sayfalanır");
ok(list.length === 2 && list[0].productId === "coins_2500" && list[0].platform === "android" && list[0].sandbox && list[1].productId === "tier_lite" && list[1].transactionId === "tx1",
  "yalnızca owned + mağaza + katalog ürünleri, eskiden yeniye (iade/stripe/yabancı ürün atlanır)");
globalThis.fetch = async () => new Response("x", { status: 404 });
ok((await listRevenueCatPurchases(U)).length === 0, "bilinmeyen müşteri: boş liste");
globalThis.fetch = async () => new Response("x", { status: 403 });
ok(await rejects(() => listRevenueCatPurchases(U), (e) => e instanceof IapUnavailableError && e.kind === "upstream"), "izin eksik (403): upstream (503)");

globalThis.fetch = realFetch;
void createPublicKey;
console.log(fails ? `\n${fails} test BAŞARISIZ` : "\nTüm testler geçti");
process.exit(fails ? 1 : 0);
