# API_SPEC.md — Game of Us

Next.js API route sözleşmeleri. **Gerçek davranışın kaynağı `app/api/**` kodudur**; bu doküman onların
özetidir. Web ve mobil (ayrı repo) aynı route'ları kullanır.

---

## 1. Genel Kurallar

- Tüm route'lar CORS destekler (`OPTIONS` → 204; `GET, POST, OPTIONS`; `Content-Type, Authorization`).
- Kritik işlemler (cevap/tahmin yazma, sonuç hesaplama, anket, token doğrulama) **server-side**'dır
  (service role). Client Supabase'e doğrudan yazmaz.
- **Kimlik:** `participant_token` (ham değer client'ta; DB'de yalnızca SHA-256 `token_hash`). Token'ı
  `Authorization: Bearer <token>` başlığıyla gönder (web ve mobil okuma uçlarında `state`/`results` bunu kullanır); yazma uçlarında gövde
  (`participantToken`) kabul edilir. `GET` isteklerinde `?participantToken=` yalnızca **eski istemciler için geçici yedektir** (URL'ler
  proxy/CDN günlüklerine düşer; yeni istemci kullanmaz, mobil build'ler güncellenince kaldırılır). Token DB'de plaintext tutulmaz.
- Expire olmuş odada yazma ve okuma reddedilir (`ROOM_EXPIRED`).
- **Oda kodu (`roomCode`):** linkteki kod ile elle yazılan kod **aynı değerdir** (ayrı kısa kod/takma ad yok). Yeni odalar **6 karakter** (charset `ABCDEFGHJKMNPQRSTUVWXYZ23456789`: 0/1/I/L/O yok; ≈887 milyon olasılık, modulo yanlılığı olmayan üretim); eski odalar 8 karakterlidir ve geçerli kalır. `[roomCode]` alan **tüm uçlar** (join, state, submit-turn, complete, results; ayrıca `feedback` gövdesindeki `roomCode`) kodu **normalize eder**: harf boyutu, tire, boşluk ve diğer işaretler yok sayılır, büyük harfe çevrilir (`k7m-2pq`, `K7M 2PQ`, `K7M2PQ` → `K7M2PQ`; `lib/room-code-utils.ts` → `normalizeRoomCode`). Yanıtlardaki `roomCode` her zaman kanonik biçimdir. Ayrı bir "kodu çözümle" ucu yoktur: istemci kodu normalize edip doğrudan `join`'e gönderir.
- **Kötüye kullanım sınırları (kod kısa olduğu için):** (1) `POST /rooms/{roomCode}/join` her deneme sayılır: **IP başına ve (giriş yapmışsa) kullanıcı başına dakikada 10**, aşılırsa `429 RATE_LIMITED`. (2) **Oda varlığı sızmaz.** Herkese açık uçlarda (`join`, `state`; link önizlemesi için oda zaten görünür) bulunamayan kod `404 ROOM_NOT_FOUND` ("Oda bulunamadı."). **Token gerektiren uçlarda (`results`, `submit-turn`, `complete`, `feedback`) "oda yok" ile "token yanlış" birebir aynı yanıtı verir: `403 INVALID_TOKEN` ("Geçersiz token.")**; oda durumları (`ROOM_EXPIRED`, `RESULT_NOT_READY`, `ALREADY_SUBMITTED`…) yalnızca kimlik doğrulandıktan **sonra** söylenir. (Geçersiz/süresi dolmuş JWT her durumda `401 UNAUTHORIZED`.) Başarısız denemeler (bulunamayan kod ya da yanlış token) aynı IP'den dakikada 10'u geçerse `429 RATE_LIMITED`; başarılı aramalar sayılmaz. (3) Oda dolunca `join_locked = true`; dolu odaya ikinci kişi `400 ROOM_FULL`. (4) Süresi dolan oda `400 ROOM_EXPIRED`.
- Partnerin cevabı tahmin kilitlenmeden ve sonuçlar hazır olmadan **ham şekilde dönmez**.
- Hata biçimi (HTTP 4xx/5xx):

```json
{ "error": { "code": "ROOM_EXPIRED", "message": "Bu odanın süresi dolmuş." } }
```

Hata kodları: `ROOM_NOT_FOUND` (404), `ROOM_EXPIRED` (400), `ROOM_FULL` (400), `ROOM_WEB_ONLY` (403), `INVALID_TOKEN` (403), `ALREADY_SUBMITTED`,
`QUESTION_NOT_FOUND` (404), `RESULT_NOT_READY`, `LIE_REQUIRED` / `LIE_LIMIT` (blöf modu), `AI_MODE_UNSUPPORTED` (403), `RATE_LIMITED` (429), `INVALID_PAYLOAD`, `INTERNAL_ERROR` (500).

---

## 2. Endpoint Listesi

```txt
GET  /api/categories?locale=&relationshipType=
POST /api/rooms/create
POST /api/rooms/[roomCode]/join
GET  /api/rooms/[roomCode]/state
POST /api/rooms/[roomCode]/submit-turn
POST /api/rooms/[roomCode]/complete
GET  /api/rooms/[roomCode]/results
POST /api/rooms/[roomCode]/bluff-calls   (yalnızca blöf modu; blöf avı kararları)
POST /api/feedback
POST /api/solo/red-flag/start
POST /api/solo/[sessionId]/complete
GET  /api/solo/[sessionId]/ai-analysis   (mobil, Bearer JWT; AI analiz durumu, ücretsiz)
POST /api/solo/[sessionId]/ai-analysis   (mobil, Bearer JWT; 250 coin, satın al + üret)
GET  /api/solo/red-flag/card?g=&l=&p=&q=&fmt=
GET  /api/users/me                (mobil, Bearer JWT)
GET  /api/users/overview          (mobil, Bearer JWT; me + history + soloHistory + aiReports + soloToday tek istekte, ETag)
GET  /api/users/history           (mobil, Bearer JWT; oda geçmişi, son 90 gün; düz dizi)
GET  /api/users/solo-history      (mobil, Bearer JWT; + /[sessionId])
DELETE /api/users/history/[roomCode]            (mobil; oyunu listeden kaldır, yumuşak silme)
DELETE /api/users/solo-history/[sessionId]      (mobil; solo oyunu listeden kaldır)
DELETE /api/users/ai-reports/room/[roomCode]    (mobil; oda AI yorumunu "Analizlerim"den kaldır)
DELETE /api/users/ai-reports/solo/[sessionId]   (mobil; solo AI analizini "Analizlerim"den kaldır)
POST /api/users/coins/spend       (mobil, Bearer JWT)
POST /api/users/coins/earn        (mobil, Bearer JWT; reklam ödülü AD_SSV_ENFORCE ile SSV doğrulamalı)
POST /api/iap/verify              (mobil, Bearer JWT; satın almayı doğrula + uygula, bkz. §10a "Satın almalar")
POST /api/iap/restore             (mobil, Bearer JWT; satın alımları geri yükle, bkz. §10a "Satın almalar")
GET  /api/users/purchases         (mobil, Bearer JWT; satın alma geçmişi, düz dizi, ETag)
GET  /api/ads/ssv                 (kimliksiz; AdMob ödüllü reklam SSV geri çağrısı, Google imzalı)
```

Statik dosya (API değil): `GET /guides/{tr|en|es}.json` — özel gün kılavuzları, kimlik gerekmez (bkz. §10e). `GET /app-ads.txt` — AdMob yetkili satıcı satırı
(`ADMOB_PUBLISHER_ID` ortam değişkeninden; tanımlı değilse 404). `GET /.well-known/apple-app-site-association` — iOS evrensel bağlantılar (aşağıya bkz.).
Yasal sayfalar ve mağaza bağlantıları: §10f.

Ayrı bir `calculate-results` endpoint'i **yoktur**: sonuç, ikinci oyuncu `complete` çağırdığında aynı
istek içinde hesaplanır. Ödeme yalnızca mobilde (RevenueCat) ve `POST /api/iap/verify` ile doğrulanır; Lemon Squeezy webhook'u **kullanılmaz**.

---

## 3. `GET /api/categories`

Sorgu: `locale` (`tr|en|es`, varsayılan `en`), opsiyonel `relationshipType` (`friend|dating|partner`;
geçersizse `INVALID_PAYLOAD`). Verilirse yalnızca o türe uygun kategoriler döner.

```json
[
  { "id": "uuid", "name": "Kanka Testi", "slug": "friend_test", "is_premium": false,
    "sort_order": 1, "relationship_types": ["friend"], "min_tier": "free", "min_age": 0, "locked": false }
]
```

`min_tier` (`free|lite|premium`) kategoriye erişim için gereken paket, `min_age` asgari yaş (Cesur = 18). **`locked`**: bu
istemci kategoriyi seçemez. Anonim web'de `min_tier ≠ free` olanlar kilitlidir (mobile yönlendirme); `Authorization: Bearer
<Supabase JWT>` ile kullanıcının tier'ına göre hesaplanır (`premium` ≥ `lite` ≥ `free`; tier yalnızca yükselir). Yaş koşulu
(`min_age`) burada değil, oda kurarken doğrulanır.

**Satışta olmayan paketin kategorileri dönmez:** `premium` satılmadığı için `min_tier = premium` (Cesur Sorular) listede **yoktur** (herkes için); oda kurmada da `400 INVALID_PAYLOAD` (`PREMIUM_TIER_ON_SALE`, `lib/tier.ts`).

Web, kategorileri sayfa açılırken bir kez (tür filtresi olmadan) çekip tür değişince **istemcide**
filtreler; sunucu uyumu `rooms/create`'te yine doğrular.

---

## 4. `POST /api/rooms/create`

Oda ve owner participant oluşturur, soruları seçip `room_questions`'a yazar.

```json
{
  "displayName": "Sefa",
  "gameMode": "mixed",
  "questionCount": 10,
  "locale": "tr",
  "relationshipType": "friend",
  "categoryId": "uuid",
  "birthDate": "1990-01-31",
  "gender": "female"
}
```

Doğrulama:

- `displayName` zorunlu. `gameMode`: `secret_choice | prediction | orderline | mixed` (geçersizse `secret_choice`).
- `questionCount`: 5 veya 10 (aksi halde 5). `locale`: oda dili (varsayılan `en`).
- `relationshipType` **opsiyonel** (alanı göndermeyen eski mobil build'ler için); gönderilirse
  `friend|dating|partner` olmalı, yoksa `INVALID_PAYLOAD`. Gönderilmezse oda `null` türle kurulur.
- `categoryId` opsiyonel. Hem `categoryId` hem `relationshipType` varsa kategori o türe uygun olmalı
  (`categories.relationship_types`), yoksa `INVALID_PAYLOAD`.
- Hız sınırı (`429 RATE_LIMITED`): anonim web ve `free` tier için IP hash'e göre saatte 10 / günde 50 oda; `lite`+ kullanıcı için bunlar uygulanmaz, yalnızca **kullanıcı başına dakikada 5** (bot koruması; eşzamanlı isteklerde de en fazla 5 geçer, aynı anda çok istek gelirse hepsi reddedilebilir).
- **Karma Tur ve 10 soru kilidi (giriş yapmış her istek):** Bearer JWT'li istekte (`platform` alanı gönderilse de gönderilmese de) `gameMode: "mixed"` yalnızca `lite`/`premium` kullanıcıya açıktır; `free` tier → `403 TIER_REQUIRED`
  ("Karma Tur modu Lite paket gerektirir."), 10 soruluk set kuralıyla aynı yerde, **coin düşümünden önce**. Diğer modlar (`secret_choice | prediction | orderline`)
  ücretsizdir. Web'in anonim akışı (JWT yok) değişmez: sunucu orada `mixed`'i yine kabul eder; web arayüzü modu "Mobilde" diye soluk/pasif gösterir.
  Yalnızca yeni oda kurmayı etkiler: daha önce açılmış Karma Tur odaları (`rooms.game_mode = 'mixed'`) oynanmaya ve katılıma devam eder (kilit `join`/`state`/`submit-turn`'de yoktur).
- **Satışta olmayan kategori:** `min_tier = premium` kategori (Cesur) hiçbir istekte seçilemez → `400 INVALID_PAYLOAD`. Aşağıdaki paket ve yaş kuralları sunulan kategoriler içindir (Cesur satışa dönünce onun için de geçerli olur).
- **Paket kilidi (mobil):** kategorinin `min_tier`'ı `free` değilse yalnızca giriş yapmış ve tier'ı yeterli kullanıcı seçebilir;
  anonim web veya yetersiz tier → `403 TIER_REQUIRED`. Coin düşümünden **önce** kontrol edilir.
- **Yaş koşulu:** `min_age > 0` olan kategoride (Cesur = 18) `relationshipType` zorunlu (kategori yalnızca `dating|partner`),
  **kurucu** (`birthDate` gövdede ya da profilden `users.birth_date`) asgari yaşta olmalı: tarih eksikse `400 AGE_VERIFICATION_REQUIRED`,
  küçükse `403 AGE_RESTRICTED`. Tarihler `YYYY-AA-GG`; geçersiz/gelecek → `INVALID_PAYLOAD`. `birthDate` (web ve mobil, opsiyonel) oyuncunun kendi doğum tarihidir: `participants.birth_date`'e yazılır (odayla birlikte silinir); mobilde ayrıca profile yazılır. **Asgari yaş 13**: daha küçük tarih `403 AGE_RESTRICTED` (oda açılmaz, tarih saklanmaz). **Karşı
  oyuncunun yaşı katılırken** doğrulanır (bkz. `join`). Oda yalnızca kurucunun bilgisini alır: `partnerName`, `partnerGender`,
  `partnerBirthDate` gönderilse bile **yok sayılır** (başkasının verisi toplanmaz; eski istemciler kırılmaz).
- **Cinsiyet (opsiyonel):** `gender` (kurucunun kendisi) `female` | `male`; boş/geçersiz = belirtilmedi (hata vermez). `participants.gender`'a
  yazılır (yalnızca bu oda için; profile yazılmaz). Karşı oyuncu katılırken (`POST /api/rooms/{roomCode}/join`) gövdede kendi `gender`'ını
  gönderebilir (gerektiğinde: sahne/AI).

**Soru seçimi:** Havuz = oda dili + `is_active` + ücretsiz + ilişki türüne uygun kategoriler. Seçilen kategori
önceliklidir; yetmezse yalnızca aynı havuzdan tamamlanır, hâlâ yetmezse `tr` havuzu. Tüm havuz çekilip
rastgele seçilir. Karma: 10 soruda 4 Secret Choice / 3 Prediction / 3 Orderline (5 soruda 3 / 1 / 1).
**Blöf (`gameMode: "bluff"`):** sorular Secret Choice havuzundan gelir (odadaki soruların `mode` değeri `secret_choice`; ayrımı `room.gameMode` yapar). Ücret,
kategori ve 10 soru kuralı diğer modlarla aynıdır; paket kilidi yoktur.

```json
{
  "roomCode": "X7K2P9QM",
  "roomUrl": "https://gameofus.app/game/room/X7K2P9QM",
  "participant": { "id": "uuid", "role": "owner", "displayName": "Sefa", "token": "raw-participant-token" }
}
```

Yanıt `201`. `roomUrl` `APP_BASE_URL` ortam değişkeninden üretilir; istemci paylaşım linkini kendisi de
`/<roomLocale>/game/room/<roomCode>` biçiminde kurar.

---

## 5. `POST /api/rooms/[roomCode]/join`

```json
{ "displayName": "Esra", "participantToken": "optional-existing-token" }
```

- Token geçerliyse mevcut participant aynı token ile döner (cihaz yeniden açılışı).
- **Webden kurulan oda yalnızca web'e açıktır** (deneme amaçlı; kurucusu hesapsız, `rooms.user_id` boş): mobil kimlikle (`platform: "mobile"` + Bearer JWT) katılma `403 ROOM_WEB_ONLY` ("Bu oda web'de kurulmuş ve yalnızca web'den oynanabilir."). **Mobilden kurulan odaya hem mobil hem web katılabilir.** Hız limiti ve normalize için bkz. Bölüm 1.
- Aksi halde oda doluysa (`join_locked` ya da 2 participant) `ROOM_FULL`; değilse guest oluşturulur,
  `join_locked = true` ve `status = guest_joined` yapılır. Gövdede opsiyonel `gender` (`female|male`) ve `birthDate` (`YYYY-AA-GG`) katılanın **kendi** beyanıdır: `birthDate` `participants.birth_date`'e yazılır (odayla birlikte silinir); geçersiz → `400 INVALID_PAYLOAD`, **13 yaş altı → `403 AGE_RESTRICTED`** (katılımcı eklenmez).
- **AI rızası (yalnızca hesapsız/web misafir, isteğe bağlı):** gövdede `aiConsent: true`, yalnızca **mobilden kurulmuş** odada ve hesapsız katılımda
  `participants.ai_consent_at/version` (`web-ai-v2`: metin DeepSeek, Çin'de işleme ve Groq yedeğini söyler; eski `web-ai-v1` onayları geçerli sayılmaya devam eder) olarak saklanır; aksi halde yok sayılır. **Rıza verilirse `birthDate` da zorunludur** (yaş aralığı ve burç yoruma girer): yoksa `400 INVALID_PAYLOAD`; rıza yoksa doğum tarihi isteğe bağlıdır. Hesaplı oyuncunun rızası `users` tablosundadır. Web odalarında AI yoktur.
  Rıza vermemek katılmayı etkilemez; yalnızca o odada yapay zekâ yorumu açılamaz (bkz. §10c `AI_PARTNER_CONSENT_REQUIRED`).
  Katılımcı olmayanın `GET .../state` önizlemesinde nötr `room.mobileRoom` bayrağı gelir (web katılma ekranı onay kutusunu buna göre gösterir).
- **Yaş koşullu oda (18+ kategori, ör. Cesur):** katılanın yaşı kendi hesabından doğrulanır. Mobil (JWT): profildeki `users.birth_date`;
  tarih yoksa `400 AGE_VERIFICATION_REQUIRED`, asgari yaşın altındaysa `403 AGE_RESTRICTED` (katılımcı eklenmez). Anonim web: doğum tarihi
  olmadığı için `400 AGE_VERIFICATION_REQUIRED` ("yalnızca mobil uygulamada oynanır"). Mevcut token ile yeniden giriş bu kontrolden etkilenmez.

```json
{ "roomCode": "X7K2P9QM",
  "participant": { "id": "uuid", "role": "guest", "displayName": "Esra", "token": "raw-token" },
  "roomStatus": "guest_joined" }
```

---

## 6. `GET /api/rooms/[roomCode]/state`

Oda, katılımcılar ve **tüm soruları (seçenekleriyle) tek seferde** döner; oyun boyunca istemci bunu bellekte
tutar. Token verilirse `participant` ve `progress` o oyuncuya göre dolar. Cevap/tahmin içermez.

**Katılımcı olmayan istek (token/JWT yok ya da eşleşmiyor — davet linkini açan, henüz katılmamış kişi) yalnızca asgari önizleme alır:** `room` (durum, mod, soru sayısı, dil, ilişki türü, bitiş), `participant: null`, `participants` yalnızca `{ role, status }` (**oyuncu adı yok**; dolu olup olmadığı anlaşılır), **`questions: []`**, `progress` sıfır. Oyuncu adları ve sorular yalnızca token/JWT ile doğrulanan katılımcıya döner (kod tahmin edilirse bilgi sızmaz). Katıldıktan sonra istemci token ile yeniden çağırıp tam veriyi alır.

**Kimlik (mobil):** token yoksa `Authorization: Bearer <Supabase JWT>` ile de oyuncu belirlenir: `participants.user_id`
giriş yapmış kullanıcıyla eşleşen katılımcı o kullanıcıdır (başka cihazda/yeniden kurulumda oyuna devam). Token yolu
öncelikli (JWT doğrulaması yalnızca token yoksa yapılır). Oda hâlâ süre kontrolüne tabidir (`ROOM_EXPIRED`, 400).
JWT gönderildiği hâlde oyuncu belirlenemezse: **geçersiz/süresi dolmuş JWT → `401 UNAUTHORIZED`**, geçerli JWT ama bu odanın
katılımcısı değil → **`403 INVALID_TOKEN`**. Hiç kimlik göndermeyen (web/anonim) istek eskisi gibi `200` ve `participant: null` alır.

```json
{
  "room": { "roomCode": "X7K2P9QM", "status": "guest_joined", "gameMode": "mixed",
            "questionCount": 10, "expiresAt": "2026-10-04T10:00:00Z", "locale": "tr",
            "relationshipType": "friend" },
  "participant": { "id": "uuid", "role": "owner", "displayName": "Sefa", "status": "playing" },
  "participants": [ { "role": "owner", "displayName": "Sefa", "status": "playing" },
                    { "role": "guest", "displayName": "Esra", "status": "joined" } ],
  "questions": [
    { "roundOrder": 1, "questionId": "uuid", "mode": "prediction",
      "questionText": "…", "options": [ { "id": "uuid", "optionText": "…", "sortOrder": 1 } ] }
  ],
  "progress": { "answeredCount": 2, "totalCount": 10 }
}
```

`options` Secret Choice'ta `null`'dır. `relationshipType` eski odalarda `null`.

Blöf odasında katılımcıya ek olarak `bluff: { lieCards: 2, myAnswers: [{ questionId, value, shownValue }] }` döner: `lieCards` sette
oynanabilecek en çok yalan (istemci sabit yazmaz); `myAnswers` **yalnızca kendi** cevapların (`shownValue` null = dürüst). Karşı
oyuncunun cevapları bu uçtan hiçbir zaman dönmez. Blöf odasında arayüz yalnızca **Evet / Hayır** gösterir.

---

## 7. `POST /api/rooms/[roomCode]/submit-turn`

Tek soruda cevap **ve** tahmini **tek istekte** kaydeder (kilitler).

```json
{
  "questionId": "uuid",
  "answerValue":    { "value": "yes" },
  "predictedValue": { "value": "unsure" }
}
```

`answerValue` / `predictedValue` biçimi moda göre: `{value}` · `{option_id}` · `{order:[…]}`.
`confidenceLevel` **kaldırıldı** (2026-11-28): gönderilse de yok sayılır; sonuç yanıtında da bu alan yoktur.

**Blöf modu:** gövde yalnızca `{ questionId, answerValue }` (+ kimlik); cevap `yes` | `no` (aksi `400 INVALID_PAYLOAD`). **Tahmin yoktur ve
tahmin satırı yazılmaz** (karşı tarafı okuma blöf avında yapılır); yalanlar tüm sorular bitince `complete` ile seçilir. Eski istemcilerin
gönderdiği `predictedValue` / `isLie` yok sayılır; `LIE_LIMIT` artık yoktur. Diğer modlarda `predictedValue` zorunludur.

**Kimlik:** katılımcı token'ı (`Authorization: Bearer <token>` ya da gövdede `participantToken`) **ya da (mobil) giriş yapmış kullanıcının
Supabase JWT'si**: token yoksa `participants.user_id` JWT kullanıcısıyla eşleşen katılımcı o oyuncudur (başka cihazdan/yeniden kurulumdan sonra
yarım kalan oyuna devam). Token öncelikli; web anonim akışı değişmez. Hatalar: geçersiz/süresi dolmuş JWT `401 UNAUTHORIZED`,
geçerli JWT ama bu odanın katılımcısı değil `403 INVALID_TOKEN`, hiç kimlik yok `400 INVALID_TOKEN`, **oda süresi dolmuşsa JWT ile de
`400 ROOM_EXPIRED`** (devam etmek yalnızca aktif odada). Aynı hesap odada iki rolde de varsa (kendi odasına kendi hesabıyla katılmak) JWT
hangi oyuncu olduğunu belirleyemez → `403 INVALID_TOKEN` (token ile yazılır).

Kurallar: kimlik doğrulanır; soru bu odaya ait olmalı (`QUESTION_NOT_FOUND`); aynı soruya ikinci cevap
`ALREADY_SUBMITTED`; cevap ve tahmin birlikte yazılır; oyuncunun ilk gönderimi participant ve oda
durumunu `playing` yapar. Bağımsız yazma/okuma adımları paralel çalışır.

Yanıt (her zaman aynı; **anlık sonuç yoktur** — sunucu partnerin cevabını okumaz, doğru/yakın/ıskaladı/puan dönmez):

```json
{ "saved": true, "microReveal": { "available": false, "message": "Tahminin kaydedildi. Yanıtlar, tüm sorular bitince birlikte görünecek." } }
```

`microReveal` alanı yalnızca eski istemcilerin yanıt şeklini bozmamak için kalır (her zaman `available: false`); yeni istemciler
yok sayar ve kilitleyince doğrudan sonraki soruya geçer (ara kart yok). Yanıtlar iki taraf da bitirince `results`'ta açılır.

---

## 8. `POST /api/rooms/[roomCode]/complete`

**Blöf modu:** tüm sorular cevaplanmış olmalı (`400 INVALID_PAYLOAD`) ve gövdede **`lieQuestionIds`** bulunmalı: tam olarak yalan sayısı
kadar (5 soruda 2, 10 soruda 3; `state.bluff.lieCards`), tekrarsız, kendi cevapladığı sorular. Seçilen cevaplar karşı tarafa **tersi** olarak
gösterilir (sunucu hesaplar; `answerValue` gerçek kalır). Alan yoksa `400 LIE_REQUIRED`, geçersizse `400 INVALID_PAYLOAD` (oyuncu tamamlanmış
sayılmaz). Tamamlandıktan sonra yalanlar değiştirilemez. (`lieQuestionId` tekil alanı kaldırıldı.)

Oyuncuyu `completed` yapar. Kimlik `submit-turn` ile aynıdır (katılımcı token'ı **ya da** mobil JWT; hata kodları ve süresi dolmuş oda davranışı aynı).
Önce oyuncu `completed` işaretlenir, **sonra** durumlar yeniden okunur (iki oyuncu aynı anda bitirse de sonuç hesaplanır).
**İlk bitiren:** `rooms.status` (`owner_completed`/`guest_completed`) yazılır (`result_ready` geri alınmaz). **İkinci bitiren:** sonuç aynı istekte server-side hesaplanır:
`results` satırı yazılır, ardından `rooms.status = result_ready`. Duplicate sonuç oluşmaz
(`unique(room_id)`); idempotenttir. İki oyuncu da tamamlanmış ama sonuç yazılmamışsa tekrar çağrı sonucu hesaplar.

```json
{ "completed": true, "resultReady": false }
```

İkinci oyuncuda `resultReady: true`. (Sonucun yazılması oda durumunun `result_ready`'ye çevrilmesinden önce
yapılır; başarısız olursa oda "hazır" görünmez.)

---

## 9. `GET /api/rooms/[roomCode]/results`

Kimlik zorunlu: katılımcı token'ı **ya da (mobil) giriş yapmış kullanıcının Supabase JWT'si** (`participants.user_id`
eşleşmesi). Oda `result_ready`/`completed` değilse `RESULT_NOT_READY`. **Süresi dolmuş odalar yalnızca JWT ile açılır**
(geçmiş: saklama süresi, `expires_at` + 90 gün boyunca); token ile süresi dolmuş odada `ROOM_EXPIRED`. Odada katılımcısı
olmayan JWT → `403 INVALID_TOKEN`; geçersiz/süresi dolmuş JWT → `401 UNAUTHORIZED`; hiç kimlik yok → `403 INVALID_TOKEN`.

```json
{
  "readingScore": 80,
  "scoreLabel": "Birbirinizi gerçekten iyi tanıyorsunuz.",
  "myScore": 100,
  "room": { "roomCode": "X7K2P9QM", "gameMode": "mixed", "questionCount": 10, "relationshipType": "friend" },
  "me": { "id": "uuid", "role": "owner", "displayName": "Sefa" },
  "partner": { "role": "guest", "displayName": "Esra" },
  "questions": [
    { "questionId": "uuid", "roundOrder": 1, "mode": "secret_choice", "questionText": "…",
      "options": null,
      "myAnswer": { "value": "yes" }, "partnerAnswer": { "value": "yes" },
      "myPrediction": { "predictedValue": { "value": "unsure" }, "result": "near" },
      "partnerPredictionOfMe": { "predictedValue": { "value": "yes" }, "result": "correct" } }
  ]
}
```

Okuma skoru = (doğru + yakın) / toplam tahmin × 100. `scoreLabel` skora göre
5 kademeli sıcak bir metindir (≥90, ≥70, ≥50, ≥30, <30).

---

### Blöf modunda sonuç (iki aşama)

**Aşama 1 — blöf avı** (isteği yapan oyuncu kararlarını henüz vermediyse). Skor, gerçek cevap ve yalan bilgisi **dönmez**:

```json
{
  "room": { "roomCode": "K7M2PQ", "gameMode": "bluff", "questionCount": 5, "relationshipType": "friend" },
  "me": { "id": "uuid", "role": "owner", "displayName": "Sefa" },
  "partner": { "role": "guest", "displayName": "Esra" },
  "bluff": { "phase": "call", "rights": 2, "items": [
    { "questionId": "uuid", "roundOrder": 1, "questionText": "…", "shownAnswer": { "value": "yes" } } ] }
}
```

`rights` karşı tarafın yalan sayısıdır: avda **tam bu kadar** cevap işaretlenir. (`items[].myPrediction` kaldırıldı.)

**Aşama 2 — açılış** (kararlar verildikten sonra): normal sonuç yanıtı + üst düzey ve soru başına `bluff`:

```json
{
  "readingScore": 60, "questions": [ { "…": "…",
    "bluff": { "myShownAnswer": { "value": "no" }, "myLie": true, "partnerCall": "believe",
               "partnerShownAnswer": { "value": "yes" }, "partnerLie": false, "myCall": "bluff" } } ],
  "bluff": { "phase": "reveal",
    "me":      { "callsDone": true, "caught": 1, "total": 2, "falseAlarms": 1, "lies": 2, "fooled": 1 },
    "partner": { "callsDone": true, "caught": 2, "total": 2, "falseAlarms": 0, "lies": 2, "fooled": 1 } }
}
```

Tek skor **yakalanan yalandır**: `caught` / `total` (karşı tarafın yalan sayısı); `falseAlarms` = doğruya "yalan"; `fooled` = karşı tarafın
yakalayamadığı yalanların. Karşı taraf kararlarını vermediyse `partnerCall`, `me.fooled`, `partner.caught/total/falseAlarms` `null` ve
`partner.callsDone: false` olur. **Unvanlar (`titles`) kaldırıldı.** `myPrediction` / `partnerPredictionOfMe` ve `readingScore` av kararlarından
türetilir ("yalan" = gerçek cevap gösterilenin tersi tahmini); avını yapmamış tarafın tahmini `null`'dır.

### `POST /api/rooms/[roomCode]/bluff-calls`

```json
{ "suspects": ["questionId", "questionId"] }
```

Karşı tarafın yalan söylediği düşünülen sorular: **tam `results.bluff.rights` adet** (5 soruda 2, 10 soruda 3), tekrarsız. Seçilenler
`bluff`, kalanlar `believe` olarak her soru için bir tahmin satırı yazılır.

Kimlik `results` ile aynı (token ya da JWT; süresi dolmuş oda yalnızca JWT ile). **Tek istekte, bir kez**
(`ALREADY_SUBMITTED`). Hatalar: `RESULT_NOT_READY` (iki oyuncu bitirmedi), `INVALID_PAYLOAD` (blöf odası değil, eksik/fazla/tekrarlı/geçersiz seçim).
Yanıt `{ "saved": true }` (doğruluk bilgisi yok); ardından `results` yeniden okunur. Yazımdan sonra saklanan Okuma Skoru güncellenir ve
`rooms` satırına dokunulur (mobil Realtime).

Blöf odalarında **AI yorumu yoktur** (`GET/POST ai-commentary` → `403 AI_MODE_UNSUPPORTED`). Geçmişte (`history`, `overview`) blöf
odaları `bluffPending` alanı taşır; `true` iken (oyuncu avını yapmadı) `readingScore: null` döner.

---

## 10b. Solo oyun: Red Flag Mayın Tarlası

Doğru cevap yoktur; sonuç yalnızca Green/Yellow/Red dağılımından türeyen tolerans profilidir. Web'de anonim (token),
mobilde aynı endpoint'ler `platform: "mobile"` ile kullanılır (coin/AI ileride eklenecektir).

### `POST /api/solo/red-flag/start`

```json
{ "locale": "tr", "platform": "web" | "mobile", "pack": "friend-101" }
```

- **İki kip.** `pack` (serbest set seçimi; web ve geriye dönük uyum) **ya da** `category` + `timezone` (günlük set; aşağıya bakın). `pack` kipinde `pack` zorunlu: `friend-101…107`, `romantic-101…107`; geçersizse `INVALID_PAYLOAD`. Webde her kategoride yalnızca 101 açık;
  diğerleri `403 PACK_UNAVAILABLE` ("mobilde açılacak").
- IP hash'e göre saatte 30 / günde 100 başlatma sınırı (`RATE_LIMITED`). `locale` geçersizse `en`.
- `platform: "mobile"` ise geçerli Supabase JWT (`Authorization: Bearer`) zorunlu (`401`); oturum `user_id`'ye bağlanır, mobilde tüm setler
  oynanabilir. İçeriği olmayan set (ör. 108+) → `404 PACK_UNAVAILABLE`.
- Sunucu, setin 9 kartını sabit sırayla (`pack_position`) döndürür (rastgelelik yok), oturumu (`pack_key`) ve anonim token'ı oluşturur. Kart geçişleri istemcide
  yapılır; cevaplar bu endpoint'e değil `complete`'e gider.

```json
{ "sessionId": "uuid", "token": "raw-token", "locale": "tr", "pack": "friend-101",
  "scenarios": [ { "id": "uuid", "text": "Sevgilin, eski sevgilisinin hediyesini hâlâ rafta saklıyor." } ] }
```

Yanıt `201`. `scenarios` kart sırasıdır.

**Günlük set kipi (yalnızca mobil):** gövde `{ "platform": "mobile", "locale": "tr", "category": "friend" | "romantic", "timezone": "Europe/Istanbul" }`
(`pack` GÖNDERİLMEZ). Set gün başına sunucuda seçilir; **set günü = kullanıcının `timezone`'daki yerel takvim günü** (gece yarısı değişir;
`timezone` IANA, yoksa/geçersizse `Europe/Istanbul`). Aynı kategori ve aynı gün için herkes aynı seti alır; dünün seti bugün çıkmaz
(`solo_daily_sets` günün seçimini sabitler, havuz = veritabanında 9 aktif senaryosu olan setler, yeni set eklemek kod değişikliği gerektirmez).
Yanıta `category`, `setDate` (`YYYY-MM-DD`), `setNumber` (paylaşım kartındaki "#42"; `DAILY_ANCHOR_DATE`'ten bu yana gün + 1) ve `nextSetAt`
(sonraki yerel gece yarısı, UTC ISO) eklenir. Hatalar: web ile günlük kip `403 DAILY_MOBILE_ONLY`; kimliksiz `401`; geçersiz `category`
`400 INVALID_PAYLOAD`; o gün o kategoriyi **zaten tamamlamışsa** `409 ALREADY_PLAYED_TODAY` (`error.sessionId` = tamamlanan oturum; sonuç
`solo-history/{sessionId}`); havuz boşsa `404 PACK_UNAVAILABLE`. Tamamlamadan tekrar başlatmak serbesttir (yarım kalan oturum).

### `GET /api/solo/red-flag/today` (mobil)

`Authorization: Bearer <Supabase JWT>` (yoksa `401`), `?timezone=Europe/Istanbul`. Kartlar dönmez; yalnızca bugünün durumu:

```json
{ "setDate": "2026-11-03", "setNumber": 3, "nextSetAt": "2026-11-03T21:00:00.000Z", "rewardAvailable": true,
  "categories": [
    { "category": "friend", "pack": "friend-102", "packNumber": 102, "played": false },
    { "category": "romantic", "pack": "romantic-101", "packNumber": 101, "played": true, "sessionId": "uuid",
      "completedAt": "…", "grid": "GRGYGYRYR", "counts": { "green": 3, "yellow": 3, "red": 3 }, "tolerance": 50, "coinsEarned": 50 } ] }
```

`rewardAvailable`: o set gününün +25 ödülü henüz alınmadı (herhangi bir kategoriyi tamamlamak verir). Sayaç `nextSetAt`'e geri sayar.

### `POST /api/solo/[sessionId]/complete`

`Authorization: Bearer <token>` (veya gövdede `participantToken`).

```json
{ "answers": { "<scenarioId>": "green", "<scenarioId>": "red" } }
```

- `answers` tam olarak oturumun 9 senaryosunu içermeli, değerler `green|yellow|red`; aksi halde `INVALID_PAYLOAD`.
  Bilinmeyen oturum `SESSION_NOT_FOUND` (404), yanlış token `INVALID_TOKEN` (403). **İdempotent:** tamamlanmış oturum
  aynı sonucu döndürür.

```json
{ "counts": { "green": 2, "yellow": 2, "red": 5 }, "tolerance": 33, "grid": "RRYRGRRYG" }
```

`tolerance = round((green×2 + yellow)/18 × 100)`. `grid`: kart sırasıyla 9 harf (G/Y/R). Sunucu başlık/cümle
döndürmez: istemci ve paylaşım görseli, Red sayısına göre sabit metni (`solo.verdicts.<red>`) kendi dilinde seçer.

**Mobil (kullanıcıya bağlı oturum) yanıtına `reward` eklenir:** `{ "earned": 20, "balance": 520 }` veya ödül yoksa
`{ "earned": 0, "reason": "already_rewarded" }`. Kural: **+25 coin, set günü başına kullanıcı başına yalnızca bir kez** — yalnızca
**günlük set kipinde** (iki kategoriyi de oynayan ikinci oyunda coin yok; ref `daily:<set_date>`); idempotent (aynı oturum tekrar `complete`
edilirse ek coin yok). Serbest `pack` kipinde (günlük olmayan mobil oturum) ve web'de `reward` alanı yoktur. Günlük oyunda aynı günün aynı seti
başka bir oturumda zaten tamamlanmışsa `409 ALREADY_PLAYED_TODAY`.

### `GET /api/users/solo-history` ve `GET /api/users/solo-history/[sessionId]` (mobil)

`Authorization: Bearer <Supabase JWT>`. Liste: kullanıcının tamamlanmış solo oyunları (en yeni önce, en fazla 100):
`{ items: [{ sessionId, gameType, aiStatus, pack, setDate, setNumber, locale, completedAt, coinsEarned, grid, counts, tolerance }] }`. `gameType` oyun türü
(`solo_sessions.game`, şimdilik hep `"red_flag"`), `aiStatus` AI analiz durumu (`none | generating | ready | failed`; liste için tek sorguyla hesaplanır, N tane GET gerekmez). `setDate`/`setNumber` günlük oyunda dolu, serbest oyunda `null`. Ayrıntı: aynı alanlar +
`cards: [{ id, text, flag }]` (kart sırasıyla metin ve seçilen bayrak). Başkasının/web oturumu `404 SESSION_NOT_FOUND`.

### `GET /api/solo/red-flag/card`

Paylaşım görseli (PNG, `next/og`): `g` (9 harf `[GYR]`, aksi 400), `l` (`tr|en|es`), `fmt=og` ile yatay 1200×630
link önizlemesi (varsayılan 1080×1920 story). Story'de isteğe bağlı `q` = virgülle ayrılmış en fazla 3
`<G|Y|R><senaryo uuid>`: her bayraktan bir senaryo metni DB'den okunup karta eklenir (geçersiz/bilinmeyen id
yok sayılır). İsteğe bağlı `n` (1-99999, mobil günlük set numarası): `p` ile birlikte verilirse set etiketi uygulamadaki gibi
"Arkadaşlık · #12" yazılır (verilmezse set numarası, ör. "Arkadaşlık · 107"); geçersiz `n` yok sayılır. Uzun süreli cache; cevap verisi içermez,
yalnızca oyuncunun paylaşmak için seçtiği senaryo metinleri.

---

## 10b. `GET /api/cron/cleanup` (dahili, Vercel Cron)

`Authorization: Bearer <CRON_SECRET>` zorunlu (env yoksa `503`, yanlışsa `401`). Süresi dolmuş anonim verileri siler (bkz.
`docs/DATABASE_SCHEMA.md`, `lib/retention.ts`) ve `{ ok, rooms, solo, rateLimits, rounds }` döner. İstemciler çağırmaz.

## 10a-0. `GET /api/users/overview` (mobil, birleşik özet) ve ETag

Ekran açılışlarında 3-5 ayrı GET yerine TEK istek: tek JWT doğrulaması, tek kullanıcı kaydı sorgusu, bölümler paralel (`Promise.all`). Mevcut uçlar **aynen** durur
(eski sürümler/diğer ekranlar kullanır); bu uç yalnızca ek. İş mantığı ortak yükleyicilerdedir (`lib/user-data.ts`): her bölüm karşılığı olan ucun yanıtıyla
**birebir aynıdır** (filtreler, 90 gün sınırı, listeden kaldırılanların çıkmaması, `expired` hesabı dahil; iki uç ayrışamaz).

`GET /api/users/overview?include=<bölümler>&timezone=<IANA>` — `Authorization: Bearer <Supabase JWT>` (yoksa/geçersizse `401 UNAUTHORIZED`).

| Parametre | Kural |
|---|---|
| `include` | Virgülle ayrılmış bölümler: `me`, `history`, `soloHistory`, `aiReports`, `soloToday`. **Verilmezse hepsi.** Yalnızca istenen bölüm hesaplanır. Bilinmeyen ad ya da boş değer (`include=`) → `400 INVALID_PAYLOAD`. Tekrarlar/boşluklar atılır; yanıt anahtar sırası her zaman yukarıdaki sıradır. |
| `timezone` | IANA (ör. `Europe/Istanbul`). **`soloToday` istenirse (include yoksa dahil) zorunlu**: yoksa/boşsa `400 INVALID_PAYLOAD`. Geçersiz bir ad `GET /solo/red-flag/today` ile aynı kuralla `Europe/Istanbul`'a düşer. `soloToday` istenmediyse gerekmez. |

Yanıt `200` (istenmeyen bölümün anahtarı yoktur):

```json
{
  "generatedAt": "2026-11-20T10:00:00.000Z",
  "me":          { "id": "…", "coins": 900, "tier": "free", "daily": { "ad_reward": {…}, "story_share": {…} }, "birthDate": null, "aiConsent": null },
  "history":     [ { "roomCode": "K7M2PQ", "…": "…" } ],
  "soloHistory": { "items": [ { "sessionId": "…", "…": "…" } ] },
  "aiReports":   [ { "type": "room", "…": "…" } ],
  "soloToday":   { "setDate": "2026-11-20", "setNumber": 20, "nextSetAt": "…", "rewardAvailable": true, "categories": [ "…" ] },
  "errors":      { "aiReports": "INTERNAL_ERROR" }
}
```

- Bölüm şekilleri: `me`→`GET /users/me`, `history`→`GET /users/history` (**düz dizi**), `soloHistory`→`GET /users/solo-history` (**`{ items: [...] }` nesnesi**, düz dizi DEĞİL), `aiReports`→`GET /users/ai-reports` (düz dizi), `soloToday`→`GET /solo/red-flag/today`.
  (`me` bugün `adFree` dönmez; ucun yanıtı neyse bölüm odur.)
- **Kısmi hata:** bir bölüm okunamazsa diğerleri yine döner (`200`); başarısız bölümün anahtarı yanıtta olmaz ve `errors.<bölüm>` hata kodunu taşır (`INTERNAL_ERROR`). Hata yoksa `errors` alanı hiç gelmez. İstenen **tüm** bölümler başarısızsa `500 INTERNAL_ERROR` (gövdede `error.errors`).
- **Hız sınırı:** kullanıcı başına dakikada **30** istek (`429 RATE_LIMITED`); sınır kullanıcıya özeldir. Not: tek tek uçlarda kullanıcı bazlı hız sınırı yoktur.
- Veri yalnızca JWT'deki kullanıcıya aittir; başka kullanıcının verisi hiçbir koşulda dönmez.

**ETag / koşullu istek (overview + mevcut tek tek GET uçları: `users/me`, `users/history`, `users/solo-history`, `users/ai-reports`, `solo/red-flag/today`):**
yanıt gövdesinden hesaplanan **zayıf ETag** (`ETag: W/"…"`) ve `Cache-Control: private, no-cache` döner. İstemci `If-None-Match` gönderirse ve veri değişmediyse **`304 Not Modified`**
(gövdesiz; `ETag` ve `Cache-Control` yine döner; liste ve `*` desteklenir, zayıf karşılaştırma). Overview'da ETag **`generatedAt` OLMADAN** hesaplanır (her istekte değişir, 304'ü bozar).
iOS/Android ağ katmanı `If-None-Match`'i otomatik uygular. CORS: `If-None-Match` izinli, `ETag` açık başlıktır.
Davranış notu: tek tek uçlarda bir sorgu hatası artık sessizce boş liste (`200 []`) yerine `500 INTERNAL_ERROR` döner (istemci geçici DB hatasını "veri yok" diye önbelleğe yazmasın).
Testler: `node --no-warnings scripts/test-overview.mjs` (birim) ve `OVERVIEW_ALLOW_TEST_OVERRIDE=1 npx next dev -p 3001` + `BASE=http://localhost:3001 node --no-warnings scripts/test-overview-api.mjs` (entegrasyon; kısmi hata testi için `x-overview-test-fail` kancası yalnızca dev + bu env ile çalışır, üretimde etkisizdir).

## 10a. Mobil: kullanıcı ve coin endpoint'leri

Kimlik: `Authorization: Bearer <Supabase JWT>` (Google/Apple girişi). Web anonimdir ve bunları **hiç çağırmaz**.
Geçersiz/eksik JWT → `401 UNAUTHORIZED`. Coin yazımı yalnızca sunucuda, atomik ve idempotent (`apply_coins`, SQL).
Ekonomi: kayıt +500 (Auth trigger'ı, otomatik) · reklam +20 (kayan 24 saatte en fazla 3) · story paylaşımı +25 (günde 1) · oda −100 (yalnızca `free`; `lite`+ ücretsiz ve sınırsız) · AI yorum −250 · solo AI −250 ·
solo günlük set +25 (solo `complete` içinde, bkz. §10b). **Miktarı istemci göndermez**, yalnızca `reason`.

- `GET /api/users/me` → `{ id, coins, tier, daily, birthDate, aiConsent }` (`aiConsent`: `{ version, at }` ya da rıza yoksa `null`; `daily`: `{ ad_reward, story_share }`, her biri `{ limit, remaining, nextAt }` — kayan 24 saatlik kazanım hakları, `nextAt` yalnızca `remaining = 0` iken en erken yeni hakkın açılacağı an, aksi `null`)
- `GET /api/users/history` → **düz dizi** (sarmalayıcı yok), en yeni önce (`created_at` azalan), en çok 100:
  `[{ roomCode, locale, relationshipType, status, role, partnerName, readingScore, completedAt, createdAt, gameMode, questionCount, expiresAt, expired, resultReady }]`.
  Kullanıcının (`participants.user_id`) tüm odaları; yalnızca `created_at` son 90 gün içinde olanlar. `status` ham `rooms.status`
  (`created … result_ready | completed | expired`); `role` `owner|guest`; `partnerName` karşı oyuncunun adı (yoksa/hesabını sildiyse `null`);
  `readingScore`/`completedAt` yalnızca sonuç hazırsa dolu (aksi `null`); `expired`/`resultReady` kolaylık alanları. Hata: JWT yoksa/geçersizse
  `401 UNAUTHORIZED` (katılımcı token'ı kabul edilmez). Sonuç ayrıntısı için `GET /api/rooms/{roomCode}/results` aynı JWT ile açılır (süresi dolmuş odada da).
- **Listeden kaldırma (yumuşak silme, mobil "Oyunlarım" / "Analizlerim"):** `DELETE /api/users/history/{roomCode}` (ikili oda),
  `DELETE /api/users/solo-history/{sessionId}` (solo oyun), `DELETE /api/users/ai-reports/room/{roomCode}` ve
  `DELETE /api/users/ai-reports/solo/{sessionId}` (AI analizleri) → `200 { hidden: true }`. Veri **silinmez**: ilgili satırın `hidden_at`'i dolar ve
  liste uçları (`history`, `solo-history`, `ai-reports`) bu satırları döndürmez. Geri alma ucu yoktur. Idempotent (zaten kaldırılmışsa 200);
  kullanıcıya ait olmayan / var olmayan kayıt aynı `404` (`ROOM_NOT_FOUND` / `SESSION_NOT_FOUND`); JWT yoksa `401`. Bağımsızdır: oyunu kaldırmak
  analizini, analizi kaldırmak oyunu listeden çıkarmaz. İkili odada yalnızca çağıranın katılımcı satırı etkilenir (partnerin listesi aynen kalır);
  AI yorum için yalnızca satın alanın listesi. Kaldırılan kayıtlar kimlikle doğrudan açılmaya devam eder (`GET solo-history/{id}`, `rooms/{code}/results`,
  AI `GET`) ve kurallar bozulmaz: kaldırılan günlük solo oyunun seti aynı gün yeniden oynanamaz (`409 ALREADY_PLAYED_TODAY`), coin iade/tekrar verilmez,
  `today` yine "oynandı" gösterir. Saklama süresi dolunca satırlar yine silinir.
- `PATCH /api/users/me` `{ "birthDate": "YYYY-AA-GG" }` → profil doğum tarihi (geçersiz `400`, 13 yaş altı `403 AGE_RESTRICTED`)
- `DELETE /api/users/me` `{ "confirm": true, "appleAuthorizationCode"?: "…" }` → `{ deleted: true, appleRevoke }` — **hesap silme** (App Store 5.1.1(v) / Google Play). Silinen: kurulan odalar
  (içeriğiyle), solo oyunlar, coin kayıtları, kullanıcı ve Auth kaydı. Başkalarının odalarındaki katılım anonimleştirilir
  (ad kaldırılır, `user_id` null). `purchases` satırları kalır, kullanıcıdan ayrılır (yasal muhasebe). Onay yoksa `400`.
  **Sign in with Apple:** mobil, silmeden hemen önce Apple ile yeniden giriş yaptırıp aldığı tek kullanımlık `authorizationCode`'u `appleAuthorizationCode`
  olarak gönderir; sunucu kodu Apple'da belirtece çevirip iptal eder (`/auth/token` + `/auth/revoke`, `lib/apple.ts`). `appleRevoke`:
  `"revoked"` · `"no_code"` (kod gönderilmedi) · `"not_configured"` (sunucuda `APPLE_TEAM_ID`/`APPLE_KEY_ID`/`APPLE_PRIVATE_KEY`/`APPLE_CLIENT_ID` yok) ·
  `"failed"` · `null` (Apple kullanıcısı değil). **İptal başarısız olsa da hesap silinir.**
- `POST /api/users/coins/spend` `{ "reason": "ai_commentary" | "solo_ai", "refId": "…" }` → `{ balance, applied, spent }`;
  yetersiz bakiye `402 INSUFFICIENT_COINS`; aynı `refId` ikinci kez düşmez (`applied: false`). Oda coin'i `rooms/create`
  içinde düşülür.
- `POST /api/users/coins/earn` `{ "reason": "ad_reward" | "story_share", "refId": "…" }` → `{ balance, applied, earned, daily }` (`daily`: `{ limit, remaining, nextAt }`, o neden için işlemden sonraki hak durumu).
  `ad_reward` +20, son 24 saatte en fazla 3 (`429 AD_LIMIT_REACHED`); `story_share` +25, son 24 saatte en fazla 1
  (`429 STORY_LIMIT_REACHED`; paylaşım doğrulanmaz, yalnızca günlük sınır korur). Limitler ücretli kullanıcı için de geçerlidir. Bkz. PRD 12.2.
  **Reklam doğrulaması (AdMob SSV):** `AD_SSV_ENFORCE=true` iken `ad_reward` yalnızca Google'ın doğruladığı izleme için verilir: mobil reklamı
  `serverSideVerificationOptions = { userId: <Supabase kullanıcı id>, customData: <refId> }` ile yükler, AdMob `GET /api/ads/ssv`'yi çağırır, kayıt
  `ad_reward_verifications`'a yazılır; `coins/earn` aynı kullanıcı + `refId` kaydını ATOMİK tüketip coin verir (`consume_ad_reward`). Kayıt henüz yoksa
  **`409 AD_NOT_VERIFIED`** (geçici: Google'ın çağrısı birkaç saniye gecikebilir; mobil aynı `refId` ile ~1 sn aralıkla ~10 sn yeniden dener). Günlük sınır ve
  `refId` idempotency aynen geçerlidir. Bayrak kapalıyken (varsayılan) eski davranış: doğrulamasız, yalnızca günlük sınır.
- `GET /api/ads/ssv` (AdMob çağırır; kimliksiz): sorgu `ad_network, ad_unit, custom_data, reward_amount, reward_item, timestamp, transaction_id, user_id,
  signature, key_id`. İmza: ham sorgunun `&signature=` öncesi, ECDSA P-256 + SHA-256, Google açık anahtarları
  (`https://www.gstatic.com/admob/reward/verifier-keys.json`, bellekte 24 saat; bilinmeyen `key_id` → bir kez yenile). **Karar sırası** (`decideSsv`, `lib/admob-ssv.ts`):
  (1) imza geçersiz → `400` (`malformed` | `unknown_key` | `bad_signature`); (2) `user_id` (UUID), `transaction_id` ve `custom_data` (≤ 100 karakter) eksik/geçersizse
  (AdMob konsolunun "doğrulama" isteği: örnek reklam birimi, kullanıcı yok) hiçbir şey yazılmadan `200`; (3) KAYIT yazılacak istekte `ad_unit` `ADMOB_AD_UNITS`
  listesinde olmalı (virgülle; tam kimlik `ca-app-pub-…/123` ya da `123`; Google geri çağrıda yalnızca son kısmı gönderir), `ADMOB_AD_NETWORKS` doluysa `ad_network` de, değilse
  `400` (`ad_unit_not_allowed` | `ad_network_not_allowed`). Her `400`'ün nedeni sunucu günlüğüne `[ssv] 400 { reason, … }` olarak yazılır (`unknown_key` için `key_id`, izinsiz birim/ağ için
  `ad_unit` ve `ad_network`); `user_id`, `custom_data` ve imza ASLA loglanmaz. Anahtar/DB hatası `503` (Google yeniden dener).
  `transaction_id` tekildir (tekrar gelen çağrı yok sayılır). AdMob konsolu → ödüllü reklam birimi → Sunucu tarafı doğrulama URL'i:
  `https://www.gameofus.app/api/ads/ssv`.
- **Satın almalar (IAP, RevenueCat):** `POST /api/iap/verify` `{ productId: "tier_lite" | "coins_1000" | "coins_2500", transactionId, platform: "ios" | "android" }`
  → `200 { balance, tier, applied, restored }`. `transactionId` = mağaza işlem kimliği (iOS transactionId / Android orderId `GPA.…`). Sunucu işlemi
  RevenueCat'te arar (`GET /v2/projects/{REVENUECAT_PROJECT_ID}/purchases?store_purchase_identifier=…`, `REVENUECAT_API_KEY` v2 gizli anahtar,
  `customer_information:purchases:read` + ürün eşleme için `project_configuration:products:read`); işlem bu kullanıcının (RevenueCat appUserID = Supabase kullanıcı id), aynı mağazanın ve bu ürünün olmalı
  (mağaza ürün kimlikleri `lib/iap.ts`, mobil `STORE_IDS` ile aynı; RevenueCat'in `product_id`'si kendi kimliğidir, `GET /v2/projects/{…}/products/{product_id}` ile
  `store_identifier`'a çözülür; `IAP_STORE_PRODUCT_IDS` JSON ile ek kimlik tanımlanabilir; iade edilmiş işlem `not_found`). Sonra
  `iap_apply` (SQL, atomik + idempotent) uygular:
  - `tier_lite`: tier `lite` (yalnızca yükselir; `premium`'a ulaşan ürün YOK), hediye **1000 coin hesap başına bir kez** (`credit_transactions` ref `tier_gift`).
  - `coins_1000` / `coins_2500`: her yeni işlemde coin (ref `iap:<transactionId>`).
  - Aynı işlem tekrar (yeniden deneme / satın alımları geri yükleme) → `applied:false`, coin eklenmez, tier ürünü tier'ı geri yükler.
  - İşlem **silinmiş bir hesaba** aitse: tier ürünü yeni hesaba bağlanır ve tier geri yüklenir (`restored:true`), coin verilmez; coin paketi tekrar kullanılamaz.
  - Hatalar: `400 INVALID_PAYLOAD` · `401 UNAUTHORIZED` · `403 PURCHASE_INVALID` (+ `reason`: `not_found` | `product_mismatch` | `store_mismatch`) ·
    `409 PURCHASE_USER_MISMATCH` (işlem başka bir hesaba ait) · `429 RATE_LIMITED` (dakikada 20) · `503 IAP_UNAVAILABLE` (RevenueCat erişilemiyor ya da
    sunucuda anahtar yok; tekrar denenebilir). Sandbox satın almaları kabul edilir ve `purchases.sandbox` ile işaretlenir (App Store incelemesi sandbox kullanır).
  Bakiye/tier'ın kaynağı yine `GET /api/users/me`'dir (yanıttaki `balance`/`tier` aynı değerdir).
- **Geri yükleme:** `POST /api/iap/restore`, gövde `{}` (RevenueCat React Native SDK'sı geri yüklemede mağaza işlem kimliği vermediği için) →
  `200 { balance, tier, applied }`. Sunucu kullanıcının satın almalarını listeler (`GET /v2/projects/{…}/customers/{kullanıcı id}/purchases`,
  sayfalı), yalnızca `status: owned` + App Store / Play Store + katalog ürünlerini `iap_apply` ile eskiden yeniye uygular. Kurallar `verify` ile aynıdır:
  hediye coin hesap başına bir kez, işlenmiş işlem coin eklemez, silinmiş hesabın tier paketi geri yüklenir (coin yok); başka (yaşayan) hesaba ait işlem
  sessizce atlanır; ödenmiş ama hiç doğrulanmamış işlem burada uygulanır. `applied` = yeni işlenen ya da bu hesaba taşınan işlem sayısı (`0` hata değildir;
  tier zaten varsa `tier` alanından anlaşılır). Hatalar: `401 UNAUTHORIZED` · `429 RATE_LIMITED` (dakikada 10) · `503 IAP_UNAVAILABLE`.
- `GET /api/users/purchases` → **düz dizi**, en yeni önce (en çok 200): `[{ productId, kind: "tier" | "coins", platform, transactionId, coins, tier, status,
  sandbox, restoredAt, createdAt }]` (`coins` = bu işlemle gerçekten eklenen coin). Yalnızca çağıranın kayıtları; ETag/`If-None-Match` → 304; JWT yoksa `401`.
- `POST /api/rooms/[roomCode]/join` (mobil): `platform: "mobile"` + Bearer JWT zorunlu (`401`); misafir katılımcı `user_id`'ye bağlanır
  (geçmiş ve hesap silme için). Katılımcı token'ı gövdede `participantToken` ile gönderilir (Authorization'da JWT varsa).
- `POST /api/rooms/create` (mobil): `platform: "mobile"` + Bearer JWT zorunlu (`401`); `questionCount: 10` yalnızca `lite`+ tier'a açıktır
  (aksi `403 TIER_REQUIRED`, coin düşümünden önce; web'de 5/10 ücretsiz) ve `gameMode: "mixed"` (Karma Tur) da `lite`+ gerektirir (aynı hata/yer).
  **Oda ücreti:** yalnızca `free` tier'dan −100 coin düşülür (`402 INSUFFICIENT_COINS`; oda başarısız olursa iade edilir). **`lite` ve üstünde oda ücretsiz ve sınırsızdır:** coin düşülmez, deftere hareket yazılmaz, oda oluşturma hız sınırı (`429 RATE_LIMITED`) uygulanmaz. Her durumda `rooms.user_id` bağlanır. `platform` göndermeyen anonim
  web istekleri ücretsizdir ve değişmez (hız sınırı geçerli).

## 10c. AI yorum (ikili sonuç) — YALNIZCA MOBİL

Web'de hiçbir yerde yoktur: web arayüzünde buton/kart/ipucu yok; `state`, `results`, `history` yanıtlarında AI ile ilgili alan yok.
**Tek istisna:** mobilden kurulmuş odaya katılan hesapsız web oyuncusunun verisi de yoruma girebildiği için katılma ekranında isteğe bağlı bir rıza kutusu
vardır (bkz. §5 `aiConsent`; önizlemede AI'a özgü olmayan `room.mobileRoom` bayrağı). Yorumun kendisi web'de asla gösterilmez.
Hesapsız (katılımcı token'lı) web oyuncusu yorumu hiçbir yoldan göremez (partneri mobildeyse ondan rica eder; ürün tarafında bir şey yapılmaz).
Model/sağlayıcı ortam değişkenlerinde (kodda değil): `AI_PRIMARY` (varsayılan `groq:openai/gpt-oss-120b`), `AI_FALLBACK` (isteğe bağlı,
ör. `openrouter:google/gemini-2.5-flash-lite` ya da `groq:qwen/qwen3.8-27b`), `GROQ_API_KEY`, `OPENROUTER_API_KEY`,
`AI_DAILY_LIMIT_GROQ` (ücretsiz katman koruması için günlük yumuşak sınır, varsayılan 60). Kod: `lib/ai/`.

**Kimlik (GET ve POST):** yalnızca geçerli Supabase JWT. Katılımcı token'lı ya da kimliksiz istek → `403 AI_MOBILE_ONLY`; geçersiz/süresi dolmuş
JWT → `401 UNAUTHORIZED`; geçerli JWT ama bu odanın katılımcısı değil, oda yok ya da aynı hesap iki rolde → hepsi aynı `403 INVALID_TOKEN`
(oda varlığı sızmaz).

- `POST /api/users/ai-consent` `{ "version": "<rıza metni sürümü>" }` (1-32 karakter: harf, rakam, `.` `_` `-`) → `{ ok: true }`.
  Sunucu sürümü yalnızca saklar (`users.ai_consent_at/version`); metin mobilde. Rıza yoksa POST `403 AI_CONSENT_REQUIRED`.
- `GET /api/rooms/[roomCode]/ai-commentary` → 200 `{ status: "none"|"generating"|"ready"|"failed", purchasedByMe, content?, createdAt?, provider?, playersConsented? }`.
  **`provider`** (yalnızca `ready`; GET ve POST): yorumu üreten sağlayıcı `"deepseek" | "groq" | "openrouter"` ya da `null`. İstemci ekranda küçük bir etiketle gösterir; bilinmeyen değeri göstermez.
  `playersConsented` yalnızca `none` iken gelir: odadaki **her** oyuncunun AI rızası var mı (hesaplıda `users.ai_consent_at`, web misafirinde `participants.ai_consent_at`).
  `false` ise POST `403 AI_PARTNER_CONSENT_REQUIRED` döner; mobil "250 coinle aç" yerine "diğer oyuncu izin vermedi" gösterebilir.
  Odanın her katılımcısına ücretsiz (satın alan da, partner de). `none` hata değildir. `content` yalnızca `ready`. Süresi dolmuş oda da
  saklama süresi içinde JWT ile okunabilir (POST için de aynısı geçerli).
- `POST /api/rooms/[roomCode]/ai-commentary` (gövde yok), sıra:
  1. Kimlik → hız sınırı (kullanıcı başına dakikada 5, günde 20; `429 RATE_LIMITED`) → katılımcı → rıza.
  2. Sonuç hazır değilse (`result_ready`/`completed` değil) `409 RESULT_NOT_READY`. **`expires_at` geçmiş odada da satın alma mümkündür** (`ROOM_EXPIRED` yoktur): sonuç, odanın saklama süresi (90 gün) boyunca açılabilir; oda silinmişse (saklama süresi geçmişse) oda bulunamaz ve diğer kimlik hatalarıyla aynı `403 INVALID_TOKEN` döner.
  3. Zaten `ready` kayıt varsa `200 { status:"ready", content, applied:false }` (**coin düşmez**; ikinci kişi okur). `generating` varsa `202 { status:"generating" }`.
  3b. **Yeni üretimden önce** odadaki her oyuncunun AI rızası aranır; eksikse `403 AI_PARTNER_CONSENT_REQUIRED` ("Odadaki diğer oyuncu yapay zekâ yorumuna izin vermedi."),
     **veri gönderilmeden ve coin düşmeden**. (Zaten üretilmiş yorumun okunması bu kuraldan etkilenmez.)
  4. Sağlayıcı kapasitesi yoksa `503 AI_UNAVAILABLE` (**coin düşmeden**, `refunded:false`).
  5. Yarış-güvenli `generating` satırı açılır (odada aynı anda tek aktif kayıt), sonra coin düşer: `reason:"ai_commentary"`, `refId:"<oda kodu>:<attempt>"`,
     250 coin (`COIN_PRICES.ai_commentary`); yetersizse satır silinir, `402 INSUFFICIENT_COINS`.
  6. Ana modelle üretilir (~20 sn zaman aşımı; geçersiz çıktıda bir kez düzeltme turu); olmazsa yedek model. Başarılı: `200 { status:"ready", content, balance, applied:true, purchasedByMe:true }`.
  7. Başarısız: satır `failed`, coin iadesi (`reason:"ai_commentary_refund"`, aynı `refId`; iade yalnızca düşüm gerçekten yapıldıysa), `503 AI_UNAVAILABLE` + `refunded:true`.
     Yeniden denemede `attempt` artar (yeni coin referansı).
  8. 2 dakikadan uzun `generating` kalan (sunucu çökmesi) kayıtlar GET/POST sırasında `failed` sayılır ve iade edilir (tembel temizlik).
- `GET /api/users/ai-reports` (JWT) → **düz dizi**, yeniden eskiye (iki tür birlikte), en çok 100. Her satırda `type` vardır:
  `{ type:"room", roomCode, partnerName, relationshipType, headline, createdAt }` (oda yorumu) ve
  `{ type:"solo", sessionId, gameType, pack, headline, createdAt }` (solo analiz, bkz. §10d). Yalnızca kullanıcının SATIN ALDIĞI `ready`
  kayıtlar (partnerin aldıkları çıkmaz). `type` alanı geriye dönük uyumludur (eski istemci yok sayar; oda satırları aynı alanları taşır). JWT'siz `401`.

`content` biçimi (oda dilinde, `rooms.locale`): `{ headline: string, summary: string, strengths: string[1..3], blindSpots: string[1..3], conversationStarters: string[1..3] }`. **Madde sayısı sabit değildir** (prompt v2.4): odadaki olgu sayısına göre değişir, istemci diziyi olduğu kadar çizer. `summary` iki paragraftır (ilki 4-5, ikincisi 3-4 cümle), aralarında boş satır (`\n\n`) vardır (prompt v2.5, ilk paragraf v2.7).
`awards` alanı **kaldırıldı** (prompt v2.3, 2026-11-28; istemci hiç göstermiyordu): yeni yorumlarda yoktur, eski kayıtlarda kalabilir ve yok sayılmalıdır. Ton v2.0'dan itibaren daha eğlenceli ve somuttur; uzunluk sınırları: headline ≤ 180, summary ≤ 1400, strengths/blindSpots ≤ 420/460, conversationStarters ≤ 300 karakter.
Sıralama (orderline) sorularında olgular "cevap" değil "sıralama" olarak anlatılır (1 = en önemli).
Sunucu Zod ile doğrular; yüzde, soru numarası ve JSON kırıntısı gibi içerik kuralları da denetlenir.

**Modele giden veri:** oyuncu adları (≤30 karakter, tek satır, veri olarak), kodda çözülmüş "olgu kartları" (cevaplar/tahminler soru ve seçenek METNİYLE,
benzerlik, "eminim ama ıskaladı" anları), ilişki türü, oda dili, yaş aralığı (ham doğum tarihi **asla**) ve cinsiyet yalnızca İspanyolca odalarda
(dil bilgisi için). Kimlik, token, e-posta gönderilmez. Loglara yalnızca hata türü ve süre girer.

**Veri saklama:** yorum odaya bağlıdır (oda 90 gün sonra silinince gider); satın alan hesabını silerse onun satın aldığı yorumlar da silinir.
`ai_usage_daily`: sağlayıcı başına günlük istek/token toplamı (kişisel veri yok).

---

## 10d. Solo oyunlar için AI analizi — YALNIZCA MOBİL

Oda yorumuyla (§10c) aynı ilkeler ve durum makinesi; **oyundan bağımsız** tasarım. Oturum kimliği tek alandır (`sessionId`); oyun türü sunucuda
oturumdan (`solo_sessions.game`) okunur, istemci göndermez. Şimdilik tek adaptör: `red_flag`. Yeni solo oyun = yeni **oyun adaptörü**
(`lib/ai/solo/<oyun>.ts`) + `lib/ai/solo/registry.ts`'e tek satır; route, tablo (`ai_solo_analyses`), coin/iade akışı, rıza, hata kodları ve mobil
bileşenler DEĞİŞMEZ. Kod: `lib/ai/solo/` (`types`, `registry`, `red-flag`, `envelope`, `prompt`, `generate`, `store`), çekirdek `lib/ai/structured.ts`.

**Kimlik (GET ve POST):** yalnızca geçerli Supabase JWT. Oturum token'ı ile gelen / kimliksiz istek → `403 AI_MOBILE_ONLY`; geçersiz JWT → `401 UNAUTHORIZED`.
Oturum yok, başkasının oturumu ya da anonim web oturumu (`user_id` boş) → hepsi AYNI `404 SESSION_NOT_FOUND` (varlık sızmaz). Oyun türü kayıtlı değilse
`400 INVALID_PAYLOAD` (500 değil).

- `GET /api/solo/{sessionId}/ai-analysis` → 200 `{ status: "none"|"generating"|"ready"|"failed", purchasedByMe, gameType, content?, createdAt?, provider? }` (`provider`: oda yorumuyla aynı; `ready` olan GET ve POST yanıtlarında).
  `none` hata değildir. `content` yalnızca `ready`. Takılmış (2 dk) `generating` kayıtlar okuma sırasında `failed` sayılır ve iade edilir.
- `POST /api/solo/{sessionId}/ai-analysis` (gövde yok), sıra: kimlik → hız sınırı (kullanıcı başına dakikada 5, günde 20; `429 RATE_LIMITED`) → oturum sahipliği
  → rıza (`403 AI_CONSENT_REQUIRED`; aynı `ai-v1`) → oturum tamamlanmamışsa `409 RESULT_NOT_READY` → zaten `ready` ise `200 { status:"ready", gameType, content,
  applied:false }` (coin düşmez), `generating` ise `202 { status:"generating", gameType }` → kapasite yoksa `503 AI_UNAVAILABLE` (coin düşmeden, `refunded:false`)
  → yarış-güvenli tek aktif kayıt → coin düş (`reason:"solo_ai"`, 250 coin; `refId = "<sessionId>:<attempt>"`: yeniden denemede `attempt` artar, bedava deneme olmaz;
  yetersizse `402 INSUFFICIENT_COINS`, kayıt silinir) → ana model, olmazsa yedek model → başarı: `200 { status:"ready", gameType, content, balance, applied:true, purchasedByMe:true }`;
  başarısızlık: satır `failed`, coin iadesi (`reason:"solo_ai_refund"`, aynı `refId`; yalnızca düşüm yapıldıysa) ve `503 AI_UNAVAILABLE` + `refunded:true` + `gameType`.
- `GET /api/users/solo-history` (+ detay): her öğede `gameType` ve `aiStatus`. `GET /api/users/ai-reports`: `type:"solo"` satırları (bkz. §10c).

**İçerik zarfı (oyundan bağımsız; `content`):**
```json
{ "gameType": "red_flag", "headline": "…", "summary": "…",
  "sections": [ { "id": "green_zone", "kind": "bullets", "title": "Rahat bölgen", "items": ["…"] },
                { "id": "self_questions", "kind": "questions", "title": "Kendine sor", "items": ["…", "…"] } ] }
```
- `kind`: `text` (`text` alanı), `bullets` (`items[]`), `questions` (`items[]`). **İstemci bilinmeyen `kind`/`id`'yi yok sayar**; sıra sunucudan gelir.
- `title` sunucuda oturum diline göre (tr/en/es) verilir, mobil yazı eklemez. Boş bölümler zarfa girmez (ör. kırmızı kart yoksa `red_lines` gelmez).
- `items` en çok 3 (şemada zorlanır; `solo-v1.0` kayıtlarında 4 olabilir). **AI çıktısında sayı, yüzde, emoji ya da ızgara yoktur**: 3×3 ızgara, bayrak oranları, tolerans çubuğu oyunun kendi sonuç
  verisinden (`complete` / `solo-history`) çizilir.
- Red Flag bölümleri: `green_zone` (bullets), `red_lines` (bullets), `gray_areas` (bullets), `self_questions` (questions, 2-4).

**Modele giden veri (Red Flag):** set kategorisi (arkadaşlık/sevgili), 9 kartın senaryo metni (herkese açık içerik) + tema + seçilen bayrak, kodda hesaplanmış sayılar
(Green/Yellow/Red adedi, tolerans, profil türü). Ad, cinsiyet, doğum tarihi, e-posta, kimlikler GİTMEZ; solo AI'a cinsiyet gitmez (CLAUDE.md §9). Prompt sürümü
`solo-v1.4` (`ai_solo_analyses.prompt_version`). Red Flag zarfının ilk bölümü `common_thread` (`kind: "text"`, seçimleri birleştiren örüntü paragrafı); eski kayıtlarda yoktur.

**Saklama:** analiz oturuma bağlıdır; oturum silinince (90 günlük temizlik, hesap silme) ve satın alan kullanıcı silinince analiz de silinir (cascade).
Migration: `20260617000000_ai_solo_analysis.sql`.

---

## 10e. Kılavuzlar (statik dosya; API ucu YOK)

Kılavuz = bir özel gün için önerilen oda oyunları listesi. Veritabanı tablosu, `/api/guides` ucu ya da kullanıcıya özel mantık **yoktur**:
içerik web reposunda üç statik dosyadır ve herkese açıktır (kilit mobil arayüzde, kullanıcının paketine göre hesaplanır).
Yeni kılavuz yayınlamak = dosyaları düzenleyip deploy etmek (mobil sürüm gerekmez).

- `GET https://www.gameofus.app/guides/{tr|en|es}.json` — kimlik gerekmez. Başlık: `Cache-Control: public, max-age=300, s-maxage=300, stale-while-revalidate=86400` (`next.config.ts`, `headers()`); değişiklik dakikalar içinde yansır.
- Dosya: `{ "version": 1, "guides": [ … ] }`. Üç dosyada **aynı** id'ler, aynı adım sayısı/sırası ve aynı yapısal alanlar; yalnızca `occasion`, `title`, `subtitle` ve adım `title`/`description` metinleri dile göre değişir.
- Kılavuz: `id` (kararlı, benzersiz; mobil tamamlandı işaretlerini bununla tutar, yıl ekle: `valentines-day-2027`), `slug`, `occasion`, `title`, `subtitle`,
  `relationshipTypes` (`friend|dating|partner` dizisi; tek eleman → mobil bağ türünü hazır seçer, birden fazla → kullanıcı seçer), `minTier` (şimdilik `lite`; kilidi mobil hesaplar),
  `players` (2), `startsAt`/`endsAt` (isteğe bağlı, ISO UTC; yalnızca ana sayfadaki "özel gün" şeridinin penceresi, dışında da Profil → Kılavuzlar'da görünür), `steps`.
- Adım: `order` (1'den ardışık), `title`, `description`, `minutes` (tahmini süre), `mode` (`secret_choice|prediction|orderline|mixed`; solo/Red Flag girilemez),
  `categorySlug` (`null` = Karışık Sürpriz; yoksa mevcut bir kategori), `questionCount` (5 | 10). Toplam süre/adım sayısı dosyada yazılmaz, mobil hesaplar. Bilinmeyen alanlar istemcide yok sayılır.
- **Kapak görseli:** dosyada alan yok; mobil yolu kimlikten türetir: `GET /guides/img/{id}.jpg` (`public/guides/img/{id}.jpg`; `max-age=3600`). Görsel ≤ 150 KB olmalı (`check-guides` aşarsa hata verir, deploy durur; sağlanan görseller 1000×805, ~100 KB); görsel yoksa yalnızca uyarı verir.
- **Kimlik ve yıl:** tarihe bağlı kılavuzlarda id'ye yıl eklenir (`valentines-day-2027`, `new-years-eve-2026`): her yıl yeni kılavuz sayılır, mobildeki tamamlandı işaretleri sıfırlanır. Sürekli geçerli kılavuzda yıl yoktur (`birthday`, pencere yok).
- Adımlar öneridir: metinlerde "sırayla oyna" dayatması yazılmaz. Her adımda mobil oda kurma ekranını o adımın ayarlarıyla hazır açar. `mixed` ve `questionCount: 10` mobilde `lite`+ gerektirir (kılavuz zaten `lite`).
- **Kategori kuralı:** adımın kategorisi kılavuzun **her** `relationshipTypes` değerine açık olmalı (oda kurma ekranı bağ türüne göre doğrular; uyumsuzsa sunucu `INVALID_PAYLOAD` verir). Örn. `["dating","partner"]` kılavuzunda `romance` (yalnızca Sevgili) ya da `future` (yalnızca Evli) kullanılamaz; ortak kategoriler `communication`, `lifestyle`, `values`. Premium/18+ kategori (`bold`) girilemez. `friend` içeren kılavuzda romantik kategori bu yüzden zaten giremez.
- **Doğrulama:** `node scripts/check-guides.mjs` (`npm run check:guides`). `npm run build` bununla başlar, hata verirse (çıkış 1) derleme/deploy durur. Hata: geçersiz JSON/şema, id'lerin 3 dosyada farklı olması, adım sayısı/yapı farkı, oda dışı mod, bilinmeyen/premium/uyumsuz kategori, `questionCount` ≠ 5|10, `startsAt ≥ endsAt`. Uyarı (deploy'u durdurmaz): "sırayla/in order/en orden" dayatması, aşırı uzun başlık.
  Docker imajında betik ve `seeds/v2` için `.dockerignore` istisnası vardır.

## 10f. Mağaza: yasal sayfalar ve bağlantılar

Üç dilde (`tr` / `en` / `es`), herkese açık, giriş gerektirmez. Dilsiz yol (`/privacy`) tarayıcı diline göre yönlendirir.
- Gizlilik Politikası: `https://www.gameofus.app/{dil}/privacy`
- Kullanım Koşulları (EULA; Apple'ın özel EULA için istediği maddeler "Uygulama mağazaları" bölümünde): `https://www.gameofus.app/{dil}/terms`
- Hesap silme: `https://www.gameofus.app/{dil}/account-deletion` (metin gizlilik politikasının `#account-deletion` bölümünden üretilir)
- `https://www.gameofus.app/app-ads.txt` (bkz. §2)
- **iOS evrensel bağlantılar:** `https://www.gameofus.app/.well-known/apple-app-site-association` (yönlendirmesiz `200`, `Content-Type: application/json`, uzantısız;
  `app/.well-known/apple-app-site-association/route.ts`). Uygulama kimliği `B9K63ZPD7Z.app.gameofus` (Ekip ID + bundle ID). Paylaşım linkleri dil önekiyle üretildiği için
  (`/{tr|en|es}/game/room/{kod}`) desenler hem `/game/room/*` hem `/tr|en|es/game/room/*`'dir. Mobil, gelen yolu `/{dil}/game/room/{kod}` ve `/game/room/{kod}` olarak çözmelidir.
  Android karşılığı (`assetlinks.json`) henüz yok.

---

## 10. `POST /api/feedback`

Sonuç ekranı mini anketi. Bir katılımcı oda başına tek kayıt tutar (upsert); önce puan, sonra AI ilgisi/yorum
aynı satıra eklenir. Yalnızca sonuçlar hazır olduktan sonra kabul edilir. Cevap/tahmin içeriği saklanmaz.

```json
{ "roomCode": "X7K2P9QM", "rating": 5, "wantsAi": "yes", "comment": "Çok eğlenceliydi", "platform": "web" }
```

- **Solo oyun anketi:** `roomCode` yerine `soloSessionId` gönderilir; token oturumun `token_hash`'ine karşı doğrulanır
  (`INVALID_TOKEN`), bilinmeyen oturum `SESSION_NOT_FOUND`, tamamlanmamış oturum `RESULT_NOT_READY`. Oturum başına tek
  kayıt (`solo_session_id` unique, upsert).
- Token zorunlu (`INVALID_TOKEN`). `rating`: 1–5 tamsayı. `wantsAi`: `yes|maybe|no` (opsiyonel).
  `comment` ≤ 500 karakter (kırpılır). `platform`: `mobile` ise `mobile`, aksi halde `web`.
- Oda `result_ready`/`completed` değilse `RESULT_NOT_READY`.
- Yalnızca gönderilen alanlar yazılır; önceki değerler (ör. yorum) korunur.

Yanıt `201`: `{ "saved": true }`.
