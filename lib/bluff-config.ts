// Blöf modu ayarları. Değer değiştirmek için yalnızca bu dosya yeter; kurallar `lib/bluff.ts` içindedir.

export const BLUFF_CONFIG = {
  /** Soru sayısına göre bir oyuncunun sette söylediği yalan sayısı. SABİTTİR; blöf avında seçilen cevap sayısı da budur. */
  lies: { 5: 2, 10: 3 } as Record<number, number>,
} as const;
