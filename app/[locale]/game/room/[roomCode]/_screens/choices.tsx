"use client";

import { useTranslations } from "next-intl";

export type ScChoice = "yes" | "unsure" | "no";

// Renk dili mobil uygulamayla aynı: Evet yeşil, Kararsız turuncu, Hayır kırmızı. Seçili = renkli çerçeve + dolgu + yazı + tik
// (yalnızca renge bağlı kalmaz). Kendi cevabın biraz daha dolgun, partner tahmini daha açık.
export const CHOICE_STYLES: Record<ScChoice, { border: string; answer: string; pred: string; text: string }> = {
  yes: { border: "border-[#43a047]", answer: "bg-[#43a047]/25", pred: "bg-[#43a047]/10", text: "text-[#1b5e20]" },
  unsure: { border: "border-[#fb8c00]", answer: "bg-[#fb8c00]/25", pred: "bg-[#fb8c00]/10", text: "text-[#8a4b00]" },
  no: { border: "border-[#ae2f34]", answer: "bg-[#ae2f34]/20", pred: "bg-[#ae2f34]/10", text: "text-[#8c1f24]" },
};

/** Evet / Kararsız / Hayır düğmeleri (tek satır). */
export function SecretChoiceButtons({
  selected,
  onSelect,
  variant = "answer",
  binary = false,
  disabled = false,
}: {
  selected: ScChoice | null;
  onSelect: (v: ScChoice) => void;
  variant?: "answer" | "prediction";
  /** Blöf modu: yalnızca Evet / Hayır */
  binary?: boolean;
  disabled?: boolean;
}) {
  const t = useTranslations("option");
  const options: ScChoice[] = binary ? ["yes", "no"] : ["yes", "unsure", "no"];

  return (
    <div className={`grid gap-2 ${binary ? "grid-cols-2" : "grid-cols-3"}`}>
      {options.map((v) => {
        const isSelected = selected === v;
        const style = CHOICE_STYLES[v];
        return (
          <button
            key={v}
            type="button"
            onClick={() => onSelect(v)}
            disabled={disabled}
            aria-pressed={isSelected}
            className={`relative w-full text-center px-2 py-3.5 rounded-2xl border-2 text-body-md font-semibold transition-all flex justify-center items-center ${
              isSelected
                ? `${style.border} ${variant === "answer" ? style.answer : style.pred} ${style.text}`
                : "border-outline-variant/50 bg-surface-container-lowest text-on-surface hover:bg-surface-container-low"
            }`}
          >
            <span>{t(v)}</span>
            {isSelected && (
              <span className={`material-symbols-outlined icon-fill absolute top-1 right-1.5 text-sm ${style.text}`}>check_circle</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Bir cevabı küçük renkli etiket olarak gösterir. */
export function AnswerChip({ value }: { value: ScChoice | null }) {
  const t = useTranslations("option");
  if (!value) return <span>—</span>;
  const style = CHOICE_STYLES[value];
  return <span className={`inline-flex items-center rounded-full border-2 px-3 py-0.5 text-label-md font-bold ${style.border} ${style.pred} ${style.text}`}>{t(value)}</span>;
}
