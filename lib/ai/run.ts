// Yedekli üretim: önce ana model, olmazsa (hız sınırı, zaman aşımı, sağlayıcı hatası, geçersiz çıktı) yedek model.
// Her çağrı günlük kullanım toplamına yazılır (capacity.ts).

import { AiProviderError } from "./provider.ts";
import { InvalidCommentaryError, generateCommentary } from "./generate.ts";
import type { GenerateResult } from "./generate.ts";
import type { CommentaryDigest } from "./digest.ts";
import type { ModelSpec } from "./config.ts";
import { hasCapacity, recordUsage } from "./capacity.ts";
import { checkDeepSeekBalance } from "./balance.ts";

export class AiUnavailableError extends Error {
  /** Denenen her model için kısa neden (kişisel veri içermez; loglanabilir) */
  reasons: string[];
  constructor(reasons: string[]) {
    super(`AI yorum üretilemedi: ${reasons.join(" | ")}`);
    this.name = "AiUnavailableError";
    this.reasons = reasons;
  }
}

export function errorKindOf(err: unknown): string {
  if (err instanceof AiProviderError) return err.kind;
  if (err instanceof InvalidCommentaryError) return "invalid_output";
  return "unknown";
}

/** Ana ya da yedek modelden en az birinde kapasite var mı? (coin düşmeden önce sorulur) */
export async function anyCapacity(specs: ModelSpec[]): Promise<boolean> {
  for (const spec of specs) if (await hasCapacity(spec)) return true;
  return false;
}

/**
 * Yedekli üretim (oyundan bağımsız): önce ana model, olmazsa (hız sınırı, zaman aşımı, sağlayıcı hatası, geçersiz çıktı) yedek model.
 * `generate`, belirli bir model tanımıyla çalışan üretim fonksiyonudur (oda yorumu ya da solo analiz).
 */
export async function runWithFallback<R extends { meta: { totalTokens: number } }>(
  specs: ModelSpec[],
  generate: (spec: ModelSpec) => Promise<R>,
): Promise<R> {
  const reasons: string[] = [];
  for (const spec of specs) {
    if (!(await hasCapacity(spec))) {
      reasons.push(`${spec.provider}: no_capacity`);
      continue;
    }
    try {
      const result = await generate(spec);
      await recordUsage(spec.provider, result.meta.totalTokens, false);
      // Beklemeden: bakiye uyarısı yorumu geciktirmez (kendisi hata fırlatmaz)
      if (spec.provider === "deepseek") void checkDeepSeekBalance();
      return result;
    } catch (err) {
      await recordUsage(spec.provider, 0, true);
      const kind = errorKindOf(err);
      if (spec.provider === "deepseek") void checkDeepSeekBalance({ empty: kind === "no_balance" });
      reasons.push(`${spec.provider}: ${kind}`);
    }
  }
  throw new AiUnavailableError(reasons);
}

export async function generateWithFallback(digest: CommentaryDigest, specs: ModelSpec[]): Promise<GenerateResult> {
  return runWithFallback(specs, (spec) => generateCommentary(digest, spec));
}
