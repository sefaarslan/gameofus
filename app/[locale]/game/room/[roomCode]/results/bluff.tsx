"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { BluffCall, Choice } from "@/lib/bluff";
import { AnswerChip } from "../_screens/choices";

// Blöf modunun sonuç ekranı: blöf avı (karşı tarafın cevaplarında yalanları işaretle) → aynı liste açılır ve tek skor kartı.
// Puan sunucudan gelir.

export interface BluffCallItem {
  questionId: string;
  questionText: string;
  shownAnswer: { value: Choice | null };
}

export interface BluffQuestion {
  myShownAnswer: { value: Choice | null } | null;
  myLie: boolean;
  partnerCall: BluffCall | null;
  partnerShownAnswer: { value: Choice | null } | null;
  partnerLie: boolean;
  myCall: BluffCall | null;
}

interface PlayerSummary {
  callsDone: boolean;
  caught: number | null;
  total: number | null;
  lies: number;
}

export interface BluffSummaryData {
  phase: "reveal";
  me: PlayerSummary;
  partner: PlayerSummary;
}

export interface BluffRow {
  questionId: string;
  questionText: string;
  /** Kendi gerçek cevabın */
  myAnswer: unknown;
  /** Karşı oyuncunun gerçek cevabı */
  partnerAnswer: unknown;
  bluff: BluffQuestion;
}

const choiceOf = (v: unknown): Choice | null => (v as { value?: Choice } | null)?.value ?? null;

// ── Blöf avı ─────────────────────────────────────────────────────
export function BluffHunt({
  roomCode,
  participantToken,
  items,
  count,
  partnerName,
  onDone,
}: {
  roomCode: string;
  participantToken: string;
  items: BluffCallItem[];
  /** Karşı tarafın yalan sayısı: tam bu kadar cevap işaretlenir */
  count: number;
  partnerName: string;
  onDone: () => Promise<void>;
}) {
  const t = useTranslations("results.bluff");
  const tErr = useTranslations("error");
  const [suspects, setSuspects] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const full = suspects.length >= count;
  const toggle = (id: string) =>
    setSuspects((list) => (list.includes(id) ? list.filter((x) => x !== id) : list.length < count ? [...list, id] : list));

  async function submit() {
    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/rooms/${roomCode}/bluff-calls`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ participantToken, suspects }),
      });
      const data = await res.json().catch(() => null);
      // Başka sekmede zaten gönderilmişse de açılışa geçilir
      if (!res.ok && data?.error?.code !== "ALREADY_SUBMITTED") {
        setError(data?.error?.message ?? tErr("generic"));
        return;
      }
      await onDone();
    } catch {
      setError(tErr("connection"));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="min-h-[calc(100vh-73px)] bg-background">
      <main className="max-w-[720px] mx-auto w-full px-5 py-6 pb-36 flex flex-col gap-3">
        <header className="text-center mb-2">
          <span className="material-symbols-outlined icon-fill text-primary" style={{ fontSize: "40px" }}>search</span>
          <h1 className="text-headline-md text-on-surface">{t("huntTitle", { name: partnerName })}</h1>
          <p className="text-body-md text-on-surface-variant mt-1">{t("huntSubtitle", { count })}</p>
        </header>

        {items.map((item) => {
          const marked = suspects.includes(item.questionId);
          return (
            <button
              key={item.questionId}
              type="button"
              onClick={() => toggle(item.questionId)}
              disabled={sending || (!marked && full)}
              aria-pressed={marked}
              className={`w-full text-left p-4 rounded-[20px] border-2 flex items-center gap-3 transition-all active:scale-[0.99] disabled:opacity-50 ${
                marked ? "border-primary bg-primary-container/30" : "border-transparent bg-surface-container-lowest shadow-soft-card"
              }`}
            >
              <span className="flex-1 min-w-0">
                <span className="block text-body-md font-semibold text-on-surface leading-snug mb-2">{item.questionText}</span>
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-label-md text-on-surface-variant">{t("says", { name: partnerName })}</span>
                  <AnswerChip value={item.shownAnswer.value} />
                </span>
              </span>
              {marked ? (
                <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-primary text-on-primary px-3 py-1.5 text-label-md font-bold">
                  <span className="material-symbols-outlined icon-fill text-base">theater_comedy</span>
                  {t("lie")}
                </span>
              ) : (
                <span className="shrink-0 w-7 h-7 rounded-full border-2 border-dashed border-primary/50" aria-hidden="true" />
              )}
            </button>
          );
        })}

        {error && (
          <div role="alert" className="flex items-center gap-3 bg-error-container text-error rounded-xl px-4 py-3">
            <span className="material-symbols-outlined text-xl">error</span>
            <span className="text-body-md">{error}</span>
          </div>
        )}
      </main>

      <div className="fixed bottom-0 left-0 w-full bg-gradient-to-t from-surface via-surface/95 to-transparent pt-8 pb-5 px-5 z-40 flex justify-center">
        <div className="w-full max-w-[720px]">
          <button
            type="button"
            onClick={() => void submit()}
            disabled={suspects.length !== count || sending}
            className="w-full h-14 rounded-full bg-primary text-on-primary text-body-lg font-semibold shadow-primary-glow flex items-center justify-center gap-2 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {sending && <span className="material-symbols-outlined animate-spin text-xl">refresh</span>}
            {sending ? t("sending") : t("open")}
          </button>
          <p className="mt-2 text-center text-xs font-semibold text-on-surface-variant" aria-live="polite">
            {t("counter", { selected: suspects.length, count })}
          </p>
        </div>
      </div>
    </div>
  );
}

// ── Sonuç: tek skor kartı + açılan cevaplar ──────────────────────
const CONFETTI_COLORS = ["#ae2f34", "#caa800", "#43a047", "#fb8c00", "#ff8a8f"];

/** Konfeti parçaları: konumlar sıraya göre sabit (rastgelelik yok), yalnızca CSS animasyonu. */
function Confetti({ delay }: { delay: number }) {
  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2" aria-hidden="true">
      {Array.from({ length: 28 }, (_, i) => {
        const angle = (i / 28) * Math.PI * 2;
        const distance = 110 + (i % 4) * 38;
        return (
          <span
            key={i}
            className="bluff-confetti absolute block w-2 h-3 rounded-[2px]"
            style={
              {
                backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                animationDelay: `${delay + (i % 5) * 30}ms`,
                "--x": `${Math.round(Math.cos(angle) * distance)}px`,
                "--y": `${Math.round(Math.sin(angle) * distance)}px`,
                "--r": `${(i * 67) % 360}deg`,
              } as React.CSSProperties
            }
          />
        );
      })}
    </div>
  );
}

/** Cevapların tek tek açılma aralığı. */
const STEP_MS = 260;

export function BluffResult({
  rows,
  summary,
  partnerName,
  animate,
  children,
}: {
  rows: BluffRow[];
  summary: BluffSummaryData;
  partnerName: string;
  /** Av az önce gönderildiyse: cevaplar sırayla açılır, skor en son belirir */
  animate: boolean;
  /** Alttaki düğmeler */
  children: ReactNode;
}) {
  const t = useTranslations("results.bluff");
  const tOpt = useTranslations("option");
  const locale = useLocale();
  const { me, partner } = summary;
  const myLies = rows.filter((r) => r.bluff.myLie);
  const scoreDelay = animate ? rows.length * STEP_MS + 200 : 0;
  const pop = (delay: number) => (animate ? { className: "bluff-pop", style: { animationDelay: `${delay}ms` } } : { className: "", style: undefined });

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);

  const mine = me.caught ?? 0;
  const theirs = partner.callsDone ? (partner.caught ?? 0) : null;
  const verdict =
    theirs === null ? t("partnerPending", { name: partnerName }) : mine > theirs ? t("win") : mine < theirs ? t("lose", { name: partnerName }) : t("tie");

  const columns = [
    { label: t("you"), caught: me.caught, total: me.total },
    { label: partnerName, caught: theirs, total: partner.total },
  ];

  return (
    <div className="min-h-[calc(100vh-73px)] bg-background">
      {/* `lang`: büyük harfe çevirme dile göre yapılsın (Türkçe i → İ) */}
      <main lang={locale} className="max-w-[720px] mx-auto w-full px-5 py-6 pb-16 flex flex-col gap-6">
        {/* ── Skor ── */}
        <section
          className={`relative rounded-[24px] bg-surface-container-lowest p-5 shadow-soft-active text-center ${pop(scoreDelay).className}`}
          style={pop(scoreDelay).style}
          aria-live="polite"
        >
          {animate && me.total !== 0 && me.caught === me.total && <Confetti delay={scoreDelay + 200} />}
          <h1 className="text-headline-sm text-on-surface mb-4">{t("scoreTitle")}</h1>
          <div className="grid grid-cols-2 gap-3">
            {columns.map((c, i) => (
              <div key={i} className={`rounded-2xl py-3 px-2 ${i === 0 ? "bg-primary-container/30" : "bg-surface-container"}`}>
                <p className="text-label-md text-on-surface-variant truncate">{c.label}</p>
                <p className="text-headline-lg-mobile text-primary my-0.5">{c.caught === null ? "…" : `${c.caught}/${c.total}`}</p>
                <p className="text-xs text-on-surface-variant">{t("caughtDesc")}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-body-lg font-bold text-on-surface">{verdict}</p>
        </section>

        {/* ── Avladığın cevaplar ── */}
        <section className="flex flex-col gap-2.5">
          <h2 className="text-label-md uppercase tracking-wide text-on-surface-variant">{t("theirAnswers", { name: partnerName })}</h2>
          {rows.map((row, i) => {
            const b = row.bluff;
            const marked = b.myCall === "bluff";
            const right = b.partnerLie === marked;
            const truth = choiceOf(row.partnerAnswer);
            const key = b.partnerLie ? (marked ? "caughtIt" : "missedLie") : marked ? "wasTruth" : "truthNeutral";
            const strong = b.partnerLie || marked;
            return (
              <article
                key={row.questionId}
                className={`rounded-[20px] bg-surface-container-lowest shadow-soft-card overflow-hidden ${pop(i * STEP_MS).className}`}
                style={pop(i * STEP_MS).style}
              >
                <div className="p-4">
                  <h3 className="text-body-md font-semibold text-on-surface leading-snug mb-2">{row.questionText}</h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-label-md text-on-surface-variant">{t("says", { name: partnerName })}</span>
                    <AnswerChip value={b.partnerShownAnswer?.value ?? null} />
                  </div>
                </div>
                <div
                  className={`flex items-center gap-2 px-4 py-2.5 text-label-md font-bold ${
                    !strong ? "text-on-surface-variant border-t border-outline-variant/30" : right ? "bg-[#43a047]/15 text-[#1b5e20]" : "bg-primary-container/40 text-[#8c1f24]"
                  }`}
                >
                  <span className="material-symbols-outlined icon-fill text-lg">{right ? "check_circle" : "cancel"}</span>
                  <span>
                    {t(key)}
                    {b.partnerLie && truth && <span className="font-semibold"> · {t("truthWas", { value: tOpt(truth) })}</span>}
                  </span>
                </div>
              </article>
            );
          })}
        </section>

        {/* ── Kendi yalanların ── */}
        <section className={`flex flex-col gap-2.5 ${pop(scoreDelay).className}`} style={pop(scoreDelay).style}>
          <h2 className="text-label-md uppercase tracking-wide text-on-surface-variant">{t("yourLies")}</h2>
          {myLies.map((row) => {
            const shown = row.bluff.myShownAnswer?.value;
            const truth = choiceOf(row.myAnswer);
            const call = row.bluff.partnerCall;
            return (
              <article key={row.questionId} className="rounded-[20px] bg-surface-container-lowest shadow-soft-card p-4">
                <h3 className="text-body-md font-semibold text-on-surface leading-snug">{row.questionText}</h3>
                {shown && truth && <p className="text-xs text-on-surface-variant mt-1">{t("youSaid", { shown: tOpt(shown), truth: tOpt(truth) })}</p>}
                <p className="text-label-md font-bold text-primary mt-2">
                  {t(call === null ? "partnerNotYet" : call === "bluff" ? "partnerCaughtYou" : "partnerFell", { name: partnerName })}
                </p>
              </article>
            );
          })}
        </section>

        {children}
      </main>
    </div>
  );
}
