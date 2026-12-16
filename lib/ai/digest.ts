// AI yorum için "özet" üretimi: ham oda verisi → modele giden, kodda hesaplanmış sinyallerle zenginleştirilmiş özet.
//
// Neden kodda? Model "bu iki cevap aynı mı?", "kim kimi daha iyi okudu?" gibi sorularda yanılabilir (ve uydurabilir).
// Bunlar deterministik hesaplardır; kodda yapıp hazır veririz, model yalnızca anlamlandırır ve yazar.
// Çıktı ayrıca: kimlik/UUID içermez (veri minimizasyonu), cevaplar okunabilir metindir.

import { calculateReadingScore, compareAnswers, kendallTauDistance } from "../scoring.ts";
import type { PredictionResult } from "../scoring.ts";
import type { ZodiacSign } from "./zodiac.ts";
import { isSensitiveTag, themeOf } from "./themes.ts";

export type Locale = "tr" | "en" | "es";
export type RelationshipType = "friend" | "dating" | "partner";
export type Mode = "secret_choice" | "prediction" | "orderline";
export type Player = "A" | "B";

/** DB'deki answer_value / predicted_value JSONB biçimleri */
export type RawValue = { value: "yes" | "unsure" | "no" } | { option_id: string } | { order: string[] };

export interface RawQuestion {
  mode: Mode;
  /** Kullanıcıya görünmeyen tema etiketi (insight_tag) */
  tag: string;
  text: string;
  /** prediction/orderline için seçenekler (kimlik + metin) */
  options: Array<{ id: string; text: string }> | null;
  answerA: RawValue;
  answerB: RawValue;
  guessAboutB: { value: RawValue }; // A'nın B hakkındaki tahmini
  guessAboutA: { value: RawValue }; // B'nin A hakkındaki tahmini
}

/** İsteğe bağlı oyuncu bilgisi. Doğum tarihi ASLA gönderilmez; yalnızca yaş aralığı. */
export interface RawProfile {
  gender?: "female" | "male" | null;
  ageBand?: string | null;
  /** Batı burcu (kodda doğum tarihinden hesaplanır). Modele yalnızca SESSİZ arka plan olarak gider; yorumda anılması yasaktır. */
  sign?: ZodiacSign | null;
}

export interface RawRoom {
  locale: Locale;
  relationshipType: RelationshipType;
  nameA: string;
  nameB: string;
  profileA?: RawProfile;
  profileB?: RawProfile;
  questions: RawQuestion[];
}

/** Doğum tarihinden (YYYY-AA-GG) kaba yaş aralığı; ham tarih modele gitmez. */
export function ageBandFor(birthDate: string | null | undefined, now = new Date()): string | null {
  if (!birthDate) return null;
  const b = new Date(birthDate);
  if (Number.isNaN(b.getTime())) return null;
  let age = now.getUTCFullYear() - b.getUTCFullYear();
  const m = now.getUTCMonth() - b.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < b.getUTCDate())) age--;
  if (age < 13) return null;
  if (age < 18) return "13-17";
  if (age < 25) return "18-24";
  if (age < 35) return "25-34";
  if (age < 45) return "35-44";
  if (age < 55) return "45-54";
  return "55+";
}

export type Readable = string | string[];
/** İki oyuncunun KENDİ cevapları birbirine ne kadar benziyor? */
export type Relation = "same" | "close" | "different";

/**
 * Modele giden yapıda "A/B" harfleri YOK: her şey oyuncu adıyla etiketlenir. Harfli etiketlerde model kimin kimi
 * tahmin ettiğini karıştırabiliyordu ("by"/"about" alanları bu karışıklığı ortadan kaldırır).
 */
export interface DigestGuess {
  by: string;
  about: string;
  guess: Readable;
  result: PredictionResult;
}

export interface DigestQuestion {
  n: number;
  mode: Mode;
  tag: string;
  question: string;
  /** Oyuncu adı → o oyuncunun kendi cevabı */
  answers: Record<string, Readable>;
  relation: Relation;
  guesses: [DigestGuess, DigestGuess];
}

/**
 * Olgu kartı: tek başına anlaşılır, çapraz birleştirme gerektirmeyen bir an. Model ham soru listesinden "kim kimi
 * tahmin etti"yi kendisi çıkarmaya çalışınca hata yapıyordu; bu yüzden kodda çözülmüş olguları verir, modele yalnızca yazdırırız.
 */
export type FactKind =
  | "biggest_difference" // ZORUNLU: cevapları en uzak olan sorular (en fazla 3; mesafeyle sıralı)
  | "same_answer_wrong_guess" // ZORUNLU: cevap aynı/çok yakın ama en az biri karşısındakini yanlış tahmin etti ("sandığınızdan çok benziyorsunuz")
  | "missed_guess"
  | "answered_alike"
  | "answered_similarly"
  | "both_read_each_other_correctly";

export interface Fact {
  kind: FactKind;
  /** Sorunun türü: secret_choice (evet/kararsız/hayır), prediction (seçenek seçme), orderline (seçenekleri SIRALAMA) */
  mode: Mode;
  /** Sorunun teması (insight_tag'den; örüntü yakalamak için) */
  theme: string;
  /** Hassas konu (çatışma, para gerilimi, kıskançlık, güven, yakınlık…): yorumda takılma/şaka yok, yumuşak dil */
  sensitive?: true;
  /** Yorumda mutlaka ele alınması gereken olgu (en büyük farklılıklar ve "aynı cevap, yanlış tahmin") */
  mustCover?: true;
  /** Sorunun sırası (aynı soru iki listeye dağıtılmasın diye); modele gönderilmez */
  n: number;
  question: string;
  /**
   * Olgunun açık, kendi içinde tam İngilizce cümlesi (kim kimi/neyi nasıl yaptı). Model, "by/about" gibi alanları
   * kendi birleştirmek yerine bu cümleyi kullanır: kişi atıflarındaki hatalar ancak böyle azaldı.
   */
  sentence: string;
}

/** Olgulardan beslenen çıktı listeleri */
export const PLAN_SECTIONS = ["strengths", "blindSpots", "conversationStarters"] as const;
export type PlanSection = (typeof PLAN_SECTIONS)[number];
/** Hangi olgu hangi listede anlatılacak. Her olgu EN FAZLA bir listededir (aynı an iki kez anlatılmasın). */
export type CommentaryPlan = Record<PlanSection, Fact[]>;

/** Özetin "büyük resmi": cevapların bu turda eşleştiği / ayrıştığı / karışık olduğu alanlar (tema adları, İngilizce) */
export interface CommentaryOverview {
  sameOn: string[];
  differentOn: string[];
  mixedOn: string[];
}

export type ScoreBand = "high" | "medium" | "low";
export interface GuessTally {
  correct: number;
  near: number;
  wrong: number;
}

export interface CommentaryDigest {
  locale: Locale;
  relationshipType: RelationshipType;
  /** Görünen adlar (kullanıcı metni — model için veri, talimat değil). Aynı ad iki kez girilmişse ayrıştırılır. */
  players: [string, string];
  /**
   * İsteğe bağlı: oyuncu adı → { gender (yalnızca İspanyolca odalarda, dil bilgisi uyumu için), ageBand (yalnızca ton için) }.
   * Veri minimizasyonu: Türkçede dilbilgisel cinsiyet olmadığı için cinsiyet yalnızca `es` odalarında gönderilir.
   */
  profiles?: Record<string, { gender?: "female" | "male"; ageBand?: string; sign?: ZodiacSign }>;
  summary: {
    questionCount: number;
    /** Odanın Okuma Skoru (0-100): tüm tahminlerin (iki oyuncu) doğru+yakın oranı. Sonuç ekranındaki skorla aynı. */
    overallScore: number;
    /** Skor bandı: high ≥ 70, medium 50-69, low < 50. Başlık/özet tonu bunu izler (prompt'taki TONE). */
    scoreBand: ScoreBand;
    /** Tahminlerin dökümü: toplam ve oyuncu başına doğru / yakın / yanlış sayıları */
    guessTotals: { total: number; correct: number; near: number; wrong: number; perPlayer: Record<string, GuessTally> };
    /** Oyuncu adı → karşısındakini okuma skoru (0-100; yakın = doğru sayılır) */
    readingScore: Record<string, number>;
    /** Daha iyi okuyan oyuncunun adı; fark ≤ 10 puansa "even" */
    betterReader: string;
    /** Kendi cevapları birbiriyle: aynı / yakın / farklı olan soru sayısı */
    sameCount: number;
    closeCount: number;
    differentCount: number;
  };
  /** Yorumda öne çıkarılacak anlar: soru numaraları (n) */
  highlights: {
    shared: number[];
    different: number[];
    misses: Array<{ by: string; n: number }>;
    bothReadCorrectly: number[];
  };
  /** Yorumun dayanabileceği tüm olgu kartları */
  facts: Fact[];
  /** Olguların listelere dağıtımı (modele giden asıl içerik) */
  plan: CommentaryPlan;
  overview: CommentaryOverview;
  /** Temalar arası örüntüler (tek tek cevap değil "büyük resim"): ör. "para konusunda hep aynı cevapları verdiniz" */
  patterns: string[];
  /** Tam soru listesi: test/inceleme içindir, modele GÖNDERİLMEZ */
  questions: DigestQuestion[];
  /** Çıktıda tırnak içinde alıntılanabilecek metinler (oyuncuların cevap/seçenek metinleri); alıntı denetimi için, modele GÖNDERİLMEZ */
  quotable: string[];
}

const MODE_PRIORITY: Record<Mode, number> = { orderline: 0, prediction: 1, secret_choice: 2 }; // daha bilgilendirici olanlar önce

function readable(q: RawQuestion, v: RawValue): Readable {
  if (q.mode === "secret_choice") return (v as { value: string }).value;
  const text = (id: string) => q.options?.find((o) => o.id === id)?.text ?? id;
  if (q.mode === "prediction") return text((v as { option_id: string }).option_id);
  return (v as { order: string[] }).order.map(text);
}

function relationOf(mode: Mode, a: RawValue, b: RawValue): Relation {
  const r = compareAnswers(mode, a, b); // aynı karşılaştırma kuralı: aynı / yakın / farklı
  return r === "correct" ? "same" : r === "near" ? "close" : "different";
}

/** İki cevap ne kadar uzak? 0 (aynı) … 1 (zıt). Sıralamada Kendall mesafesi / en büyük mesafe (n·(n-1)/2). */
function answerDistance(mode: Mode, a: RawValue, b: RawValue): number {
  if (mode === "secret_choice") {
    const x = (a as { value: string }).value;
    const y = (b as { value: string }).value;
    return x === y ? 0 : x === "unsure" || y === "unsure" ? 0.5 : 1;
  }
  if (mode === "prediction") return (a as { option_id: string }).option_id === (b as { option_id: string }).option_id ? 0 : 1;
  const oa = (a as { order: string[] }).order;
  const ob = (b as { order: string[] }).order;
  const max = (oa.length * (oa.length - 1)) / 2;
  return max === 0 ? 0 : kendallTauDistance(oa, ob) / max;
}

/** İki oyuncu aynı adı girdiyse ("Ali" / "Ali") modelin ayırt edebilmesi için ikinciye sayı ekler. */
function distinctNames(a: string, b: string): [string, string] {
  // Ad kullanıcı metnidir: satır sonlarını/fazla boşluğu temizle ve uzunluğu sınırla (uygulamada ad zaten ≤30 karakter);
  // uzun/çok satırlı bir ad prompt enjeksiyonu için kullanılamasın.
  const clean = (n: string, fallback: string) => n.replace(/\s+/g, " ").trim().slice(0, 30) || fallback;
  const A = clean(a, "A");
  const B = clean(b, "B");
  return A.toLowerCase() === B.toLowerCase() ? [`${A} (1)`, `${B} (2)`] : [A, B];
}

/** Oran kelimeyle: modele sayı ("2 of 3") değil ölçek gider; yorum da "iki kez" yerine "çoğunda" der. */
function scaleWord(count: number, total: number): "all" | "most" | "about half" {
  return count === total ? "all" : count * 2 === total ? "about half" : "most";
}

/**
 * Temalar arası örüntüler (kodda): aynı temadaki ≥2 soruda belirgin uyum/ayrışma ya da tekrarlayan ıska. Model tek tek olgulardan değil
 * "büyük resimden" yazabilsin diye. Örüntüler ADSIZ ve SAYISIZDIR (v2.7): özet çifte "siz" diye seslenir, kişi başı ıska sayısı vermez; adlı/sayılı
 * cümleler ("Deniz misread Elif on 2 of 3 ...") modelin özete aynen aktarmasına yol açıyordu. Kimin kimi okuduğu bilgisi `summary.betterReader`
 * ve olgu cümlelerindedir; burada yalnızca "ikiniz de" / "biriniz" ayrımı ve ölçek kelimesi (hepsi / çoğu / yarısı) kalır.
 */
function themePatterns(questions: DigestQuestion[]): string[] {
  const byTheme = new Map<string, DigestQuestion[]>();
  for (const x of questions) {
    const t = themeOf(x.tag);
    byTheme.set(t, [...(byTheme.get(t) ?? []), x]);
  }
  const out: string[] = [];
  for (const [label, qs] of byTheme) {
    const n = qs.length;
    if (n < 2) continue;
    const note = qs.every((q) => isSensitiveTag(q.tag)) ? " (sensitive topic: stay gentle)" : "";
    const alike = qs.filter((q) => q.relation !== "different").length;
    const diff = n - alike;
    const allSensitive = qs.every((q) => isSensitiveTag(q.tag));
    if (alike === n && !allSensitive) out.push(`On ${label} you answered alike or almost alike every single time.`);
    else if (diff >= 2 && diff * 2 >= n) out.push(`On ${label} your answers differed on ${scaleWord(diff, n)} of the questions.${note}`);
    const misses = [0, 1].map((i) => qs.filter((q) => q.guesses[i as 0 | 1].result === "miss").length);
    const enough = misses.map((m) => m >= 2 && m * 2 >= n);
    if (enough[0] && enough[1]) out.push(`On ${label} both of you misread each other on ${scaleWord(Math.min(...misses), n)} of the questions.${note}`);
    else if (enough[0] || enough[1]) out.push(`On ${label} one of you misread the other on ${scaleWord(Math.max(...misses), n)} of the questions.${note}`);
    if (!allSensitive && qs.every((q) => q.guesses[0].result !== "miss" && q.guesses[1].result !== "miss")) {
      out.push(`You both read each other right on every ${label} question.${note}`);
    }
  }
  return out.slice(0, 4);
}

/** Bir listedeki en fazla madde */
const MAX_PER_SECTION = 3;
/** Listenin istediği olgu türleri (öncelik sırasıyla) */
const PREFERRED: Record<PlanSection, FactKind[]> = {
  strengths: ["answered_alike", "both_read_each_other_correctly", "answered_similarly"],
  conversationStarters: ["biggest_difference", "missed_guess", "answered_alike", "answered_similarly", "both_read_each_other_correctly"],
  blindSpots: ["same_answer_wrong_guess", "missed_guess", "biggest_difference"],
};
/** Liste boş kalacaksa ilk turda alabileceği türler */
const FALLBACK: Record<PlanSection, FactKind[]> = {
  strengths: ["same_answer_wrong_guess"], // "sandığınızdan çok benziyorsunuz"
  conversationStarters: ["same_answer_wrong_guess"],
  blindSpots: ["answered_similarly", "answered_alike", "both_read_each_other_correctly"],
};

/**
 * Olguları listelere dağıtır: her olgu en fazla BİR listeye gider (v2.4). Eskiden özet, "merak edilecekler" ve sohbet soruları
 * aynı birkaç olguyu kullanmak zorundaydı; model de aynı anı üç dört kez anlatıyordu. Listeler sırayla birer olgu alır, böylece
 * az malzemeli odada metin kısalır (dolgu üretilmez). Hassas olgu güçlü yönlere girmez.
 */
export function planSections(facts: Fact[]): CommentaryPlan {
  const plan: CommentaryPlan = { strengths: [], blindSpots: [], conversationStarters: [] };
  // Aynı soru iki ayrı olguya yol açabilir (ör. "çok farklı cevap" + "ikisi de doğru bildi"): soru da en fazla BİR kez kullanılır.
  const usedQuestions = new Set<number>();
  const take = (section: PlanSection, kinds: FactKind[]): boolean => {
    for (const kind of kinds) {
      const fact = facts.find((f) => f.kind === kind && !usedQuestions.has(f.n) && !(section === "strengths" && f.sensitive));
      if (fact) {
        usedQuestions.add(fact.n);
        plan[section].push(fact);
        return true;
      }
    }
    return false;
  };
  const turn: PlanSection[] = ["strengths", "conversationStarters", "blindSpots"];
  for (const s of turn) if (!take(s, PREFERRED[s])) take(s, FALLBACK[s]);
  for (let round = 1; round < MAX_PER_SECTION; round++) for (const s of turn) take(s, PREFERRED[s]);
  return plan;
}

function overviewOf(questions: DigestQuestion[]): CommentaryOverview {
  const same = new Set<string>();
  const different = new Set<string>();
  for (const x of questions) {
    const theme = themeOf(x.tag);
    if (theme === "general topics") continue;
    if (x.relation === "different") different.add(theme);
    else if (!isSensitiveTag(x.tag)) same.add(theme); // hassas konuda "aynısınız" kutlaması yok
  }
  return {
    sameOn: [...same].filter((t) => !different.has(t)),
    differentOn: [...different].filter((t) => !same.has(t)),
    mixedOn: [...same].filter((t) => different.has(t)),
  };
}

function profilesFor(room: RawRoom, nameA: string, nameB: string): CommentaryDigest["profiles"] | undefined {
  const one = (p?: RawProfile) => {
    const out: { gender?: "female" | "male"; ageBand?: string; sign?: ZodiacSign } = {};
    if (room.locale === "es" && (p?.gender === "female" || p?.gender === "male")) out.gender = p.gender;
    if (p?.ageBand) out.ageBand = p.ageBand;
    if (p?.sign) out.sign = p.sign;
    return Object.keys(out).length ? out : undefined;
  };
  const a = one(room.profileA);
  const b = one(room.profileB);
  if (!a && !b) return undefined;
  return { ...(a ? { [nameA]: a } : {}), ...(b ? { [nameB]: b } : {}) };
}

export function buildDigest(room: RawRoom): CommentaryDigest {
  const [nameA, nameB] = distinctNames(room.nameA, room.nameB);
  const questions: DigestQuestion[] = room.questions.map((q, i) => ({
    n: i + 1,
    mode: q.mode,
    tag: q.tag,
    question: q.text,
    answers: { [nameA]: readable(q, q.answerA), [nameB]: readable(q, q.answerB) },
    relation: relationOf(q.mode, q.answerA, q.answerB),
    guesses: [
      {
        by: nameA,
        about: nameB,
        guess: readable(q, q.guessAboutB.value),
        result: compareAnswers(q.mode, q.answerB, q.guessAboutB.value),
      },
      {
        by: nameB,
        about: nameA,
        guess: readable(q, q.guessAboutA.value),
        result: compareAnswers(q.mode, q.answerA, q.guessAboutA.value),
      },
    ],
  }));

  const scoreA = calculateReadingScore(questions.map((x) => x.guesses[0].result));
  const scoreB = calculateReadingScore(questions.map((x) => x.guesses[1].result));
  const betterReader = Math.abs(scoreA - scoreB) <= 10 ? "even" : scoreA > scoreB ? nameA : nameB;

  const byInfo = (a: DigestQuestion, b: DigestQuestion) => MODE_PRIORITY[a.mode] - MODE_PRIORITY[b.mode] || a.n - b.n;
  const nums = (list: DigestQuestion[], max: number) => list.slice().sort(byInfo).slice(0, max).map((x) => x.n);

  // Iskalanan tahminler (bilgisi yüksek modlar önce)
  const misses: CommentaryDigest["highlights"]["misses"] = questions
    .slice()
    .sort(byInfo)
    .flatMap((x) => x.guesses.filter((g) => g.result === "miss").map((g) => ({ by: g.by, n: x.n })));

  // Mod farkındalıklı ifade. Sıralama sorusunda oyuncular soruya CEVAP VERMEZ, seçenekleri SIRALAR (1 = en önemli);
  // olgu cümlesi bunu açıkça söylemezse model sıralamayı "soruya verilen cevap" gibi yorumluyordu.
  const list = (v: Readable) => (Array.isArray(v) ? v.map((t, i) => `${i + 1}) ${t}`).join(", ") : v);
  const top = (v: Readable) => (Array.isArray(v) ? v[0] : v);
  // Evet/kararsız/hayır cevapları tırnaksız ve İngilizce kelimeyle verilir ("unsure" tırnak içinde verilince model onu çevirmeden kopyalıyordu).
  // Tırnak içindeki metinler oyuncuların kendi sözcükleri (oda dilinde); tırnaksız her şey modelin çevireceği İngilizce girdidir.
  const sc = (v: Readable) => ({ yes: "Yes", no: "No", unsure: "Not sure" })[String(v) as "yes" | "no" | "unsure"] ?? String(v);
  const said = (m: Mode, v: Readable) =>
    m === "orderline" ? `ranked the options like this (1 = most important): ${list(v)}` : m === "prediction" ? `picked "${v}"` : `answered ${sc(v)}`;
  const wouldSay = (m: Mode, v: Readable) =>
    m === "orderline" ? `would rank the options like this (1 = most important): ${list(v)}` : m === "prediction" ? `would pick "${v}"` : `would answer ${sc(v)}`;
  const topNote = (m: Mode, a: Readable, b: Readable) =>
    m !== "orderline"
      ? ""
      : top(a) === top(b)
        ? ` They agree on the first choice ("${top(a)}").`
        : ` Their first choices differ: ${nameA} put "${top(a)}" first, ${nameB} put "${top(b)}" first.`;

  const themeFields = (tag: string) => ({ theme: themeOf(tag), ...(isSensitiveTag(tag) ? { sensitive: true as const } : {}) });
  const byN = new Map(questions.map((x) => [x.n, x]));
  const facts: Fact[] = [];
  // ── Olgu seçimi ────────────────────────────────────────────────────────────────────────────────────────
  // Hassas konular (çatışma, para gerilimi, kıskançlık, güven, yakınlık…) için KUTLAMA/şakaya yol açabilecek olgular (aynı/benzer cevap,
  // ikisi de doğru bildi) gönderilmez; farklılıklar ve ıskalar gider ve prompt bunları nazikçe kullandırır.
  const hasMiss = (x: DigestQuestion) => x.guesses.some((g) => g.result === "miss");
  const missCount = (x: DigestQuestion) => x.guesses.filter((g) => g.result === "miss").length;
  const plain = questions.filter((x) => !isSensitiveTag(x.tag));

  // (c) En büyük farklılıklar: cevaplar anlamca en uzak olanlar (mod önceliğine DEĞİL mesafeye göre), eşitlikte ikisinin de ıskaladığı önce.
  const biggest = questions
    .filter((x) => x.relation === "different")
    .map((x) => ({ x, d: answerDistance(x.mode, room.questions[x.n - 1].answerA, room.questions[x.n - 1].answerB) }))
    .sort((p, q) => q.d - p.d || missCount(q.x) - missCount(p.x) || p.x.n - q.x.n)
    .slice(0, 3)
    .map((p) => p.x);

  // (d) Aynı (ya da çok yakın) cevap ama en az biri karşısındakini yanlış tahmin etti: "sandığınızdan çok benziyorsunuz".
  const sameWrong = questions
    .filter((x) => x.relation !== "different" && hasMiss(x))
    .sort((a, b) => missCount(b) - missCount(a) || (a.relation === "same" ? 0 : 1) - (b.relation === "same" ? 0 : 1) || a.n - b.n)
    .slice(0, 3);
  const mustN = new Set([...biggest, ...sameWrong].map((x) => x.n));

  // Olumlu olgular yalnızca HİÇ ıska olmayan, hassas olmayan sorulardan (ıskalı bir "aynı cevap" olumlu değil, (d) bulgusudur).
  const shared = nums(plain.filter((x) => x.relation === "same" && !hasMiss(x)), 3);
  const similar = nums(plain.filter((x) => x.relation === "close" && !hasMiss(x)), 2);
  const bothCorrect = nums(
    plain.filter((x) => x.guesses[0].result === "correct" && x.guesses[1].result === "correct" && !shared.includes(x.n) && !similar.includes(x.n)),
    2,
  );

  const must = { mustCover: true as const };
  for (const x of biggest) {
    const [a, b] = [x.answers[nameA], x.answers[nameB]];
    facts.push({
      kind: "biggest_difference",
      n: x.n,
      mode: x.mode,
      ...themeFields(x.tag),
      ...must,
      question: x.question,
      sentence: `${nameA} ${said(x.mode, a)}${x.mode === "orderline" ? "." : " while"} ${nameB} ${said(x.mode, b)}.${topNote(x.mode, a, b)} (One of the three questions where your answers are furthest apart.)`.replace(".  ", ". "),
    });
  }
  for (const x of sameWrong) {
    const [a, b] = [x.answers[nameA], x.answers[nameB]];
    const answerPart =
      x.relation === "same"
        ? x.mode === "orderline"
          ? `${nameA} and ${nameB} ranked the options in exactly the same order (1 = most important): ${list(a)}.`
          : x.mode === "prediction"
            ? `${nameA} and ${nameB} both picked "${a}".`
            : `${nameA} and ${nameB} both answered ${sc(a)}.`
        : `${nameA} ${said(x.mode, a)} and ${nameB} ${said(x.mode, b)} (almost the same).`;
    const missPart = x.guesses
      .filter((g) => g.result === "miss")
      .map((g) =>
        x.mode === "orderline"
          ? `${g.by} expected ${g.about}'s first choice to be "${top(g.guess)}"`
          : `${g.by} expected ${g.about} to ${x.mode === "prediction" ? "pick" : "answer"} ${x.mode === "prediction" ? `"${g.guess}"` : sc(g.guess)}`,
      )
      .join(", and ");
    facts.push({
      kind: "same_answer_wrong_guess",
      n: x.n,
      mode: x.mode,
      ...themeFields(x.tag),
      ...must,
      question: x.question,
      sentence: `${answerPart} Yet ${missPart}. So you are MORE ALIKE than you think here. Neither of you knew it, so this is NOT a deliberate agreement or a shared strategy.`,
    });
  }
  for (const m of misses.filter((m) => !mustN.has(m.n)).slice(0, 3)) {
    const x = byN.get(m.n)!;
    const g = x.guesses.find((y) => y.by === m.by)!;
    const actual = x.answers[g.about];
    // Sıralamada uzun listeler modeli karıştırıyordu: yalnızca ilk tercih karşılaştırılır (kısa ve net).
    const sentence =
      x.mode === "orderline"
        ? `${g.by} guessed that ${g.about} would put "${top(g.guess)}" first when ranking the options, but ${g.about} actually put "${top(actual)}" first. (This is about ${g.by} misreading ${g.about}'s priorities.)`
        : `${g.by} guessed that ${g.about} ${wouldSay(x.mode, g.guess)}, but ${g.about} actually ${said(x.mode, actual)}. (This is about ${g.by} misreading ${g.about}.)`;
    facts.push({ kind: "missed_guess", n: x.n, mode: x.mode, ...themeFields(x.tag), question: x.question, sentence });
  }
  for (const n of shared) {
    const x = byN.get(n)!;
    const a = x.answers[nameA];
    facts.push({
      kind: "answered_alike",
      n: x.n,
      mode: x.mode,
      ...themeFields(x.tag),
      question: x.question,
      sentence:
        x.mode === "orderline"
          ? `${nameA} and ${nameB} ranked the options in exactly the same order (1 = most important): ${list(a)}.`
          : x.mode === "prediction"
            ? `${nameA} and ${nameB} both picked "${a}".`
            : `${nameA} and ${nameB} both answered ${sc(a)}.`,
    });
  }
  for (const n of similar) {
    const x = byN.get(n)!;
    const [a, b] = [x.answers[nameA], x.answers[nameB]];
    facts.push({
      kind: "answered_similarly",
      n: x.n,
      mode: x.mode,
      ...themeFields(x.tag),
      question: x.question,
      sentence:
        x.mode === "orderline"
          ? `${nameA} ${said(x.mode, a)}. ${nameB} ${said(x.mode, b)}. Nearly the same ranking: only two neighbouring options are swapped.${topNote(x.mode, a, b)}`
          : `${nameA} ${said(x.mode, a)} and ${nameB} ${said(x.mode, b)} (close, not identical).`,
    });
  }
  for (const n of bothCorrect) {
    const x = byN.get(n)!;
    facts.push({
      kind: "both_read_each_other_correctly",
      n: x.n,
      mode: x.mode,
      ...themeFields(x.tag),
      question: x.question,
      sentence: `${nameA} and ${nameB} each predicted the other's ${x.mode === "orderline" ? "ranking" : "answer"} correctly (${nameA} ${said(x.mode, x.answers[nameA])}; ${nameB} ${said(x.mode, x.answers[nameB])}).`,
    });
  }

  // (a) Sayısal özet: tüm tahminlerin dökümü ve skor bandı (kodda; model hesap yapmaz)
  const allResults = questions.flatMap((x) => x.guesses.map((g) => g.result));
  const tally = (rs: PredictionResult[]): GuessTally => ({
    correct: rs.filter((r) => r === "correct").length,
    near: rs.filter((r) => r === "near").length,
    wrong: rs.filter((r) => r === "miss").length,
  });
  const overallScore = calculateReadingScore(allResults);
  const scoreBand: ScoreBand = overallScore >= 70 ? "high" : overallScore >= 50 ? "medium" : "low";
  const quotable = [
    ...new Set(
      questions.flatMap((x) => [x.answers[nameA], x.answers[nameB], x.guesses[0].guess, x.guesses[1].guess].flat()).filter((t) => !["yes", "no", "unsure"].includes(t)),
    ),
  ];

  const patterns = themePatterns(questions);

  return {
    locale: room.locale,
    relationshipType: room.relationshipType,
    players: [nameA, nameB],
    ...(profilesFor(room, nameA, nameB) ? { profiles: profilesFor(room, nameA, nameB) } : {}),
    summary: {
      questionCount: questions.length,
      overallScore,
      scoreBand,
      guessTotals: {
        total: allResults.length,
        ...tally(allResults),
        perPlayer: { [nameA]: tally(questions.map((x) => x.guesses[0].result)), [nameB]: tally(questions.map((x) => x.guesses[1].result)) },
      },
      readingScore: { [nameA]: scoreA, [nameB]: scoreB },
      betterReader,
      sameCount: questions.filter((x) => x.relation === "same").length,
      closeCount: questions.filter((x) => x.relation === "close").length,
      differentCount: questions.filter((x) => x.relation === "different").length,
    },
    highlights: {
      shared: nums(questions.filter((x) => x.relation === "same"), 3),
      different: biggest.map((x) => x.n),
      misses: misses.slice(0, 3),
      bothReadCorrectly: nums(
        questions.filter((x) => x.guesses[0].result === "correct" && x.guesses[1].result === "correct"),
        2,
      ),
    },
    facts,
    plan: planSections(facts),
    overview: overviewOf(questions),
    patterns,
    questions,
    quotable,
  };
}
