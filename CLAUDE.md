# CLAUDE.md — Game of Us

Bu dosya, Claude Code'un (ve diğer AI ajanlarının) bu projede çalışırken uyması gereken
kuralları, mimari kararları ve konvansiyonları tanımlar. Kod yazmadan önce bu dosyadaki
kuralların tamamı geçerli kabul edilir. Çelişki olduğunda PRD esas alınır; PRD'de net olmayan
bir teknik karar varsa buradaki yaklaşım uygulanır.

---

## 1. Ürün Özeti

**Game of Us**, iki kişinin (arkadaşlar, sevgililer ya da evli çiftler) birbirini daha iyi
tanıması için tasarlanmış link bazlı bir oyundur; web'de (`https://gameofus.app`) ve mobil
uygulamada (ayrı repo `gameofus-mobile`, aynı backend) oynanır. Oyuncular bir oda oluşturur, linki
karşı tarafa gönderir; her iki taraf da tek bir turda hem kendi cevabını verir hem diğerinin
cevabını tahmin eder. İki taraf da turunu tamamlayınca sonuçlar açılır.

> **Terminoloji:** Bu dosyada "partner", oyundaki *karşı oyuncu* anlamındadır. Arayüzde bu kelime
> odanın ilişki türüne göre uyarlanır (Kanka / Sevgili / Evli — bkz. aşağıdaki ilke).

Temel oyun döngüsü: **cevapla → tahmin et → sonucu birlikte gör**.

Bu ürün bir dating app, chat app veya eşleşme uygulaması **değildir**. Amaç iki kişi arasında
daha iyi konuşmalar başlatmak ve birbirini tahmin etme deneyimini oyunlaştırmaktır.

### Önemli ürün ilkeleri (koda yansıması gerekenler)
- Ücretsiz oyun **tamamen anonimdir**, login gerektirmez.
- Login yalnızca ödeme/premium akışında zorunludur; Supabase Auth Faz 1'de kurulur, aktif ödeme Faz 2'dedir.
- Link paylaşımı ana büyüme döngüsüdür; akış mümkün olduğunca kısa ve az tıklamalı olmalı.
- Sonuç ekranı yargılayıcı olmamalı; "mükemmel eşleşme" değil "birbirinizi ne kadar iyi
  okudunuz?" mesajı verir.
- Mobil öncelikli, masaüstü destekli responsive tasarım.
- **Üç dil: TR / EN / ES** — hem arayüz hem soru içeriği. Dil seçimi: önce `NEXT_LOCALE` cookie'si
  (kullanıcının önceki tercihi), yoksa `Accept-Language`, desteklenmiyorsa `en` (next-intl middleware,
  `proxy.ts`). Tek doğruluk kaynağı middleware'dir; kök sayfada ayrı bir yönlendirme kodu yoktur.
- **İlişki türü (oda oluştururken zorunlu):** `friend` (Kanka), `dating` (Sevgili), `partner`
  (Evli). Slug'lar teknik değerdir (`rooms.relationship_type`); görünen isimler yalnızca
  çeviri dosyalarındadır. Kategoriler `categories.relationship_types` ile türe göre filtrelenir ve
  sunucu, seçilen kategorinin türe uygunluğunu doğrular. Alan geriye dönük uyum için opsiyoneldir
  (eski mobil build'ler/odalar `null` gönderir → genel "partner" dili).
- **Kanka kuralı (kritik):** `friend` türüne açık hiçbir kategorideki (ortak kategoriler dahil)
  hiçbir soru ya da seçenek **romantik çağrışım taşımaz**. Ortak kategoriler (İletişim, Yaşam Tarzı,
  Değerler) tür-bağımsız yazılır ("bir ilişkide", "partnerin" gibi ifadeler yok). Bu kural
  `scripts/check-questions.mjs` ile üç dilde otomatik denetlenir; soru eklerken/değiştirirken çalıştır.
- **Arayüzde "partner" kelimesi sabit yazılmaz.** Karşı oyuncuya atıf içeren her metin
  `rel` parametresiyle ICU `select` kullanır (`relKey()` — `lib/relationship.ts`); bkz. `messages/*.json`
  içindeki `{rel, select, friend {…} dating {…} partner {…} other {…}}` kalıpları. Landing metinleri
  oda bağlamı olmadığı için sabit kalır.
- **Geri bildirim anketi webden kaldırıldı** (2026-11-28; "Oyunu nasıl buldun?" kartı ve çıkış istemi, iki kişilik ve solo sonuç ekranlarında).
  Geri eklenmez. `POST /api/feedback`, `feedback` tablosu ve metrik görünümleri duruyor (eski veri ve API sözleşmesi için).
- **Sonuç ekranı:** ayrıntılar "Sohbeti devam ettirin" kartındaki **"Cevapları Gör"** düğmesiyle açılır. Blöf odasının kendi sonuç ekranı vardır (bkz. §10 "Blöf").
- **Marka/iletişim:** Domain `gameofus.app`; Instagram `@gameofus.app` (`lib/social.ts`). Sonuç
  ekranında ve footer'da yalnızca sade bir takip bağlantısı vardır; sonucu Instagram'da paylaşma
  özelliği henüz yoktur.
- **Dil kilitleme (oyun akışında):** Kullanıcı bir oda oluşturduktan sonra dil değiştiricisi
  (`AppHeader`) game sayfalarında (`/game/`) gizlenir. Bu sayede oyun süresince locale sabit kalır.
- **Oda locale'i:** Oda hangi dilde oluşturulduysa (`rooms.locale`) paylaşım linki o locale'i
  içerir (`/${roomLocale}/game/room/${roomCode}`). Konuk farklı bir locale URL'siyle girerse
  oda sayfası otomatik olarak doğru locale'e yönlendirir (`window.location.replace`).
- **Ücretsiz oda limiti:** Ücretsiz kullanıcılar tarayıcı başına yalnızca bir oda
  oluşturabilir. `localStorage.setItem("gou_my_room", roomCode)` ile kaydedilir; `/create`
  sayfası açılışta bu key'i kontrol eder ve varsa kullanıcıyı premium uyarı ekranına
  yönlendirir. Bu client-side bir UX katmanıdır; server-side rate limit kuralları ayrıca geçerlidir.

---

## 2. Teknoloji Stack

### Frontend
- **Next.js** (App Router)
- **TypeScript**
- **Tailwind CSS**
- **Stitch** ile tasarlanan ekranlardan üretilen arayüz. Hazır component kütüphanesi
  (shadcn/ui vb.) **kullanılmaz**; arayüz bileşenleri Stitch tasarımlarından gelir.
- **next-intl** ile çoklu dil (TR/EN/ES). Algılama sırası: cookie → `Accept-Language` → `en`; URL
  prefix (`/tr`, `/en`, `/es`) ile manuel override desteklenir.
- **Fontlar self-host edilir:** Quicksand `next/font/google` ile; ikonlar için **Material Symbols
  alt kümesi** CSS içine data URI olarak gömülü (`app/fonts/material-symbols.css`, üretilir, ~23 KB, `display: block`, aile `gouIcons`): ayrı font
  isteği yoktur (yeni sürüm yayına geçerken ikon dosyasının yüklenemeyip ikonların yazı olarak görünmesi yaşandı; ayrı dosyaya geri dönme). Harici Google font/CSS
  isteği yoktur. **Yeni bir ikon adı eklediğinde `npm run icons` çalıştır** (kodda kullanılan ikonları
  tarayıp alt kümeyi yeniden üretir); aksi halde ikon boş görünür. İkon sınıfı
  `.material-symbols-outlined` için `height` verme (satır yüksekliğiyle çakışıp glifi kaydırır).
- **Paylaşım önizlemesi (Open Graph):** görsel `public/og-image.png`; `generateMetadata` içinde açıkça
  verilir ve `metadataBase = https://gameofus.app` kullanılır. Dosya-tabanlı `opengraph-image`
  rotasını **`[locale]` altına koyma** (Vercel build'inde "failed to find source route" hatası verdi).

### Backend
- **Supabase**: Postgres, Realtime, Auth (Faz 1 — premium akış için), Edge Functions (opsiyonel).
- **Next.js server-side API route / server action**: oda oluşturma, cevap/tahmin kaydetme,
  sonuç hesaplama, token doğrulama.

### Deploy
- **Üretim (2026-11-21'den beri): Hetzner Cloud CX23 (x86, Nürnberg) + Coolify (Traefik) + Cloudflare** (ücretsiz plan, `gameofus.app` ve `www` Proxied,
  SSL **Full (strict)**; 80/443 yalnızca Cloudflare IP aralıklarına açık, doğrudan IP erişimi kapalı). Veritabanı, Auth ve Realtime Supabase Cloud'da (**Frankfurt**);
  sunucu bu yüzden Frankfurt'a yakın (Nürnberg) seçildi: her sorgu bölgeler arası gidiş-dönüş maliyeti taşır, API route'larında bağımsız sorgular paralel çalıştırılır.
  Vercel projesi yalnızca geri dönüş için açık durur (üretim trafiği taşımamalı); kapatılınca bu satır güncellenir.
- Uygulama, `Dockerfile` ile derlenen tek bir imajdır (`BUILD_STANDALONE=1` → `output: "standalone"`, port 3000, imajda `curl` var: Coolify sağlık kontrolü için).
  `main`'e her push, GitHub webhook ile **yalnızca üretim** uygulamasını yeniden derler (~4 dk; başarısız derleme çalışan sürümü kaldırmaz). Staging
  (`staging.gameofus.app`, ayrı Supabase projesi) **elle** deploy edilir: sunucu 4 GB RAM, iki eşzamanlı derleme belleği tüketir.
- `NEXT_PUBLIC_*` değişkenleri **derleme zamanında** gömülür (Coolify'da Buildtime), gizli anahtarlar yalnızca Runtime'dır. Build arg verilmezse Dockerfile bunları
  **boş metin** yapar: kodda `process.env.X || varsayılan` kullan, `??` kullanma (`layout.tsx` bu yüzden bir kez derlemeyi düşürdü).
- Kanonik adres **`https://www.gameofus.app`**; `gameofus.app` → `www`'ye yönlendirilir. Web oyuncularının oda token'ları `localStorage`'da `www` kaynağına bağlıdır: kaynağı değiştirme.
- Next.js sürümü **sabitlenir** (`16.4.6`, `latest` kullanılmaz); sürüm yükseltmesi bilinçli yapılır. Sabit sürüm yamaları otomatik almaz: ayda bir `npm audit --omit=dev` çalıştır, güvenlik açığı varsa branch'te yükselt (`tsc`, `next build`, entegrasyon testleri, Vercel preview) sonra `main`'e al. `next dev` kendiliğinden `AGENTS.md` üretir (Next'in özelliği; bizim içeriğimiz değil).
- Alan adı: `gameofus.app`.
- **`CLIENT_IP_HEADER=cf-connecting-ip`** (üretimde ayarlı): hız sınırları gerçek istemci IP'sini bu başlıktan okur; origin yalnızca Cloudflare'e açık olduğu için
  başlık taklit edilemez. Origin kilidi bozulursa (80/443 herkese açılırsa) bu ayarı kaldır.
- **Temizlik cron'u** Supabase içinde `pg_cron` ile çalışır (`cleanup_expired_data_all()`, günlük 03:17 UTC; `20260621000000_pg_cron_cleanup.sql`). `vercel.json` ve
  `/api/cron/cleanup` Vercel kapatılana kadar yerinde, sonra silinecek (`CRON_SECRET` üretimde yoktur).
- İşletim notları, geri dönüş adımları ve açık işler: `docs/MIGRATION_VERCEL_TO_SELFHOST.md` §10. Mobil uygulama API'ye `gameofus.app` ile bağlanır (`*.vercel.app` değil);
  mobilin `gameofus.app` mi `www` mi çağırdığı mobil repoda **doğrulanacak** (apex `www`'ye 307 yönlendirir; farklı alan adına yönlendirmede bazı istemciler `Authorization` başlığını düşürür).

### Ödeme
- **SSS (`components/Faq.tsx`, `messages/*.json` → `faq`, ana sayfa sonu `#sss`):** eski mobil tanıtım ("Premium") bölümünün yerine geçti (2026-11-27). Metinler **mobil uygulama yayındaymış gibi** yazılır (2026-11-27; "yakında" ifadesi yok): mobil uygulamanın **Profil → "Nasıl Oynanır & Destek"** satırı bu bölümü uygulama içi tarayıcıda açar (`/{dil}#sss`), bu yüzden metin hem web ziyaretçisine hem uygulama kullanıcısına doğru gelmeli. Coin, paket, mod ve kılavuz anlatımı uygulamadaki güncel değerlerle birebir aynı olmalı (`lib/coins.ts`, mobil `src/constants/coins.ts` ve `src/locales`): bunlar değişince SSS'yi üç dilde güncelle. Satılmayan paket/özellik (premium, Cesur, özel gün kategorileri) anlatılmaz; fiyat yazılmaz. Web'de AI/paketten söz edilen yerler SSS ve yasal sayfalardır. Gizlilik yanıtı AI sağlayıcısına gönderimi açıkça söyler ("üçüncü kişilerle paylaşmayız" yazma). Destek e-postası (`gameofusapp@gmail.com`) soruların altında her zaman görünür (`faq.support`).
- **Web'de ödeme / login / premium UI yoktur.** `premium` satılmadığı için **Cesur kategorisi web'de ve mobilde gizlidir**
  (aşağıya bkz.). İleride paketle açılan bir kategori eklenirse web onu kilitli gösterip "mobil uygulamada açılır" mesajı verir.
- Ödeme **yalnızca mobilde**, App Store / Play Store IAP (RevenueCat) ile; Lemon Squeezy
  **kullanılmaz**. Güncel model **coin + tier**'dir (Lite / Premium paketleri; bkz. PRD Bölüm 12).
  Mobil tarafın ayrıntılı iş listesi `gameofus-mobile/tasklist.md` içindedir.

---

## 3. Mimari Kuralları

### Kritik işlemler server-side yapılır
Aşağıdaki işlemler **client-only hesaplamaya asla bırakılmaz**, server-side doğrulanır:
- Cevap yazma
- Tahmin yazma
- Sonuç hesaplama
- Premium hak kontrolü ve güncelleme
- Token doğrulama

> Kural: Cevap, tahmin, sonuç ve premium hak gibi kritik işlemler server-side doğrulanmalıdır.

### Edge Function opsiyoneldir
Faz 1 için Edge Function zorunlu değildir. Sonuç hesaplama ve token doğrulama Next.js API route /
server action ile yapılabilir. Edge Function Faz 2'de Lemon Squeezy webhook ve premium hak
güncellemesi için kullanılabilir.

### Realtime kapsamı sınırlıdır
Supabase Realtime **yalnızca soft realtime durum güncellemeleri** için kullanılır. (Detay için
bkz. Bölüm 7 — Performans & Veri Akışı Kuralları.)

---

## 4. Kimlik Doğrulama Modeli

### Anonim model (ücretsiz oyun)
- Login gerekmez; roller **`participant_token`** ile doğrulanır.
- Token'ın **ham değeri yalnızca client'ta** saklanır; DB'de yalnızca **`token_hash`** tutulur.
- Token **URL query parametresi olarak taşınmamalıdır**: web ve mobil okuma uçlarında (`state`, `results`) `Authorization: Bearer <token>` başlığını,
  yazma uçlarında gövdeyi kullanır. `?participantToken=` yalnızca eski istemciler için geçici sunucu yedeğidir; mobil build'ler güncellenince kaldır.
- Token DB'de **plaintext tutulmamalıdır**.
- Kimlik doğrulama **isim eşleştirmesine bırakılmaz**. `display_name` yalnızca ekranda gösterim
  içindir; farklı cihazdan aynı ismi giren kişi otomatik owner olamaz.
- Aynı cihazdan dönen oyuncu local token ile kaldığı yerden devam eder.
- MVP'de ve production hardening'de HttpOnly cookie tercih
  edilebilir.

### Kayıtlı kullanıcı modeli (yalnızca mobil)
- **Web'de ücretsiz oyun anonimdir.** Mobilde her oyun için giriş zorunludur (Google / Apple,
  Supabase Auth); oturum Supabase JWT ile korunur.
- Mobil odalar `user_id` ile ilişkilendirilir. Coin ve tier `users` tablosunda (`room_credits` = coin bakiyesi, `tier`),
  tüm coin hareketleri `credit_transactions`'ta tutulur. **Coin yalnızca sunucuda** `apply_coins` (SQL, atomik + idempotent,
  yalnızca service role) ile değişir; istemci miktar göndermez, yalnızca `reason`/`refId` bildirir. Kimlik doğrulama
  `lib/auth.ts` (`getAuthUser`: Bearer Supabase JWT); katılımcı token'ı (64 hex) ile karışmaz. Fiyatlar/ödüller `lib/coins.ts`.
  Ekonomi (karar 2026-11-27; backend'de uygulandı, `lib/coins.ts`; ayrıntı `docs/PRD.md` 12.2): kayıt +500 (Auth trigger'ı) · reklam +20 (kayan 24 saatte 3; ücretli kullanıcı da kazanır) ·
  story paylaşımı +25 (günde 1, doğrulanmaz; `POST /api/users/coins/earn` `reason: story_share`) · solo günlük set +25 · oda −100 · AI yorum −250 · solo AI −250.
  **`lite` ve üstü için oda kurma ücretsiz ve sınırsızdır** (`FREE_ROOMS_MIN_TIER`, `lib/tier.ts`): coin düşülmez (iade de yok), saatlik/günlük `create_room` sınırı uygulanmaz; yalnızca betikle seri açmayı durduran **kullanıcı başına dakikada 5** sınırı vardır (`reserveRateLimitSlot`, eşzamanlı isteklere dayanıklı). Saatlik/günlük sınır `free` tier ve anonim web içindir. Tier okunamazsa istek `500` ile durur (paketliden coin düşülmesin).
  AI iadesi güncel fiyatı değil **gerçekten düşülen tutarı** geri verir (`refundIfCharged`, `refundSoloIfCharged`).
  **Satın alma (2026-12-07):** `POST /api/iap/verify` (RevenueCat v2 ile doğrular, `iap_apply` SQL ile atomik/idempotent uygular; hediye coin hesap başına bir kez, geri yükleme coin vermez, silinmiş hesabın paketi yeni hesaba geri yüklenir), `POST /api/iap/restore` (mobil geri yükleme: RevenueCat müşteri listesi → aynı `iap_apply`) ve `GET /api/users/purchases`; ayrıntı `docs/API_SPEC.md` §10a. Ortam: `REVENUECAT_API_KEY`, `REVENUECAT_PROJECT_ID` (yoksa `503 IAP_UNAVAILABLE`; v2 anahtar izinleri `customer_information:purchases:read` + `project_configuration:products:read`, çünkü RevenueCat `product_id`'si mağaza kimliği değildir). Test: `node --no-warnings scripts/test-store-launch.mjs` (birim) ve `IAP_ALLOW_TEST_OVERRIDE=1 npx next dev -p 3001` + `BASE=http://localhost:3001 node --no-warnings scripts/test-iap-api.mjs`.
  **Reklam ödülü SSV:** `GET /api/ads/ssv` + `AD_SSV_ENFORCE=true` (`ADMOB_AD_UNITS` izin listesi zorunlu; kullanıcı/işlem/custom_data eksikse birim kontrolünden ÖNCE `200`: AdMob konsolunun doğrulama isteği reddedilmesin; her 400 nedeniyle loglanır, kullanıcı/imza loglanmaz). **Apple yetki iptali:** `DELETE /api/users/me` gövdesinde `appleAuthorizationCode` (`APPLE_*` ortam değişkenleri: `APPLE_CLIENT_ID` = iOS bundle ID `app.gameofus`, `APPLE_TEAM_ID` = `B9K63ZPD7Z`; `APPLE_PRIVATE_KEY` .p8 içeriği, gerçek satır sonu / `\n` yazısı / tek satır boşluklu hepsi okunur: `normalizePem`, `lib/apple.ts`). `app-ads.txt`: `ADMOB_PUBLISHER_ID`.
  **Paketler (karar 2026-11-27):**
  Satışta tek ücretli paket: **Bir fincan kahve** (`lite`, 299 TL tek seferlik: 1.000 coin hediye, ücretsiz sınırsız oda, 10 soruluk setler, Karma Tur, kılavuzlar, özel gün kategorileri, reklamsız); **Kahve kokusu** (`free`) girişle otomatik.
  **`premium` tier satılmıyor** (yükseltme, Cesur ve "yeni oyunlar" mağaza çıkışı sonrasına ertelendi): `iap/verify` yalnızca `tier_lite` → `lite` eşlemeli, `premium`'a ulaşan hiçbir yol olmamalı; şemadaki `premium` değeri ve Cesur'un `min_tier`'ı kalır. **Cesur gizlidir** (`PREMIUM_TIER_ON_SALE = false`, `lib/tier.ts`): `GET /api/categories` döndürmez, oda kurmada `400 INVALID_PAYLOAD`; mevcut Cesur odaları oynanır. Satış açılınca bayrak `true` yapılır.
  Coin paketleri: 1.000 = 149 TL, 2.500 = 299 TL (consumable). Tier hediyesi hesap başına bir kez (`ref = tier_gift`). Mobilde 10 soruluk set `lite`+ gerektirir (`POST /api/rooms/create` → `403 TIER_REQUIRED`, uygulandı; web'de 5/10 ücretsiz kalır). Paket kilitleri **JWT'li her isteğe** uygulanır (`platform` alanı atlanarak aşılamaz). **Karma Tur modu (`gameMode: "mixed"`) de mobilde `lite`+ gerektirir** (aynı uç/kod, coin düşümünden önce; `MIXED_MODE_MIN_TIER`, `lib/tier.ts`); yalnızca yeni oda kurmayı etkiler, mevcut Karma odaları oynanır. Web sunucu tarafında kısıtsız kalır ama arayüz Karma'yı "Mobilde" diye soluk/pasif gösterir (webde varsayılan mod Evet/Hayır). Hediye sabitleri `lib/coins.ts` (`TIER_GIFT_COINS`, `TIER_GIFT_REF`). Test: `BASE=http://localhost:3001 node --no-warnings scripts/test-coin-economy-api.mjs`.
  Net gelir tahmini ≈ fiyatın %56,7'si (Apple %15 + DHV %5 + 20/B stopaj %15; KDV Apple'da).
  **Web bu bilgiyi hiçbir API isteğinde sormaz veya taşımaz** (web odaları anonim ve ücretsiz kalır).
  **Kategori erişimi yalnızca tier ile** (`categories.min_tier`, `lib/tier.ts`: `premium ≥ lite ≥ free`; per-kategori takip yok) ve
  asgari yaşla (`categories.min_age`, Cesur=18: kurucu **oda kurarken**, karşı oyuncu **katılırken** kendi hesabındaki doğum tarihiyle; `lib/age.ts`). Tier ve kurucu yaşı `POST /api/rooms/create`'te
  coin düşümünden önce, karşı oyuncunun yaşı `POST /api/rooms/{roomCode}/join`'de sunucuda doğrulanır (`TIER_REQUIRED` / `AGE_VERIFICATION_REQUIRED` / `AGE_RESTRICTED`; webden anonim katılan 18+ odaya giremez → `AGE_VERIFICATION_REQUIRED`, "yalnızca mobilde"); "Karışık Sürpriz"
  havuzu her zaman yalnızca ücretsiz kategorilerden çeker (kilitli kategoriler yalnızca açıkça seçilince).
  **Mobilde misafir/anonim yoktur:** oda kuran da katılan da giriş yapmıştır (`platform: "mobile"` + Bearer JWT, yoksa 401);
  katılımcı `participants.user_id`'ye bağlanır (geçmiş ve hesap silme için). **Geçmiş:** `GET /api/users/history` (JWT; `created_at` son 90 gün; düz dizi) odaları listeler; `rooms/[roomCode]/results`, `state`, `submit-turn` ve `complete` token yoksa JWT ile de açılır (`lib/participant-auth.ts`: önce token, yoksa `participants.user_id` eşleşmesi; yazma uçlarında aynı hesap iki rolde ise JWT reddedilir; geçersiz JWT `401`, katılımcı değil `403 INVALID_TOKEN`; süresi dolmuş odada submit-turn/complete JWT ile de `ROOM_EXPIRED`) — böylece yarım kalan oyun başka cihazdan devam eder; süresi dolmuş oda sonucu yalnızca JWT ile okunur (saklama süresi boyunca), token ile `ROOM_EXPIRED`. **Birleşik özet:** `GET /api/users/overview?include=…&timezone=…` (JWT) ekran açılışlarındaki 3-5 GET'i tek istekte döner; bölümler mevcut uçlarla BİREBİR aynıdır çünkü ikisi de `lib/user-data.ts` yükleyicilerini çağırır (iş mantığını uçlara KOPYALAMA, yükleyiciyi değiştir). Kullanıcıya özel GET uçları (`me`, `history`, `solo-history`, `ai-reports`, `today`, `overview`) zayıf ETag + `Cache-Control: private, no-cache` döner (`apiOkEtag`, `lib/api.ts`; ETag'e her istekte değişen alan koyma), `If-None-Match` → 304; overview dakikada 30 (`docs/API_SPEC.md` §10a-0). **Listeden kaldırma:** "Oyunlarım"/"Analizlerim" satırları silinmez, yumuşak silinir (`hidden_at`; `DELETE /api/users/history/{roomCode}`, `solo-history/{sessionId}`, `ai-reports/room/{roomCode}`, `ai-reports/solo/{sessionId}`; liste uçları süzer, kaldırılan kayıt kimlikle yine açılır, günlük set kuralı ve coin kaydı bozulmaz; geri alma yok). **Hesap silme:** `DELETE /api/users/me`
  (`delete_user_account` RPC + Auth kaydı); kurulan odalar silinir, başkalarının odalarındaki katılım anonimleştirilir,
  satın alma kayıtları kullanıcıdan ayrılmış halde yasal süre tutulur.

### Public link yapısı
- Public link yalnızca `room_code` içerir: `/game/room/{room_code}`. **Linkteki kod ile elle yazılan kod AYNI değerdir** (ayrı kısa kod/alias yok): yeni odalar **6 karakter** (`lib/room-code-utils.ts`, 0/1/I/L/O yok), eski 8 karakterli odalar geçerli kalır. Kod her yerde `normalizeRoomCode` ile kanonikleştirilir (harf boyutu/tire/boşluk fark etmez; tüm `[roomCode]` uçları ve oda sayfaları). Ana sayfada **"Kodla katıl"** kutusu (`components/JoinByCode.tsx`), web paylaşım ekranında önce (davet linkinin üstünde) "{Kankan/Sevgilin/Eşin} gameofus.app adresine girmeli ve “Davet kodu” kısmına bu kodu yazmalı" yönergesi (`rel` kalıbıyla) (Netflix TV girişi gibi), büyük ve gruplu kod (K7M-2PQ) ve "Bu kod web'de çalışır" notu, altında "veya" ayracı ve davet linki gösterilir (`components/RoomCodeBox.tsx`).
- Owner/guest kimliği URL üzerinden açıkça taşınmaz.
- `room_code` kısa olabilir ama brute force'a açık olmamalı: kod 6 karaktere indiği için **katılma denemesi sınırı** (IP ve kullanıcı başına dakikada 10, `429 RATE_LIMITED`) ve **bulunamayan kod sayacı** (aynı IP'den dakikada 10'dan fazla bulunamayan kod → 429; herkese açık uçlarda (`join`, `state`) bulunamayan kod `404 ROOM_NOT_FOUND`; **token gerektiren uçlarda (`results`, `submit-turn`, `complete`, `feedback`) "oda yok" ile "token yanlış" aynı `403 INVALID_TOKEN` yanıtını verir** ve oda durumları (süresi dolmuş, sonuç hazır değil…) **kimlik doğrulandıktan sonra** söylenir; başarısız denemeler sayılır, `lib/room-lookup.ts`) zorunludur. **`state` katılımcı olmayana yalnızca asgari önizleme verir** (oyuncu adı ve soru yok). Yeni bir `[roomCode]` ucu eklersen kodu normalize et; herkese açıksa `roomNotFound(req)`, token gerektiriyorsa `denyUnknownRoom(req, token)` / `tokenDenied(req)` kullan ve durum bilgisini kimlikten sonra ver.
- **Webden kurulan oda yalnızca web'e açıktır** (deneme amaçlı; `rooms.user_id` boş): mobil kimlikle katılma `403 ROOM_WEB_ONLY`. Mobilden kurulan odaya hem mobil hem web katılır.

---

## 5. Oyun Akışı & Durumlar

### Birleştirilmiş tur (kritik — tüm modlarda geçerli)
Her oyuncu **tek turda** hem kendi cevabını verir hem partnerini tahmin eder. Eski 4 turlu yapı
(A cevaplar → B tahmin → B cevaplar → A tahmin) **kullanılmaz**; akış 2 tura iner.
Bu kural Secret Choice, Prediction ve Orderline için aynıdır.

Tek soru ekranında sıra:
1. Oyuncu kendi cevabını verir (gizli tutulur). Moda göre format:
   - Secret Choice: Evet / Kararsız / Hayır
   - Prediction: çoktan seçmeli seçenek (`question_options`'dan)
   - Orderline: kartları sürükle-bırak veya sıra numarası ile diz
2. Aynı ekranda partnerinin cevabını **aynı format** ile tahmin eder.
3. Tahmini kilitler.
4. Kilitleyince **doğrudan sonraki soruya geçilir (ara ekran/kart yok)**: kilitle düğmesi kısa süre yeşil "✓ Kaydedildi" olur, içerik solar ve yeni soru yana kayarak gelir (`prefers-reduced-motion`'da anında); son soruda sunucuya `complete` gider ve bekleme/sonuç ekranına geçilir. Kilitle düğmesinin altında küçük bir not durur: "Yanıtlar, tüm soruları cevapladıktan sonra en sonda görünecek." **Soru başına anlık sonuç (doğru/yakın/ıskaladı, puan) yoktur** — partner zaten cevaplamış olsa da; yanıtlar yalnızca iki taraf da bitirince sonuç ekranında açılır.

### Güven seviyesi yok (kaldırıldı, 2026-11-28)
- "Tahmin / Sanırım / Eminim" seçimi hiçbir ekranda yoktur ve **geri eklenmez**: skora ve sonuç ekranına etkisi yoktu, her soruda fazladan bir karar istiyordu.
- Sunucu eski istemcilerin gönderdiği `confidenceLevel` alanını **yok sayar**; `predictions.confidence_level` / `confidence_multiplier` sütunları durur ve varsayılanda kalır
  (yeni kodda okuma/yazma). AI yorumu da bunu kullanmaz (eskiden mobilde hiç dokunulmadan seçili gelen değer "emindi" diye anlatılıyordu).

### Anlık sonuç yok (mikro-reveal kaldırıldı)
- Soru kilitlenince **hiçbir türetilmiş sonuç** (doğru / yakın / ıskaladı, puan) gösterilmez ve sunucu bunu **hesaplamaz/dönmez**:
  `submit-turn` partnerin cevabını okumaz; yanıt yalnızca `{ saved: true, microReveal: { available: false, message } }`
  (`microReveal` alanı eski istemcilerin yanıt şeklini bozmamak için kalır, her zaman `available:false`). Web ve mobil kilitleyince doğrudan sonraki soruya geçer
  ve düğmenin altında "yanıtlar en sonda görünecek" notunu gösterir.
- Gerekçe: iki oyuncu arasında eşitlik (ikinci oynayan avantajlı/farklı deneyim yaşamaz) ve partner verisinin sonuç öncesi hiçbir
  biçimde sızmaması (türetilmiş sonuç bile partnerin cevabı hakkında ipucu verir).

### Room status değerleri
`created`, `owner_playing`, `owner_completed`, `waiting_guest`, `guest_joined`,
`guest_playing`, `guest_completed`, `result_ready`, `completed`, `expired`

### Participant status değerleri
`invited`, `joined`, `playing`, `completed`

> Not: Birleştirilmiş tur nedeniyle ayrı `answering` / `predicting` durumları **yoktur**;
> tek `playing` durumunda hem cevaplanır hem tahmin edilir.

---

## 6. Sonuç Mantığı

### Ana metrik: Okuma Skoru
```
okuma_skoru = doğru_tahmin_sayısı / toplam_tahmin_sayısı * 100
```

Yakın tahminler okuma skorunda **doğru** sayılır. Tüm paketlerde sonuç hesaplama aynıdır;
detaylı analiz, kategori kırılımı veya istatistik yoktur.

### Mod başına doğru / yakın / yanlış

| Mod | Doğru | Yakın (okuma skorunda doğru sayılır) | Yanlış |
|---|---|---|---|
| Secret Choice | exact match | `yes↔unsure` veya `no↔unsure` | `yes↔no` |
| Prediction | exact option_id eşleşmesi | — (yakın yok; binary) | farklı option_id |
| Orderline | tüm pozisyonlar eşleşiyor | ≤ 1 komşu takas farkı¹ | ≥ 2 pozisyon farklı |

¹ **Komşu takas (adjacent swap):** tam sıradan yalnızca yan yana iki öğenin yeri değiştirilmesiyle
elde edilebilecek sıra (Kendall tau mesafesi = 1).
Örnek: `[A,B,C,D]` tahmininde `[B,A,C,D]` → yakın; `[C,A,B,D]` → yanlış.

### Sonuç kuralları
- Sonuç yalnızca **iki participant da oyunu tamamladıktan sonra** hesaplanır.
- Hesaplama **server-side** yapılır.
- `complete` önce oyuncuyu tamamlandı işaretler, sonra durumları yeniden okur (eşzamanlı bitişte sonuç kaybolmasın); bu sırayı bozma.
- Aynı oda için **duplicate result oluşturulmaz** (`unique(room_id)`).
- Sonuç ekranı yalnızca oda `result_ready` durumuna geçtiğinde açılır.

---

## 7. Performans & Veri Akışı Kuralları

Bu kurallar uygulama hızını ve gereksiz ağ/DB yükünü azaltmayı hedefler. Kod yazarken bunlara
özellikle dikkat edilmelidir:

1. **Sorular tek seferde yüklenir.** Oyundaki tüm `room_questions` ilk oyun başlangıcında **tek
   seferde** yüklenir. Oyun boyunca sorular client tarafında bellekte tutulur.

2. **Soru geçişinde DB'ye gidilmez.** Kullanıcı sorular arasında ilerlerken tekrar DB'den soru
   çekilmez; navigasyon yalnızca client state üzerinden yapılır.

3. **Tek request ile kayıt.** Cevap ve tahmin, **her soru sonunda tek bir API request** ile
   kaydedilir. Cevap ve tahmin için ayrı ayrı çağrı yapılmaz; aynı endpoint'e birlikte yazılır.

4. **Realtime sadece durum için.** (Mobil yalnızca `rooms` UPDATE olaylarını `room_code` filtresiyle dinler; yalnızca oda üyesi giriş yapmış kullanıcı alır, bkz. Bölüm 9 RLS.) Realtime yalnızca **participant ve room status
   değişiklikleri** için kullanılır (`rooms.status`, `participants.status`, opsiyonel
   `participants.last_seen_at`). `answers`, `predictions`, partnerin gerçek cevapları/tahminleri
   ve reveal öncesi sonuç detayları **Realtime'a açılmaz**.

5. **Sonuç hesaplama server-side ve tek tetiklemeli.** Sonuç hesaplama, **iki oyuncu da
   `completed`** durumuna geçtiğinde **server-side endpoint** ile yapılır. Hesaplama client'ta
   tekrar edilmez ve aynı oda için yalnızca bir kez çalışır.

---

## 8. Veri Modeli (Özet)

Tam şema için PRD Bölüm 17 esas alınır. Temel tablolar ve kritik constraint'ler:

| Tablo | Amaç | Kritik constraint |
|---|---|---|
| `users` | Yalnızca kayıtlı/premium kullanıcılar (Supabase Auth) | — |
| `rooms` | Oyun odaları (`locale`, `relationship_type`, `category_id`) | `unique(room_code)`, `relationship_type in ('friend','dating','partner')` (nullable) |
| `participants` | Owner/guest kayıtları | `unique(room_id, role)`, `unique(room_id, token_hash)` |
| `categories` | Dil bazlı kategori satırları; `relationship_types text[]`, `is_premium`, `sort_order` | `unique(slug, locale)` |
| `questions` | Soru bankası (satır bazlı `locale`, `translation_group_id`, `insight_tag`, `is_active`) | — |
| `question_options` | Prediction modu seçenekleri | `unique(question_id, sort_order)` |
| `room_questions` | Odaya atanmış sorular ve sıraları | `unique(room_id, round_order)`, `unique(room_id, question_id)` |
| `answers` | Oyuncu cevapları | `unique(room_id, question_id, participant_id)` |
| `predictions` | Tahminler | `unique(room_id, question_id, predictor_participant_id, target_participant_id)` |
| `results` | Okuma skoru + detay JSON | `unique(room_id)` |
| `payments` | Lemon Squeezy ödemeleri (Faz 2) | `unique(provider_event_id)` |
| `rate_limits` | Abuse kontrol (opsiyonel) | — |
| `feedback` | Sonuç ekranı mini anketi (puan 1–5, `wants_ai`, kısa yorum, oda meta verisi) | `unique(room_id, participant_id)` |

**Metrik görünümleri** (yalnızca SQL editöründen/servis anahtarıyla okunur; `security_invoker` +
`anon/authenticated` erişimi kapalı; `TEST-%` isimli katılımcısı olan odalar hariç):
`metrics_daily_funnel` (oda → partner katıldı → sonuç hazır), `metrics_participant_status`,
`metrics_feedback_summary`.

### Soru bankası kuralları
- **Soruları silme, pasife al** (`is_active = false`). `room_questions` cascade ile silinir ve
  `answers`/`predictions` soruya cascade'siz bağlıdır; silmek mevcut odaları, sonuçları ve geçmişi bozar.
- Oda oluşturma yalnızca `is_active = true` soruları seçer.
- Mevcut set (v2): **11 kategori × 30 soru** (mod başına 10: Secret Choice / Prediction / Orderline),
  **her dilde** (TR/EN/ES), toplam 990 satır. Her sorunun, AI yorumu için kullanıcıya görünmeyen bir
  `insight_tag`'i vardır. Prediction/Orderline'da her soru tam 4 seçeneklidir.

### answer_value / predicted_value JSONB formatı

`answers.answer_value` ve `predictions.predicted_value` alanları JSONB'dir. Mod başına format:

| Mod | Format |
|---|---|
| secret_choice | `{ "value": "yes" \| "unsure" \| "no" }` |
| prediction | `{ "option_id": "<question_options.id>" }` |
| orderline | `{ "order": ["<option_id1>", "<option_id2>", ...] }` |

Orderline'da `order` dizisi oyuncunun kendi öncelik sıralamasını temsil eder;
1. eleman en önemli/tercihli karttır.

### Veri yazma kuralları
- Bir participant aynı odada aynı soruya **yalnızca bir cevap** verebilir.
- Cevap/tahmin **kilitlendikten sonra değiştirilemez**.
- Partner cevabı, tahmin kilitlenmeden **hiçbir şekilde client'a dönmez**.

---

## 9. Güvenlik & Gizlilik

- Partnerin gerçek cevabı, tahmin kilitlenmeden önce **asla** client'a dönmez.
- `answers` ve `predictions` tabloları client tarafından doğrudan partner verisi okumak için
  kullanılamaz; bu işlemler token/JWT doğrulayan server-side endpoint üzerinden yürütülür.
- Minimum RLS beklentileri:
  - Kullanıcı yalnızca kendi participant kaydını okuyabilir.
  - Kullanıcı yalnızca kendi cevabını/tahminini oluşturabilir.
  - Kullanıcı partnerin cevabını reveal öncesi okuyamaz.
  - Oda doluysa token'ı olmayan üçüncü kişi içeriğe erişemez.
  - Premium kullanıcı yalnızca kendi `user_id`'sine bağlı odaları yönetir.
  - **`rooms` ve `participants` herkese açık okunamaz** (anon anahtarla `room_code`/oyuncu adı listelenemez; `room_code` erişim anahtarıdır). Anon'un bu tablolarda hiç yetkisi yoktur;
    `authenticated` yalnızca **kendi katıldığı odanın** `rooms` satırını okur (`is_room_member`, SECURITY DEFINER; mobil Realtime bu politikayla çalışır), `participants`'a hiç erişemez.
    Yeni tabloya anon/authenticated SELECT politikası ekleme; web Realtime kullanmaz. Test: `node --no-warnings scripts/test-rls-realtime.mjs`.
- Expire kontrolü **okuma anında** `expires_at < now()` ile yapılır; cron job gerekmez.
- Ücretsiz oda **24 saat**, premium oda **72 saat** sonra inaktif sayılır.
- **Saklama/temizleme:** `/api/cron/cleanup` (Vercel Cron, günde bir; `CRON_SECRET` yoksa 503, yanlışsa 401) `cleanup_expired_data()` SQL
  fonksiyonunu çağırır: anonim web odaları `expires_at` + **14 gün**, anonim solo oturumlar **90 gün**, `rate_limits` (IP özeti) **7 gün**
  sonra silinir; **mobil (kullanıcıya bağlı) oda ve solo geçmişi de 90 gün** sonra silinir (mobil Geçmiş ekranı son 90 günü gösterir).
  Süreler `lib/retention.ts` (Gizlilik Politikası ile uyumlu tut). `credit_transactions` hesap silinene kadar kalır (solo ödül
  idempotency'si buna dayanır), `purchases` yasal süre boyunca kullanıcıdan ayrılmış tutulur — ikisi bu işle silinmez. Silmeden önce kişisel olmayan günlük toplamlar `metrics_*_archive` tablolarına yazılır; `metrics_*` görünümleri
  canlı + arşivi birleştirir (metrik geçmişi kaybolmaz).
- **Her oyuncu yalnızca kendi bilgisini girer:** oda kurarken karşı oyuncunun adı/cinsiyeti/doğum tarihi **alınmaz** (üçüncü kişi verisi toplanmaz; `rooms.partner_*` sütunları kaldırıldı). Karşı oyuncu davet linkinden kendi adını girer.
- **Doğum tarihi (`participants.birth_date`; opsiyonel; web'den katılırken yalnızca mobil odada sorulur, AI rızası işaretliyse zorunludur):** oyuncunun **kendi** beyanı; web'de oda kurarken **sorulmaz** (web odalarında AI yoktur; mobilde profil için zorunlu, API alanı opsiyonel kalır). Web katılma ekranı (`JoinScreen`) web'de kurulmuş odalarda **yalnızca ad** ister. **Mobilden kurulmuş odada** AI onay kutusunun yanında cinsiyet ve doğum tarihi alanları HER ZAMAN açıktır: kutu işaretliyse doğum tarihi zorunlu (cinsiyette "belirtmek istemiyorum" geçerli; sunucu doğum tarihini `INVALID_PAYLOAD` ile zorlar), işaretli değilse isteğe bağlıdır ve veri yaş aralığı/burç/İspanyolca dil bilgisi olarak yoruma girmez (rıza yok → yorum zaten açılmaz). Kutu boşken katılmadan önce "bu oyun için yapay zekâ yorumu açılamaz" uyarısı gösterilir. Web'de sahne modu ve 18+ yaş denetimi yoktur (yalnızca mobil). Bilinçli ürün kararı, 2026-10-29. Veri yalnızca bir amaca hizmet ediyorsa toplanır; "ileride kullanırız" tek başına amaç değildir. Yorum kişiselleştirme içindir; oda silinince gider, hesap silmede anonimleştirilen katılımdan silinir, metriklere/loglara girmez. Asgari yaş 13: daha küçük bir tarih `403 AGE_RESTRICTED` ile reddedilir ve saklanmaz. Webde 18+ koşulu için kullanılmaz (18+ kategoriler yalnızca mobil).
- **Cinsiyet (opsiyonel, `participants.gender`):** yalnızca sahne modunda (yalnızca mobil; webde sahne modu yok) çöp adam karakterini çizmek ve
  ikili (oda) AI yorumunda dil bilgisi/doğal ifade için alınır; kurucu (yalnızca mobilde) oda kurarken, karşı oyuncu davetle katılırken kendi cinsiyetini girer (web oda kurma ekranında sorulmaz; web katılma ekranı web odalarında yalnızca ad alır; mobil odada cinsiyet ve doğum tarihi alanları her zaman açıktır, AI onayı işaretliyse doğum tarihi zorunludur; `JoinScreen`). **Hesap profiline yazılmaz, oda silinince gider**, metrik
  görünümlerine/arşiv tablolarına/loglara **girmez** (iki oyuncunun cinsiyeti + ilişki türü birlikte hassastır); hesap silmede
  başkalarının odalarındaki katılımdan da silinir. AI'a yalnızca ikili AI'da, yalnızca İspanyolca odalarda ve rıza metninde belirtilerek gider; prompt'ta "cinsiyeti
  yalnızca dil bilgisi/doğal ifade için kullan, genelleme/klişe üretme" kuralı zorunludur. Solo AI'a cinsiyet **gitmez**.
- Analytics event'lerinde **bireysel cevap içeriği tutulmaz**, yalnızca davranış metrikleri. Aynı kural
  `feedback` tablosu için de geçerlidir: puan, AI ilgisi, kısa yorum (≤ 500 karakter) ve oda meta verisi
  (dil, mod, ilişki türü) tutulur; cevap/tahmin içeriği tutulmaz.
- `feedback` yazımı yalnızca token doğrulayan `POST /api/feedback` üzerinden yapılır; RLS açık ve hiç
  policy yoktur (client doğrudan okuyamaz/yazamaz). Anket yalnızca sonuçlar hazır olduktan sonra kabul
  edilir.
- **AI yorum (mobil, canlı):** cevaplar üçüncü taraf bir LLM'e (Groq; yedek yapılandırılırsa OpenRouter) gittiği için yalnızca YAPILANDIRILMIŞ oyun verisi gönderilir:
  oyuncu adları (≤30 karakter, tek satır, **veri** olarak), kodda çözülmüş olgu kartları (soru/seçenek metniyle cevap ve tahminler), ilişki türü, oda dili,
  **yaş aralığı** (ham doğum tarihi ASLA) ve cinsiyet yalnızca İspanyolca odalarda (dil bilgisi uyumu için). Kimlik/token/e-posta gitmez; loglara kişisel veri girmez
  (yalnızca hata türü ve süre). Rıza `users.ai_consent_at/version` (metin mobilde). **Oda yorumu iki oyuncunun verisini kullandığı için ODADAKİ HERKESİN rızası aranır** (`lib/ai/consent.ts`, `lib/ai/access.ts` → `bothPlayersConsented`):
  hesaplı oyuncuda `users`, mobilden kurulmuş odaya web'den katılan hesapsız misafirde `participants.ai_consent_at/version` (`web-ai-v2`; katılma ekranında isteğe bağlı, varsayılan kapalı kutu,
  `JoinScreen`). Eksikse yeni üretim hiçbir şey göndermeden ve coin düşmeden `403 AI_PARTNER_CONSENT_REQUIRED` döner; `GET ai-commentary` `none` iken `playersConsented` verir. **Web'de hiçbir yerde yok**; yalnızca JWT (token'lı istek `403 AI_MOBILE_ONLY`).
  Kod: `lib/ai/` (`provider` — Groq/OpenRouter aynı OpenAI uyumlu istemci; `digest` — kodda sinyal/olgu hesabı; `prompt` — sürümlü prompt; `schema` — Zod doğrulama;
  `generate` — doğrula + bir kez düzelt; `run` — ana→yedek; `capacity` — günlük kota koruması; `config` — `AI_PRIMARY`/`AI_FALLBACK`). Uçlar: bkz. `docs/API_SPEC.md` §10c.
  **Burç:** doğum tarihinden KODDA hesaplanır (`lib/ai/zodiac.ts`), modele yalnızca burç adı gider ve yalnızca sessiz arka plan olarak kullanılır; yorumda burç/astroloji sözcüğü
  geçerse çıktı reddedilir (`schema.ts` → `qualityIssues`). **[TASLAK HAZIR — hukuki inceleme ve mobil yayını bekliyor] rıza metni (`docs/legal/ai-consent-v2-draft.md`) burç/yaş aralığı/cinsiyet/sağlayıcıyı kapsıyor; gizlilik politikası (`content/legal/privacy.ts`) sade tutulur: burç adıyla anılmaz, "doğum tarihinden türetilen genel bilgiler" ifadesi kapsar (karar 2026-11-27; kullanıcıdan burç sorulmaz). Karşı oyuncunun rızası uygulandı (yukarıdaki "ODADAKİ HERKESİN rızası" kuralı)** (bkz. `docs/PRD.md` Bölüm 12.3 sonrası "Açık konular").
  **Yasal sayfalar:** `/{dil}/privacy` ve `/{dil}/terms` (mobil bu adreslere bağlanır); metnin tek kaynağı `content/legal/` (TR/EN/ES birlikte güncellenir, sade tutulur, "son güncelleme" tarihi değiştirilir), footer'da bağlantılı. Veri toplama, sağlayıcı ya da saklama süresi değişirse politikayı da güncelle. Hesap silme sayfası `/{dil}/account-deletion` (mağaza formlarındaki bağlantı); metni politikanın `#account-deletion` bölümünden üretilir (`content/legal/account-deletion.ts`), ayrı yazma. Kullanım Koşulları'nda Apple'ın özel EULA için istediği maddeler "Uygulama mağazaları" bölümündedir. Kesin URL'ler: `docs/API_SPEC.md` §10f.
  **Süre:** `expires_at` geçmiş odada da (sonuç hazırsa) yorum satın alınır ve okunur; `ROOM_EXPIRED` yoktur, sınır odanın saklama süresidir (oda silinince `403 INVALID_TOKEN`).
  **Kural:** coin düşmeden önce kapasite/veri kontrol edilir; üretim başarısızsa coin iade edilir (iade yalnızca düşüm gerçekten yapıldıysa); `refId = <oda kodu>:<attempt>`.
  **Ses ve içerik (v2.0):** yorum eğlenceli, somut ve cesur olmalı (diplomatik/genel geçer değil); klişe kalıplar (`ortak zemin`, `bağınızı güçlendirir`…) `qualityIssues` ile reddedilir. **Ödül kartları (`awards`) kaldırıldı** (prompt v2.3, 2026-11-28; mobil uygulama hiç göstermiyordu) — geri ekleme. Sıralama sorularında olgular "X sıraladı (1 = en önemli)" diye anlatılır, kısa ve ilk tercih odaklıdır.
  **Tema, hassasiyet, ton (v2.1):** her olgu sorunun `insight_tag`'inden bir **tema** taşır (`lib/ai/themes.ts`, eşleme `lib/ai/tag-themes.ts` — ÜRETİLİR: soru/etiket eklediğinde `node --no-warnings scripts/build-ai-tag-map.mjs` çalıştır) ve kodda hesaplanan **örüntüler** (`patterns`: "para konusunda hep aynı") modele gider. **Hassas konularda** (çatışma, para gerilimi, kıskançlık, güven, yakınlık, incinme; "bold" kategorisinin tamamı) kutlama/şakaya yol açabilecek olgular (aynı cevap, ikisi de doğru) HİÇ gönderilmez, yalnızca farklı cevap ve ıska gider ve prompt bunları yalnızca `blindSpots`/`conversationStarters` içinde nazikçe kullandırır. **Ton kadranı** kodda hesaplanır (`toneFor`: kanka/sevgili/evli + okuma skoruna göre; çok ıska → ekstra hafif). Çıktıda ilişki hükmü (uyumsuz, toksik…) ve terapi/teşhis dili reddedilir.
  **Dürüstlük ve zorunlu bulgular (v2.2):** özet kodda hesaplanır (`summary`: `overallScore`, `scoreBand` high ≥ 70 / medium 50-69 / low < 50, `guessTotals` toplam ve oyuncu başına doğru/yakın/yanlış). **Ton skor bandına bağlıdır** (`toneFor`): düşük skorda "aynı dalgada / tam uyum / birkaç komik yanılgı" dili yasaktır (kodda da reddedilir), ıskalar küçültülmez. Modele **zorunlu** (`mustCover`) iki olgu türü gider: `biggest_difference` (cevapları anlamca en uzak ≤ 3 soru; mod önceliğine değil **mesafeye** göre: evet↔hayır, farklı seçenek, sıralamada Kendall mesafesi) ve `same_answer_wrong_guess` ("sandığınızdan çok benziyorsunuz"; bilinçli anlaşma/strateji olarak sunulamaz). Çıktı kuralları: her iddia bir olguya dayanır (uydurma neden-sonuç yok), uzun alıntılar seçenek metninde AYNEN geçer (`quotable`), çift üçüncü kişi olarak anılmaz ("siz"; adlar yalnızca tek tek karşılaştırmada özne). "Yumuşak" üslup sorunları (klişe, bozuk alıntı, hitap, uydurma gizli anlaşma dili) düzeltme turundan sonra da sürerse içerik yine kabul edilir; "sert" sorunlar (yüzde, burç, hüküm, düşük skor dili, dil sızıntısı) asla. Sahte odalar: `scripts/ai-playground.mjs --scenario low|high` (düşük: skor 45, 3 zıt cevap, 2+ "aynı cevap yanlış tahmin"; yüksek: skor 85).
  **Tekrar yok (v2.4, 2026-11-29; yorumlar cevapları üç dört kez anlatıyordu):** kod olguları listelere dağıtır (`planSections`, `digest.plan`): her olgu ve her soru en fazla BİR listede, hassas olgu güçlü yönlere girmez; sohbet soruları önce büyük farklardan seçilir (malzeme azsa ortak cevaplardan da, soru cevabı yeniden anlatmaz). `summary` iki paragraftır (v2.5, 2026-12-03; tek paragraf DeepSeek'te çok kısa kalıyordu; v2.7, 2026-12-15: ilk paragraf solo analizdeki gibi 4-5 cümle ve YALNIZCA `summary` + `overview`'dan kurulur: genel tahmin tablosu, eşleşilen/ayrışılan/karışık temalar, en ilginç karşıtlık; soru ya da cevap anlatmaz; özet toplamı en çok 10 cümle): büyük resim + bu turu birleştiren örüntü (3-4 cümle; her iddia yüke dayanır, örn. "sandığınızdan benziyorsunuz" yalnızca `same_answer_wrong_guess` varsa); cevap ve alıntı yok. Madde sayısı sabit değil (her listede 1-3, fazlası kırpılır). Sohbet sorusu için modele yalnızca oyun sorusu (konu) gider, cevaplar gitmez. Güçlü yön ve merak maddesi tek başına anlaşılan TEK cümledir (konu + ne oldu; hafif söz yalnızca cevaplardan apaçık çıkıyorsa; prompt'ta iyi/kötü üslup örnekleri). Modelden yeni etkinlik/sahne ya da zorunlu espri **isteme**: denendi, uydurma bilgiye, konudan kopuk sorulara ve karakter yakıştırmasına yol açtı. "Her cümle olgu ayrıntısı taşımalı" zorunluluğunu ve listelerin aynı olguları kullanmasını **geri getirme**. `reasoningEffort` `low` kalır (`medium` belirgin kazanç vermedi, 8K/dk token sınırını zorluyor). Uzun/alıntılı özet, iki adı da anan sohbet sorusu ve "bu da ... gösteriyor" kuyruğu yumuşak sorundur.
  **Solo ile eşitleme (v2.6, 2026-12-15):** oda ve solo prompt'ları karşılaştırıldı; oda yorumuna `overview` gruplarının anlamı (`mixedOn` = aynı konuda bazısında aynı, bazısında farklı), **boş grupların modele gönderilmemesi** ve **başka çiftlerle/ortalamayla kıyas ile "sağlıklı/anormal" etiketi yasağı** (prompt + `OUTSIDE_COMPARISON`, sert sorun) eklendi. Eşitlenmeyenler bilinçli: solo'daki rakam/emoji denetimi (oda yorumunda yalnızca yüzde ve soru numarası denetlenir; düzeltme turu kredi harcar) ve en çok iki kısa alıntı sınırı.
  **Solo AI analiz (mobil, oyundan bağımsız):** `GET/POST /api/solo/{sessionId}/ai-analysis` (250 coin, `solo_ai`, `refId = <sessionId>:<attempt>`; oda yorumuyla aynı kimlik/rıza/iade/hız sınırı/kapasite/yedek model akışı, ayrı tablo `ai_solo_analyses`). Oyun türü `solo_sessions.game`'den okunur; yeni solo oyun = **adaptör** (`lib/ai/solo/<oyun>.ts`: bölümler, digest, ton notları, alıntılanabilir metinler) + `lib/ai/solo/registry.ts`'e tek satır; route/tablo/şema DEĞİŞMEZ (route'ta oyuna özel kod yazma). İçerik zarfı `{ gameType, headline, summary, sections:[{id, kind, title, items|text}] }`: başlıklar sunucuda yerelleştirilir, AI çıktısında sayı/emoji/ızgara yok (mobil oyunun kendi sonuç verisinden çizer), `kind` ∈ `text | bullets | questions`. Solo AI'a ad, cinsiyet, doğum tarihi, e-posta GİTMEZ. Ton oyunun sonuç dağılımına bağlıdır (Red Flag: hepsi yeşil / 8 yeşil + 1 kırmızı / hepsi kırmızı / hepsi sarı / karışık); başkalarıyla kıyas, "sağlıklı/sağlıksız" etiketi, rakam ve uydurma neden-sonuç kodda reddedilir. Prompt sürümü `solo-v1.4`: özet 4-5 cümle (yalnızca `overview`) ve ilk bölüm `common_thread` (`kind: text`, "Seçimlerini birleştiren çizgi"): yeşillerle kırmızıları karşılaştırıp aradaki çizgiyi anlatan 3-4 cümle; her ayrım en az iki kartta görünmeli. Her kart TEK yerde anlatılır (kod 2-3 kartı "Kendine sor"a ayırır, `questionCardIndexes`; modele `listCards` ve `questionCards` **ayrı listelerde** gider, tek listede etiket verilince model uymuyordu; kalanlar renk listelerinde, her listede en çok 3 madde), özet kart saymaz: modele özet için yalnızca kodda hesaplanan `overview` (temalar rahat / net / kararsız / karışık) gider. Testler: `node --no-warnings scripts/test-ai-solo.mjs` (birim) ve `AI_ALLOW_TEST_OVERRIDE=1 npx next dev -p 3001` + `BASE=http://localhost:3001 node --no-warnings scripts/test-ai-solo-api.mjs` (entegrasyon); oyun alanı: `scripts/ai-solo-playground.mjs --profile all_green|all_red|all_yellow|mixed|single_red`. **[TASLAK HAZIR]** rıza metni v2 (`docs/legal/ai-consent-v2-draft.md`) solo cevapları da kapsıyor; mobilde yayınlanınca `ai-v2` sürümü gönderilir (mobil sürümü sabit tutuyor: önce haber ver).
  **Sağlayıcılar ve yedek (2026-12-01):** `AI_PRIMARY=deepseek:deepseek-flash` yapılırsa yedek kendiliğinden Groq'tur (bakiye bitmesi `402` → `no_balance`, hata, zaman aşımı ya da geçersiz çıktı → yedek). DeepSeek ön ödemelidir (`DEEPSEEK_API_KEY`); düşünme kipi `provider.ts`'te **her istekte kapalıdır**, sıkı şema yoktur (JSON kipi + biçim örneği). Bakiye `DEEPSEEK_LOW_BALANCE_USD` (varsayılan 1) altına inince ya da bitince `lib/ai/balance.ts` loga yazar ve `AI_ALERT_WEBHOOK_URL` (Slack/Discord/Telegram) varsa oraya gönderir. GET/POST yanıtlarındaki `provider` mobil ekranda küçükçe gösterilir. **Üretimde DeepSeek açık** (2026-12-01); gizlilik politikası DeepSeek ve Çin'de işlemeyi söyler. Web katılma ekranı metni (`join.aiConsent.detail`, `web-ai-v2`) güncel. **AÇIK:** mobil rıza metni (`ai-v1`) hâlâ yalnızca Groq diyor; eski sürümle verilmiş onaylar geçerli sayılıyor; hukuki görüş alınmadı; DeepSeek koşulları hassas veri ve çocuk verisi verilmemesini ister **DeepSeek'e yaş aralığı gönderilmez** (`digestForProvider`, 2026-12-01); ad, burç, İspanyolcada cinsiyet ve cevaplar gider, yedek Groq tam özeti alır. 18 yaş altını Groq'ta tutma YAPILMADI (ürün sahibinin kararı): DeepSeek açılırsa 13-17 yaş oyuncuların cevapları da oraya gider.
  Prompt değiştirirken `PROMPT_VERSION`'ı artır; model değiştirmeden önce `scripts/ai-playground.mjs` ile uydurma odalarla (3 dil) karşılaştır. Gerçek kullanıcı verisini
  ücretsiz OpenRouter (`:free`) modellerine ASLA gönderme. Testler: `node --no-warnings scripts/test-ai.mjs` (birim) ve
  `AI_ALLOW_TEST_OVERRIDE=1 npx next dev -p 3001` + `BASE=http://localhost:3001 node --no-warnings scripts/test-ai-commentary-api.mjs` (entegrasyon; gerçek modele gitmez).

### Abuse / rate limit (başlangıç limitleri)
- Aynı IP/IP-hash için saatte max **10**, günde max **50** oda oluşturma (anonim web ve `free` tier). `lite`+ kullanıcıda bunun yerine kullanıcı başına dakikada **5** (`action = create_room_burst`).
- Katılma denemesi: IP başına ve kullanıcı başına dakikada **10**; bulunamayan oda kodu: IP başına dakikada **10** (`rate_limits`, `action` = `join_attempt` / `room_miss`).
- Aynı oda için max **2** participant; oda dolunca `join_locked = true`.

---

## 10. Oyun Modları

### Secret Choice (Faz 1 — MVP önceliği)
- Soru: bir senaryo / davranış sorusu.
- Cevap seçenekleri sabittir: **Evet / Kararsız / Hayır** (`yes / unsure / no`).
- Oyuncu kendi seçeneğini verir, partner için aynı 3'ten birini tahmin eder.
- `question_options` kullanılmaz; seçenekler hardcode'dur.
- Veri formatı: `answer_value: { "value": "yes" }`.

### Prediction (Faz 1)
- Soru: senaryo bazlı, çoktan seçmeli (v2 setinde her soru tam **4** seçenekli; birbirinden net ayrışan tavırlar).
- Seçenekler `question_options` tablosundan çekilir.
- Oyuncu "sen ne yaparsın?" sorusuna kendi seçeneğini işaretler.
- Partner için "o hangisini seçer?" tahminini aynı seçenekler arasından yapar.
- Doğru/yanlış binary'dir; yakın tahmin yok.
- Veri formatı: `answer_value: { "option_id": "<question_options.id>" }`.

### Orderline (Faz 1)
- Soru: 4 kartı önem/tercih sırasına diz (v2 setinde her soru 4 kartlı).
- Kartlar `question_options` tablosundan çekilir; `sort_order` yalnızca görüntüleme sırasıdır.
- Oyuncu kartları kendi sıralamasına göre dizer (drag-and-drop veya sıra numarası seçimi).
- Partner için "o nasıl sıralar?" tahminini aynı kartlarla yapar.
- Doğru/yakın/yanlış kuralı Bölüm 6'daki tabloya göre uygulanır.
- Veri formatı: `answer_value: { "order": ["<option_id_1>", "<option_id_2>", ...] }`.
- `order` dizisinin 1. elemanı en tercihli / önemli karttır.

### Karma
- Oda oluşturulurken "Karma" modu seçilirse, `room_questions`'a Secret Choice +
  Prediction + Orderline soruları karışık olarak atanır (10 soru: 4 / 3 / 3; 5 soru: 3 / 1 / 1).
- Her soru ekranı `questions.mode` değerine göre doğru UI bileşenini render eder.
- Skor hesaplama: her soru kendi modunun doğru/yakın/yanlış kuralına göre değerlenir.

### Blöf (`rooms.game_mode = 'bluff'`; web yeni akışta, mobil güncellenecek)
- Secret Choice soruları (`questions.mode = secret_choice`) kullanılır, ayrı içerik yoktur; bu modda **yalnızca Evet / Hayır** vardır ("Kararsız" yok; sunucu reddeder). Soru eklerken Evet/Hayır sorularının iki seçenekle de cevaplanabilir olmasına dikkat et.
- **Üç adım (2026-12-01; eskisi aynı bilgiyi iki kez soruyordu):** (1) her soruya **tek dokunuşla** doğru cevap (`submit-turn` yalnızca `answerValue`; **tahmin yok**, kilitle düğmesi yok); (2) tüm cevaplar listelenir, oyuncu **sabit sayıda** (`lib/bluff-config.ts`: 5 soruda 2, 10 soruda 3) cevabı ters çevirir (`complete { lieQuestionIds }`; yoksa `LIE_REQUIRED`; sunucu `answers.shown_value`'ya yazar); (3) iki taraf bitince av: tam aynı sayıda cevap işaretlenir (`POST bluff-calls { suspects }`, tek istek, bir kez).
- **Tek skor yakalanan yalandır.** Sonuç ekranı tek sayfadır: av listesi gönderilince aynı cevaplar sırayla açılır, üstte iki oyuncunun x/N skoru ve turu kimin aldığı, altında kendi yalanların. **Geri ekleme:** soru başına tahmin, Yalan Kartı/hak sayacı, tanıtım ekranı, soru soru açılış/final ekranı, unvanlar, blöf sonucunda Okuma Skoru halkası ve istatistik kartları. Sayının **sabit** olması denge kuralıdır (serbest olsaydı "her şeye inan" ya da "az yalan" taktiği oluşurdu).
- **Veri:** tahmin satırları yalnızca avda yazılır (`predicted_value` = kararın ima ettiği gerçek cevap, `bluff_call` dolu). Okuma Skoru bu satırlardan hesaplanır: `results` anında hesaplar, `bluff-calls` saklanan değeri de günceller (geçmiş listesi için). Sonuç hazırlanırken blöf odasında tahmin yoktur (skor 0).
- **Kritik:** oyuncu avını bitirmeden karşı tarafın gerçek cevabından TÜREYEN hiçbir şey dönmez (`results` yalnızca gösterilen cevap; `history`/`overview` skoru `null` + `bluffPending` = oyuncunun hiç av kararı yok; AI yorumu `AI_MODE_UNSUPPORTED`). Okuma skorunu ya da cevapları gösteren yeni bir uç/alan eklersen blöf odalarında bu kuralı uygula; call görünümü `lib/bluff-view.ts`'te izinli alanlardan sıfırdan kurulur.
- Skor yalnızca sunucuda (`lib/bluff.ts`, `lib/bluff-view.ts`). `submit_bluff_calls` SQL fonksiyonu artık kullanılmıyor (migration yerinde durur).
- Katılma ekranında blöf odasında AI rızası/cinsiyet/doğum tarihi sorulmaz.
- Testler: `node --no-warnings scripts/test-bluff.mjs` (birim) ve `BASE=http://localhost:3001 node --no-warnings scripts/test-bluff-api.mjs` (entegrasyon + sızıntı testi: gösterilenler aynı, gerçekler farklı iki odada açılıştan önceki yanıtlar birebir aynı olmalı).

### Oda oluşturma ve soru seçimi (`POST /api/rooms/create`)
- Girdi: ad, `gameMode`, `questionCount` (5/10), `locale`, `relationshipType`,
  (opsiyonel) `categoryId`, (opsiyonel) `birthDate` (`YYYY-AA-GG`, kendi doğum tarihi; < 13 yaş `403 AGE_RESTRICTED`), (opsiyonel) `gender` (`female` | `male`; boş = belirtilmedi). **Yalnızca kurucunun bilgisi**: `partnerName`/`partnerGender`/`partnerBirthDate` gönderilse bile yok sayılır.
  **Oda oluşturma sayfası iki adımlı sihirbazdır (web + mobil görünüm; durum bileşende, sunucuya yalnızca son adımda tek istek):**
  **Adım 1 "Kimler oynuyor?"** (ilişki türü + "Sen" kartı: yalnızca ad; webde oda kurarken **cinsiyet ve doğum tarihi sorulmaz** (2026-11-27; web odalarında kullanım amacı yok). Bu alanlar yalnızca katılma ekranında, mobilden kurulmuş odada sorulur; mobil uygulama API'ye göndermeye devam eder) →
  **Adım 2 "Ne oynuyoruz?"** (kategori → oyun modu → soru sayısı + canlı özet). Tasarım **mobil uygulamadaki `create.tsx` ile aynıdır** (numaralı bölüm başlıkları, dolu kırmızı seçili kartlar, köşe seçim işareti, yatay kaydırmalı kategori kartları, "Popüler"/"İDEAL" rozetleri, özet kartı; parçalar `components/create/ui.tsx`).
  Geri tuşu 2. adımdan 1. adıma döner (`history.pushState({ createStep: 2 })`). **Taslak korunur:** sihirbaz durumu (adım, ad, ilişki türü, mod, kategori, soru sayısı) `sessionStorage` `gou_create_draft` anahtarında tutulur; sayfa yenilenince/başka sayfaya gidip dönünce kaldığı adımdan devam eder, oda kurulunca silinir, sekme kapanınca gider; sunucuya hiçbir şey gitmez (geri yüklenen değerler doğrulanır, listede olmayan kategori temizlenir). Mod seçicide beş mod vardır (Blöf "Yeni" rozetli, Sıralama'nın yanında; Karma altta tam genişlikte, webde soluk/pasif, "Mobilde"). **Sahne modu webde yoktur** (2026-11-27'de arayüzden ve koddan kaldırıldı; yalnızca mobil için planlı).
- Kategori seçimi **yatay kayan kartlardır** (`components/create/Carousel.tsx`: dokunmatikte kaydırma, masaüstünde yan ok düğmeleri; hiçbir ekranda alt alta sarmaz); ilk kart "Karışık Sürpriz" (kategori yok, varsayılan). Kategoriler sayfa
  açılırken bir kez çekilir, tür değişince istemcide filtrelenir; sunucu yine de uyumu doğrular
  (uyumsuzsa `INVALID_PAYLOAD`).
- **Soru havuzu:** oda diline ait + aktif + **ücretsiz** + **ilişki türüne uygun** kategoriler.
  Seçilen kategori önceliklidir; yetmezse **yalnızca aynı güvenli havuzdan** tamamlanır (başka türün
  sorusu ve premium kategori hiçbir zaman karışık havuza girmez). Hâlâ yetmezse `tr` havuzuna düşülür.
- Tüm havuz çekilip **gerçekten rastgele** seçilir (sıralamasız `limit(n)` her zaman aynı ilk satırları
  döndürür; kullanma).
- Kategoriler (v2): `friend_test`, `wild_scenarios`, `social_life` (yalnızca Kanka); `first_date`,
  `romance` (yalnızca Sevgili); `future`, `home_money` (yalnızca Evli); `communication`,
  `lifestyle`, `values` (üçü); `bold` (Sevgili + Evli, **premium**, 18+; şu an gizli, sunulmuyor).

---

### Solo oyun: Red Flag Mayın Tarlası (web canlı; mobil planlı)
- Tek kişilik, 3×3 kapalı kart; her kartta bir durum ve **Green / Yellow / Red Flag** seçimi. **Doğru cevap yoktur**:
  sonuç yalnızca dağılımdan türeyen **tolerans profili**dir (`lib/solo.ts`: `computeProfile`; tolerans =
  `(green×2 + yellow) / 18`). **Arketip yoktur**; karnedeki başlık + tek cümlelik yorum yalnızca **Red sayısına (0-9)**
  göre sabittir (`solo.verdicts.<red>` → `title` + `line`, TR/EN/ES). Merak uyandırıcı ve hafif mizahi, kullanıcıyı
  yargılamaz/teşhis koymaz. Share kartı, link önizlemesi ve WhatsApp metni de aynı başlığı kullanır.
- **Setler (deste):** Oyun rastgele değil, **sabit setlerle** oynanır; böylece aynı setteki toleranslar karşılaştırılabilir.
  Her set 9 sabit kart (sabit sıra), 6 temanın tamamını kapsar, ton (sağlıklı/gri/endişe verici) dengelidir. İki kategori:
  **Arkadaşlık** (`friend-101…107`) ve **Sevgili** (`romantic-101…107`). **Webde her kategoride
  yalnızca 101** (`WEB_PACK_NUMBERS = [101]`); 102-107 yalnızca mobilde (günlük set havuzu; web `start` çağrısı `403 PACK_UNAVAILABLE`). Set listesi/uygunluk: `lib/solo.ts` (`PACKS`,
  `WEB_PACK_NUMBERS`). Arkadaşlık setlerinde romantik çağrışım yoktur (check-solo denetler). Yeni set eklerken
  senaryoları `seeds/solo/red-flag-sets2.ts` biçiminde (`add(pack, pos, tema, ton, tr, en, es)`; `n` tema başına otomatik, mevcut sırayı değiştirme) ekle,
  `lib/solo.ts` `PACK_NUMBERS`'a numarayı ekle, `check-solo` → yeni bir ekleme migration'ı üret (`build-solo-sets2-migration.mjs` örnek) ve (webde açacaksan) `WEB_PACK_NUMBERS`.
  Günlük set havuzu veritabanında 9 aktif senaryosu olan setlerden okunduğu için başka kod değişikliği gerekmez.
  **Denge kuralı (check-solo zorlar):** her sette 6 tema + 3 ekstra, ton 3 sağlıklı / 3 gri / 3 endişe verici, üst üste 3 aynı ton ve ardışık aynı tema yok, ilk kart endişe verici değil;
  104-107'de kategori başına her tema 6 kez (2H/2G/2C).
- İçerik: `seeds/solo/red-flag.ts` (+ `red-flag-packs.ts`, `red-flag-sets2.ts`) — 137 senaryo, **126 aktif** (14 set × 9: kategori başına 7), 11 emekli (pasif, silinmez;
  geçmiş oturumlar kimliklerine başvurabilir). 6 tema: `boundaries`, `trust`, `communication`, `jealousy`,
  `money_lifestyle`, `respect`. TR/EN/ES, **ikinci tekil kişi** ("Sevgilin…", "your partner…", "tu pareja…") ile
  cinsiyetsiz yazılır. Denetim: `node scripts/check-solo.mjs`.
  Migration'lar: `20260605000000_solo_red_flag.sql` (ilk), `20260607…_deactivate_money_1.sql`,
  `20260608000000_solo_packs.sql` (`build-solo-packs-migration.mjs`: pack_key/pack_position, oturumda pack_key, 5 yeni senaryo, emekliler).
- Veri: `solo_scenarios` ve `solo_sessions` (ayrı model; `questions`'a **karıştırma**). Sunucu seçilen setin 9 kartını
  sabit sırayla döndürür (`pack_position`), oturuma `pack_key` yazar; cevaplar kart geçişlerinde sunucuya gitmez. Cevaplanan kartlar **düzenlenebilir** (karta dokun → seçimi değiştir); 9/9 olunca
  otomatik gönderilmez, kullanıcı **"Tamamlandı"** butonuna basınca tek `complete` isteğiyle DB'ye yazılır.
  API: `POST /api/solo/red-flag/start` (gövdede `pack` zorunlu), `POST /api/solo/[sessionId]/complete`.
- **Web:** anonim (token), **her sette 1 oyun** (`localStorage` `gou_solo_redflag_packs`, set anahtarına göre); oynanmış sete
  tekrar girince kayıtlı karne gösterilir. Giriş ekranında yan yana iki kategori kartı (Sevgili solda, Arkadaşlık sağda; her biri sabit 101 seti, tek seçim, açılır liste yoktur). Yarım kalan oyun
  `gou_solo_redflag_pending_packs` ile saklanır (sayfa yenilenince aynı oturum/cevaplar devam eder, bitince silinir); bu istemci tarafı bir UX katmanıdır, çerez/depolama temizlenirse yeniden oynanabilir; AI düğmesi pasif ("Mobil uygulamada"). Coin yoktur.
- **Mobil:** giriş zorunlu (`platform: "mobile"` + Bearer JWT, yoksa 401); oturum `user_id`'ye bağlanır. **Günlük set (yalnızca mobil):** serbest set
  seçimi yok; `start` `{ category, timezone }` ile çağrılır, sunucu o günün setini seçer (`lib/solo-daily.ts` saf mantık: set günü = kullanıcının
  `timezone`'daki yerel takvim günü, gece yarısı değişir; `lib/solo-daily-server.ts`: havuz = 9 aktif senaryosu olan setler, `pickDailyPack` = `gün mod N`,
  dünün setiyse bir sonrakine kayar, seçim `solo_daily_sets`'e yazılıp sabitlenir; yeni set içeriği eklemek kod değişikliği gerektirmez). Aynı gün aynı
  kategori yalnızca bir kez tamamlanır (`409 ALREADY_PLAYED_TODAY`, kısmi benzersiz indeks). `GET /api/solo/red-flag/today` bugünün durumunu verir.
  **Web günlük kipe girmez** (`403 DAILY_MOBILE_ONLY`); web serbest `pack` kipinde, eskisi gibi. **Coin ödülü +25, set günü başına YALNIZCA BİR KEZ**
  (ref `daily:<set_date>`; iki kategoriyi de oynayan ikinci oyunda coin yok), serbest `pack` kipinde ödül yok; sunucuda `complete` içinde verilir
  (istemci "bitirdim" diyemez). `DAILY_ANCHOR_DATE` (`lib/solo-daily.ts`) set numarasının (#1) başladığı gündür: çıkış tarihine göre ayarla.
  Yanıtta `reward: { earned, balance?, reason? }` (`already_rewarded`). Test: `node --no-warnings scripts/test-solo-daily.mjs` (birim) ve
  `BASE=http://localhost:3001 node --no-warnings scripts/test-solo-daily-api.mjs` (entegrasyon). Geçmiş: `GET /api/users/solo-history` (+ `/[sessionId]`). AI analizi 250 coin (önce düş, LLM hatasında iade, oturum başına cache): `GET/POST /api/solo/{sessionId}/ai-analysis` (bkz. §9 "Solo AI analiz" ve `docs/API_SPEC.md` §10d).
  AI'a yalnızca ilk isim (opsiyonel), 9 senaryo metni + bayrak + `insight_tag` ve dil gider; cinsiyet/e-posta
  gitmez ve oyun girişinde **hiçbir şey sorulmaz**.
- **Karne ekranı:** Red sayısına göre sabit başlık + cümle, mini ızgara, **Story görseli**, **WhatsApp'ta paylaş**
  (`wa.me` ile başlık + emoji ızgara + paylaşım linki), **"Cevaplarına göz at" kartı** (iki kişilik sonuç ekranındaki
  "Cevapları Gör" ile aynı dil: tıklayınca 9 kartın senaryo metni ve seçilen bayrak kart kart açılır; `localStorage`
  kaydında `details`/`sessionId`/`token` tutulur), pasif AI düğmesi, mobil CTA ve **sayfanın en sonunda "Ana sayfaya dön" butonu** (üstte geri butonu yok).
  "Sonucumu kopyala" kaldırıldı.
- (API; web artık kullanmıyor) Geri bildirim solo oturumuna da bağlanabilir: `POST /api/feedback` gövdesinde `soloSessionId` (token oturumun
  `token_hash`'ine karşı doğrulanır, oturum `completed` olmalı); `feedback.solo_session_id` unique, `feedback.game`.
  Metrik görünümünde `source` (`duo` / `solo_red_flag`).
- Dev sunucusunda (Turbopack) yeni Tailwind sınıfları bazen CSS'e girmez (ör. `w-9` boyutsuz görünür); üretim derlemesi
  doğrudur. Şüphede `next build && next start` ile doğrula.
- Paylaşım: `GET /api/solo/red-flag/card?g=<9 harf G/Y/R>&l=<dil>[&p=<set>][&q=<G|Y|R><senaryo id>,…][&fmt=og]` (`next/og`, 1080×1920;
  küçük ızgara + her bayraktan bir soru/cevap kartı (`q`, metin DB'den); `fmt=og` yatay 1200×630 link önizlemesi). Paylaşım linki `…/solo/red-flag?s=<kod>&p=<set>` — önizleme gönderenin karnesini gösterir (kişisel
  veri yok). Satori `React.Fragment` desteklemez (görselde `<g>`/`<div>` kullan). **Üretim hattı (hız için, `next/og` DEĞİL):** Satori yerleşimi (SVG) yapar, yerel `@resvg/resvg-js` rasterleştirir (Next'in WASM resvg'sinden ~3 kat hızlı; sıcak ~110 ms, `q` ile ~190 ms; `serverExternalPackages` + `satori@0.29.0` ve `resvg-js` sürümleri sabit). `font: { loadSystemFonts: false }` zorunlu (açıkken her istek yüzlerce ms tarama yapar). Fontlar `public/fonts/Quicksand-{500,700}.ttf`: Google'ın latin + latin-ext alt kümelerinin TEK dosyada birleştirilmiş hali (Satori aynı aileye kayıtlı iki dosya arasında harf bazında geçiş yapmaz; ş/ğ/İ kutucuk çıkar), dosyadan bir kez okunup bellekte tutulur (`outputFileTracingIncludes`). Senaryo metinleri sıcak örnekte 1 saat bellekte önbelleklenir. Yanıtta `Server-Timing` (fonts, db, layout, raster, png, render, total) vardır: yeni bir kart değişikliğinde `next build && next start` ile ölç. Çıktıyı eski görüntülerle piksel piksel karşılaştır (kenar anti-aliasing farkı normaldir, kutucuk/kayma değildir).
- Giriş noktaları: landing bölümü (`#tek-basina`), üst menüdeki "Solo" bağlantısı, footer, iki kişilik **bekleme** ve **sonuç**
  ekranlarında kapatılabilir `SoloPromoCard`. Oda oluşturma akışına **eklenmez** (oda modu değildir).
- Erişilebilirlik: bayraklar renk + ikon + etiket; açık kart `dialog` (Escape, odak); `prefers-reduced-motion` saygı.

---

## 11. Geliştirme Fazları

Ayrıntılı durum için `docs/PRD.md` Bölüm 21 esas alınır. Özet:

- **Web (tamamlandı, canlıda):** landing (4 adımlı "nasıl çalışır", sayfa sonunda SSS, footer), oda oluşturma
  (ilişki türü + kategori), 4 oyun modu (Secret Choice, Prediction, Orderline, Karma), birleştirilmiş tur,
  soft realtime, server-side sonuç, sonuç ekranı, 3 dil, premium kategori
  kilidi (mobile yönlendirme), soru seti v2, ilişki türüne duyarlı metinler, metrik görünümleri.
- **Mobil (devam ediyor, ayrı repo):** giriş zorunlu (Google/Apple), coin + tier modeli, IAP, geçmiş,
  push, deep link, hesap silme, AI yorum. İş listesi: `gameofus-mobile/tasklist.md`.
- **Sıradaki web işleri:** satın alma ve reklam doğrulamasının gerçek hesaplarla denenmesi (RevenueCat, AdMob), doğum tarihi/yaş
  doğrulama (yalnızca mobil gerektirdiğinde), Android universal link dosyası (`assetlinks.json`; iOS tarafı
  `/.well-known/apple-app-site-association` yayında, kimlik `B9K63ZPD7Z.app.gameofus`, desenler dil önekli ve öneksiz davet linklerini kapsar),
  sonuç paylaşım kartları.
- **Sonraya:** PWA install prompt, admin panel, eski anonim oda temizleme job'u, HttpOnly cookie hardening.

---

## 12. Klasör & İçerik Konvansiyonları

### Soru seti (v2) — tek doğruluk kaynağı: `seeds/v2/`
| Yol | İçerik |
|---|---|
| `seeds/v2/<kategori>.ts` | Bir kategori: 30 soru (mod başına 10), her soru TR/EN/ES + `tag` |
| `seeds/v2/helpers.ts`, `types.ts` | `sc()` / `pr()` / `ol()` yardımcıları ve tipler |
| `scripts/check-questions.mjs` | Yapı denetimi (adet, 4 seçenek, yinelenen metin, uzunluk, eksik dil), **Kanka romantik-çağrışım denetimi** ve ilişki türü başına havuz denetimi (her modda ≥ 10) |
| `scripts/build-questions-migration.mjs` | Seed → `supabase/migrations/*_questions_v2_*.sql` (belirlenimci UUID v5 kimlikler) |
| `scripts/export-questions-md.mjs` | İnceleme belgeleri: `docs/questions-v2-{tr,en,es}.md` |
| `scripts/build-icon-font.mjs` (`npm run icons`) | Kullanılan ikonlardan font alt kümesi |
| `scripts/build-ai-tag-map.mjs` | Soru etiketi → tema eşlemesi (`lib/ai/tag-themes.ts`, AI yorum için; soru/etiket eklenince yeniden çalıştır) |
| `scripts/test-room-code.mjs`, `scripts/test-room-code-api.mjs` | Oda kodu testleri: birim (normalize/biçim/üretim; `node scripts/test-room-code.mjs`) ve entegrasyon (sunucu + `.env` ile: kanonikleştirme, tek tip `ROOM_NOT_FOUND`, hız limitleri, `ROOM_WEB_ONLY`, `ROOM_FULL`, `ROOM_EXPIRED`; `BASE=http://localhost:3001 node scripts/test-room-code-api.mjs`) |
| `public/guides/{tr,en,es}.json`, `scripts/check-guides.mjs` | **Kılavuzlar** (özel gün için önerilen oda oyunları; statik dosya, API/DB yok, herkese açık, kilidi mobil hesaplar). `npm run build` `check-guides` ile başlar (hata → deploy durur); kategori her `relationshipTypes` değerine uygun ve premium olmayan olmalı; metin, kod ve dokümanlarda üçüncü taraf terapist/enstitü/yöntem adı kullanılmaz; ayrıntı `docs/API_SPEC.md` §10e |
| `seeds/solo/`, `scripts/check-solo.mjs`, `scripts/build-solo-migration.mjs`, `scripts/build-solo-sets2-migration.mjs`, `scripts/export-solo-md.mjs` | Solo oyun senaryoları, denetimi, migration üretimi, `docs/solo-red-flag-{tr,en,es}.md` dökümü |

İş akışı: seed'i düzenle → `node scripts/check-questions.mjs` → `node scripts/build-questions-migration.mjs`
→ migration'ları sırayla çalıştır. Üretilen migration dosyalarını **elle düzenleme**.
Migration tasarımı: şema+kategoriler → sorular **pasif** eklenir (4 parça) → son adım sayıları doğrular,
eskileri pasife alır, yenileri aktifleştirir (atomik). Eski seed dosyaları (`seeds/questions.ts` vb.) ve
`20260525130000_seed_questions.sql` tarihsel referanstır; aktif set v2'dir.

### `questions` / `categories` locale yapısı
- Her soru `question_text` + `locale` ile tutulur; aynı sorunun dilleri `translation_group_id` ile
  bağlıdır. Kategori satırları da dil bazlıdır (`unique(slug, locale)`).
- Oda oluşturulurken `rooms.locale` ile eşleşen satırlar seçilir.

### Arayüz metinleri
- next-intl ile TR/EN/ES: `messages/tr.json`, `en.json`, `es.json` (üçü birlikte güncellenir).
- Karşı oyuncuya atıf yapan metinlerde `rel` ICU select kalıbı kullan (bkz. Bölüm 1).

### Dokümanlar
`docs/PRD.md` (ürün), `docs/ARCHITECTURE.md`, `docs/API_SPEC.md`, `docs/DATABASE_SCHEMA.md`,
`docs/GAME_LOGIC.md`, `docs/SEED_QUESTIONS.md` … Not: PRD ve bu dosya güncel tutulur; diğer
`docs/*` dosyaları bazı bölümlerde geride kalmış olabilir — çelişkide PRD → bu dosya → kod sırasıyla bak.

---

## 13. AI Ajanı İçin Genel Hatırlatmalar

- Yeni kod yazmadan önce ilgili PRD bölümünü ve bu dosyadaki kuralları kontrol et.
- Performans kurallarına (Bölüm 7) aykırı bir veri akışı önerme; özellikle soru geçişinde DB'ye
  gitme ve cevap+tahmini ayrı request'lere bölme.
- Kritik işlemleri (cevap/tahmin/sonuç/premium) client'ta hesaplama; server-side endpoint kullan.
- Partner verisini reveal öncesi expose edecek hiçbir sorgu/Realtime aboneliği ekleme.
- Token'ı URL'de taşıma, DB'de plaintext tutma.
- Agresif satış, geri sayım veya manipülatif metin üretme; ton sıcak ve yargılayıcı olmayan
  olmalı. Geri bildirim anketi ekleme; paylaşım/etiketleme çağrısını, özellik yokken ekleme.
- Soru eklerken/değiştirirken `scripts/check-questions.mjs`'i çalıştır; Kanka'ya açık hiçbir soruda
  romantik çağrışım olmamalı. Soruları **silme**, pasife al.
- Soru seçiminde ilişki türünü ve premium durumunu yok sayan bir sorgu yazma; tüm havuzu çekip karıştır.
- UI metnine "partner" yazma; `rel` select kalıbını kullan. Yeni ikon adı ekledinse `npm run icons`.
- API route'larında bağımsız Supabase sorgularını `Promise.all` ile paralel çalıştır; önce kritik
  yazmanın başarısını gerektiren adımları (ör. sonuç satırı → oda durumu) sıralı bırak.
- Oyun ekranı (`GameScreen`) ölçüleri mobil uygulamayla aynı tutulur: soru metni `headline-sm` (20px; masaüstünde `headline-md`), bölüm kartları `p-4`/`rounded-[24px]`, Evet/Kararsız/Hayır **tek satırda 3 düğme** (`py-3.5`, 16px), Senaryo/Sıralama satırları `py-3`/`py-2.5` ve 16px, kilitle düğmesi `h-14` ve 18px. Büyütme; mobilde ekrana sığması öncelik. Soru, mobildeki gibi mod rozetli (**"SORU n/N · MOD"**) beyaz bir kartta durur. Bölüm başlıkları karşı oyuncunun **adını** kullanır (katıldıktan sonra bilinir; `partnerName` prop'u): "Deniz ne cevap verir?", "Kendi cevabın — Deniz görmez"; ad yoksa `rel` kalıpları (ad kalıpları ek gerektirmeyecek biçimde yazılır: Türkçe ünlü uyumu/ek sorunu olmasın). Evet/Kararsız/Hayır mobille aynı renk dilini kullanır (yeşil / turuncu / kırmızı; seçili = renkli çerçeve + dolgu + tik), seçilmemişler ince çerçeveli. Kendi cevabını verince partner bölümü ekranın altında kalıyorsa sayfa oraya yumuşakça kayar (soru başına bir kez).
- Oyun sayfalarında mobilde header sabit değildir ve her yeni soru ekranı sayfa başından açılır
  (`scrollTo(0)`); bu davranışı bozma.
- Test odaları açarken katılımcı adını `TEST-` ile başlat (metrik görünümleri bunları hariç tutar);
  oda oluşturma saatte 10 sınırına tabidir.
