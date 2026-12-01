"use client";

import { useTranslations } from "next-intl";

/** Oyun ekranının üstündeki ilerleme çubuğu. */
export function ProgressHeader({ current, total }: { current: number; total: number }) {
  const t = useTranslations("game");
  return (
    <div className="sticky top-0 md:top-[73px] z-30 bg-surface/90 backdrop-blur-sm px-6 py-3 border-b border-outline-variant/20">
      <div className="max-w-[720px] mx-auto">
        <div className="flex items-center justify-between mb-2">
          <span className="text-label-md text-on-surface-variant uppercase tracking-wider">{t("progress", { current, total })}</span>
        </div>
        <div className="w-full h-1.5 bg-surface-container rounded-full overflow-hidden">
          <div className="h-full progress-gradient rounded-full transition-all duration-500" style={{ width: `${(current / total) * 100}%` }} />
        </div>
      </div>
    </div>
  );
}
