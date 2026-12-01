// Blöf modu birim testleri (lib/bluff.ts, lib/bluff-view.ts; veritabanı yok):  node --no-warnings scripts/test-bluff.mjs
import { callStats, fooledCount, impliedTruth, isBluffCall, lieCountFor, lieFor, oppositeChoice, pickExactly, readChoice, shownChoice } from "../lib/bluff.ts";
import { callItems, callsDone, revealView, scoreCalls } from "../lib/bluff-view.ts";

let fails = 0;
const ok = (c, m) => { console.log((c ? "✔ " : "✗ ") + m); if (!c) fails++; };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}${JSON.stringify(a) === JSON.stringify(b) ? "" : ` (gelen: ${JSON.stringify(a)})`}`);
const v = (value) => ({ value });

// ── Seçimler ve yalanlar ────────────────────────────────────────────────────
ok(readChoice(v("yes")) === "yes" && readChoice(v("no")) === "no", "Evet / Hayır okunur");
ok(readChoice(v("unsure")) === null && readChoice({ value: 1 }) === null && readChoice(undefined) === null && readChoice("yes") === null, "Kararsız ve geçersiz biçim reddedilir");
ok(oppositeChoice("yes") === "no" && oppositeChoice("no") === "yes", "ters seçim");
eq([lieFor(v("yes")), lieFor(v("no")), lieFor(v("unsure"))], [v("no"), v("yes"), null], "yalan her zaman gerçeğin tersi");
eq([lieCountFor(5), lieCountFor(10)], [2, 3], "sabit yalan sayısı: 5 soruda 2, 10 soruda 3");
ok(lieCountFor(1) === 1, "listede olmayan soru sayısında en az 1");
const ids = ["a", "b", "c"];
eq([...pickExactly(["b", "a"], 2, ids)].sort(), ["a", "b"], "seçim: tam sayıda, tekrarsız, listeden");
ok([["a"], ["a", "b", "c"], ["a", "a"], ["a", "x"], ["a", 5], "ab", null].every((x) => pickExactly(x, 2, ids) === null), "seçim: eksik, fazla, tekrarlı, yabancı ve biçimsiz girdi reddedilir");
ok(shownChoice(v("yes"), null) === "yes" && shownChoice(v("yes"), v("no")) === "no", "gösterilen: yalan varsa o, yoksa gerçek");
ok(impliedTruth("yes", "bluff") === "no" && impliedTruth("yes", "believe") === "yes", "karar, gerçek cevap tahminine çevrilir");
ok(isBluffCall("believe") && isBluffCall("bluff") && !isBluffCall("Blöf") && !isBluffCall(null), "karar değerleri");

// ── Puan: yakalanan yalan ───────────────────────────────────────────────────
const c = (isLie, call) => ({ isLie, call });
const sample = [c(true, "bluff"), c(true, "believe"), c(false, "believe"), c(false, "bluff"), c(false, "believe")];
eq(callStats(sample), { liesCaught: 1, liesTotal: 2, doubtedTruths: 1 }, "blöf avı istatistiği");
ok(callStats([c(true, "believe"), c(false, "believe"), c(false, "believe")]).liesCaught === 0, "her şeye inanan 0 yalan yakalar (puan alamaz)");
ok(fooledCount(sample) === 1, "kandırma = yakalanamayan yalan sayısı");
ok(fooledCount([c(false, "believe")]) === 0, "inanılan doğru kandırma sayılmaz");

// ── Görünümler ──────────────────────────────────────────────────────────────
const ME = "me", HER = "partner";
const details = [
  { questionId: "q2", roundOrder: 2, answers: [{ participantId: ME, answerValue: v("no"), shownValue: null }, { participantId: HER, answerValue: v("yes"), shownValue: null }] },
  { questionId: "q1", roundOrder: 1, answers: [{ participantId: ME, answerValue: v("yes"), shownValue: v("no") }, { participantId: HER, answerValue: v("no"), shownValue: v("yes") }] },
];
// Av satırları: tahmin edilen değer karardan türer (gösterilenler: HER → q1 yes, q2 yes; ME → q1 no, q2 no)
const rows = (who, shown, calls) => calls.flatMap((c, i) => (c ? [{ predictor_participant_id: who, question_id: `q${i + 1}`, predicted_value: v(impliedTruth(shown[i], c)), bluff_call: c }] : []));
const preds = (mine, theirs) => [...rows(ME, ["yes", "yes"], mine), ...rows(HER, ["no", "no"], theirs)];

ok(!callsDone([], ME) && !callsDone([{ predictor_participant_id: ME, question_id: "q1", predicted_value: v("yes"), bluff_call: null }], ME), "karar yoksa blöf avı bitmemiş");
ok(callsDone(preds(["bluff", "believe"], []), ME), "kararlar yazılınca bitmiş");

const items = callItems(details, HER);
eq(items, [
  { questionId: "q1", roundOrder: 1, shownAnswer: v("yes") },
  { questionId: "q2", roundOrder: 2, shownAnswer: v("yes") },
], "av maddeleri: sıralı, yalnızca gösterilen cevap");

// Sızıntı: gösterilenler aynı, gerçekler farklı → av görünümü birebir aynı
const flipped = structuredClone(details);
flipped[0].answers[1] = { participantId: HER, answerValue: v("no"), shownValue: v("yes") }; // artık yalan
flipped[1].answers[1] = { participantId: HER, answerValue: v("yes"), shownValue: null }; // artık doğru
eq(callItems(flipped, HER), callItems(details, HER), "av görünümü gerçek cevaptan bağımsız (sızıntı yok)");

const half = revealView(details, preds(["bluff", "believe"], []), ME, HER);
eq(half.summary.me, { callsDone: true, caught: 1, total: 1, falseAlarms: 0, lies: 1, fooled: null }, "açılış (karşı taraf karar vermedi)");
eq(half.summary.partner, { callsDone: false, caught: null, total: null, falseAlarms: null, lies: 1, fooled: 0 }, "karşı tarafın av puanı bekliyor");
ok(half.questions.get("q1").partnerCall === null && half.questions.get("q1").partnerLie && half.questions.get("q1").myCall === "bluff", "soru dökümü");

const full = revealView(details, preds(["believe", "bluff"], ["bluff", "believe"]), ME, HER);
eq(full.summary.me, { callsDone: true, caught: 0, total: 1, falseAlarms: 1, lies: 1, fooled: 0 }, "açılış: iki taraf da karar verdi (ben)");
eq(full.summary.partner, { callsDone: true, caught: 1, total: 1, falseAlarms: 0, lies: 1, fooled: 1 }, "açılış: iki taraf da karar verdi (karşı)");

// Okuma Skoru av kararlarından
ok(scoreCalls(details, []).readingScore === 0 && scoreCalls(details, []).details.every((d) => d.predictions.length === 0), "karar yokken skor 0, tahmin yok");
const one = scoreCalls(details, preds(["bluff", "believe"], []));
ok(one.readingScore === 100 && one.details.find((d) => d.questionId === "q1").predictions[0].result === "correct", "doğru kararlar doğru tahmin sayılır");
ok(scoreCalls(details, preds(["bluff", "believe"], ["believe", "believe"])).readingScore === 75, "iki tarafın kararları birlikte: 4 tahminin 3'ü doğru");

console.log(fails ? `\n${fails} test başarısız` : "\nTüm testler geçti");
process.exit(fails ? 1 : 0);
