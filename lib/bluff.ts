// Blöf modu: saf kurallar (yalan seçimi, blöf avı puanı). Veritabanı/ağ yok; birim testi `scripts/test-bluff.mjs`.
// Sunucu tek doğruluk kaynağıdır: puan yalnızca burada, sunucuda hesaplanır.
//
// Akış: (1) her soruya doğru cevap → (2) cevaplardan SABİT sayıda tanesi ters çevrilir (yalan) → (3) iki taraf bitince
// her oyuncu karşısındakinin gösterdiği cevaplardan aynı sayıda tanesini "yalan" diye işaretler (blöf avı).

import { BLUFF_CONFIG } from "./bluff-config.ts";

/** Blöf modunda yalnızca Evet / Hayır vardır ("Kararsız" yok): yalan her zaman diğer seçenektir. */
export const CHOICES = ["yes", "no"] as const;
export type Choice = (typeof CHOICES)[number];

export const BLUFF_CALLS = ["believe", "bluff"] as const;
export type BluffCall = (typeof BLUFF_CALLS)[number];

export const isBluffCall = (v: unknown): v is BluffCall => typeof v === "string" && (BLUFF_CALLS as readonly string[]).includes(v);

/** `{ value: "yes" | "no" }` biçimindeki JSON'dan seçimi okur; geçersizse null. */
export function readChoice(v: unknown): Choice | null {
  if (!v || typeof v !== "object") return null;
  const value = (v as { value?: unknown }).value;
  return typeof value === "string" && (CHOICES as readonly string[]).includes(value) ? (value as Choice) : null;
}

export const oppositeChoice = (c: Choice): Choice => (c === "yes" ? "no" : "yes");

/** Yalan söylenince karşı tarafa gösterilecek JSON (gerçek cevabın tersi); cevap geçersizse null. */
export function lieFor(answerValue: unknown): { value: Choice } | null {
  const truth = readChoice(answerValue);
  return truth ? { value: oppositeChoice(truth) } : null;
}

/** Bir sette söylenen (ve avda aranan) yalan sayısı. */
export const lieCountFor = (questionCount: number): number =>
  BLUFF_CONFIG.lies[questionCount] ?? Math.max(1, Math.floor(questionCount * 0.3));

/**
 * İstemciden gelen soru seçimi (yalanlar ya da av şüphelileri): tam `count` adet, tekrarsız ve `allowed` içinden olmalı.
 * Geçerliyse seçilen kimlik kümesi, değilse null.
 */
export function pickExactly(list: unknown, count: number, allowed: string[]): Set<string> | null {
  if (!Array.isArray(list) || list.length !== count) return null;
  const ids = new Set(list.filter((id): id is string => typeof id === "string" && allowed.includes(id)));
  return ids.size === count ? ids : null;
}

/** Karşı tarafın gördüğü değer: yalan varsa o, yoksa gerçek cevap. */
export const shownChoice = (answerValue: unknown, shownValue: unknown): Choice | null => readChoice(shownValue ?? answerValue);

/** Av kararının anlamı: "yalan" demek gerçeğin gösterilenin tersi, "inanmak" gösterilenin kendisi olduğunu tahmin etmektir. */
export const impliedTruth = (shown: Choice, call: BluffCall): Choice => (call === "bluff" ? oppositeChoice(shown) : shown);

/** Bir oyuncunun bir cevap için verdiği karar: `isLie` cevabın yalan olup olmadığı, `call` kararı. */
export interface CalledAnswer {
  isLie: boolean;
  call: BluffCall;
}

export interface CallStats {
  /** Av puanı: yakalanan yalan / karşı tarafın toplam yalanı */
  liesCaught: number;
  liesTotal: number;
  /** "Yalan" denen doğru cevap sayısı */
  doubtedTruths: number;
}

export function callStats(calls: CalledAnswer[]): CallStats {
  return {
    liesCaught: calls.filter((c) => c.isLie && c.call === "bluff").length,
    liesTotal: calls.filter((c) => c.isLie).length,
    doubtedTruths: calls.filter((c) => !c.isLie && c.call === "bluff").length,
  };
}

/** Kandırma: karşı tarafın İNANDIĞI yalan sayısı. */
export const fooledCount = (partnerCallsOnMe: CalledAnswer[]): number =>
  partnerCallsOnMe.filter((c) => c.isLie && c.call === "believe").length;
