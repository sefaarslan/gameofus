# Blöf: yeni akış — mobil için yapılacaklar

Web'de uygulandı (2026-12-01). Sunucu artık yalnızca yeni akışı destekler: **bu sürüm yayına girince mobildeki eski Blöf akışı oyunu
bitiremez** (`LIE_REQUIRED`). Uç ayrıntıları: `docs/API_SPEC.md` §7, §8, §9. Veritabanı değişikliği yok.

## Akış
1. **Cevapla:** her soruda yalnızca Evet / Hayır, tek dokunuşla gönder ve sonraki soruya geç. Alt not: "Şimdilik doğruyu söyle. Sonunda N cevabını ters çevireceksin."
2. **Yalanını seç:** tüm cevaplar listede; tam N tanesi seçilir (seçilende "{ad} “Hayır” görecek"). Tek düğme: "Gönder ve bitir".
3. **Yakala:** karşı tarafın cevapları listede; tam N tanesi "Yalan!" diye işaretlenir. Düğme: "Cevapları aç".
4. **Sonuç (aynı ekran):** skor kartı (Sen x/N · karşı taraf y/N, "Bu turu … aldı" / "Berabere" / "henüz avını yapmadı"), açılan cevaplar
   (Yakaladın / Yalandı, kaçırdın / Doğruyu söylemişti / Doğruydu), kendi yalanların (yakaladı / inandı / henüz bakmadı).

N = `state.bluff.lieCards` (5 soruda 2, 10 soruda 3). Avda `results.bluff.rights` (aynı sayı).

## API farkları
| Yer | Eski | Yeni |
|---|---|---|
| `submit-turn` | `answerValue`, `predictedValue`, `isLie` | yalnızca `questionId`, `answerValue` (diğerleri yok sayılır; `LIE_LIMIT` yok) |
| `complete` | `lieQuestionId` (yalan yoksa) | **`lieQuestionIds`: tam N kimlik, her zaman** |
| `results` call | `items[].myPrediction`, 1..N seçim | `myPrediction` yok, **tam N** seçim |
| `results` reveal | `titles` | `titles` yok; blöfte Okuma Skoru'nu göstermeyin |
| `bluff-calls` | 1..N `suspects` | tam N `suspects` |

## Mobilde kaldırılacaklar
Tanıtım ekranı, Yalan Kartı ve sayaçları, tahmin bölümü, "yalan seçmeden bitirme" uyarısı, soru soru açılış ve final ekranı, unvanlar,
blöf sonucundaki ayrı döküm. İlgili dosyalar: `src/components/bluff/*`, `src/hooks/use-game-state.ts`, `src/lib/api.ts`.

## Metinler
Web'deki karşılıkları: `messages/{tr,en,es}.json` → `game.bluff`, `results.bluff`, `create.mode.bluffHow`.
