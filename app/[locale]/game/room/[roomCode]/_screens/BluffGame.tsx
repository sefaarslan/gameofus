"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { relKey } from "@/lib/relationship";
import { oppositeChoice, readChoice, type Choice } from "@/lib/bluff";
import { AnswerChip, SecretChoiceButtons } from "./choices";
import { ProgressHeader } from "./ProgressHeader";

// Blöf modunun oyun ekranı: 1) her soruya tek dokunuşla doğru cevap, 2) cevaplardan sabit sayıda tanesini ters çevir (yalan).

/** `state` yanıtındaki kendi blöf cevapların. */
export interface MyBluffAnswer {
  questionId: string;
  value: unknown;
  shownValue: unknown;
}

interface BluffQuestionText {
  questionId: string;
  questionText: string;
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function ErrorBox({ message }: { message: string }) {
  return (
    <div role="alert" className="flex items-center gap-3 bg-error-container text-error rounded-xl px-4 py-3">
      <span className="material-symbols-outlined text-xl">error</span>
      <span className="text-body-md">{message}</span>
    </div>
  );
}

export function BluffGame({
  roomCode,
  participantToken,
  questions,
  initialIndex,
  initialAnswers,
  lieCount,
  relationshipType,
  partnerName,
  onComplete,
}: {
  roomCode: string;
  participantToken: string;
  questions: BluffQuestionText[];
  initialIndex: number;
  /** Daha önce gönderilen kendi cevapların (sayfa yenilenince) */
  initialAnswers: MyBluffAnswer[];
  /** Sette söylenecek yalan sayısı (sunucudan) */
  lieCount: number;
  relationshipType?: string | null;
  partnerName?: string | null;
  onComplete: () => void;
}) {
  const t = useTranslations("game");
  const tb = useTranslations("game.bluff");
  const [index, setIndex] = useState(initialIndex);
  const [answers, setAnswers] = useState<Record<string, Choice>>(() =>
    Object.fromEntries(initialAnswers.flatMap((a) => { const v = readChoice(a.value); return v ? [[a.questionId, v]] : []; })),
  );
  const [selected, setSelected] = useState<Choice | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const question = questions[index];
  const name = partnerName?.trim() || tb("whoFallback", { rel: relKey(relationshipType) });

  // Her yeni ekran sayfa başından açılır
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [index]);

  // Tek dokunuş: seçilince kaydedilir, kısa bir işaretten sonra sonraki soru gelir
  async function choose(value: Choice) {
    if (selected || !question) return;
    setSelected(value);
    setError(null);
    try {
      const res = await fetch(`/api/rooms/${roomCode}/submit-turn`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ participantToken, questionId: question.questionId, answerValue: { value } }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        // Başka sekmede zaten cevaplanmış: kayıtlı cevabı göstermek için sayfa yeniden yüklenir
        if (data?.error?.code === "ALREADY_SUBMITTED") return window.location.reload();
        setError(data?.error?.message ?? t("errorGeneric"));
        setSelected(null);
        return;
      }
      setAnswers((a) => ({ ...a, [question.questionId]: value }));
      const reduce = reducedMotion();
      await pause(reduce ? 200 : 320);
      setLeaving(true);
      await pause(reduce ? 0 : 180);
      setIndex((i) => i + 1);
      setSelected(null);
      setLeaving(false);
    } catch {
      setError(t("errorConnection"));
      setSelected(null);
    }
  }

  if (!question) {
    if (questions.length === 0) return null;
    return (
      <LiePick
        roomCode={roomCode}
        participantToken={participantToken}
        rows={questions.flatMap((q) => (answers[q.questionId] ? [{ ...q, answer: answers[q.questionId] }] : []))}
        count={lieCount}
        name={name}
        onComplete={onComplete}
      />
    );
  }

  return (
    <div className="min-h-[calc(100vh-73px)] bg-background flex flex-col">
      <ProgressHeader current={index + 1} total={questions.length} />
      <div
        key={index}
        className={`flex-1 flex flex-col max-w-[720px] mx-auto w-full px-5 py-5 pb-10 gap-5 animate-slide-in transition-all duration-200 ${leaving ? "opacity-0 -translate-x-4" : ""}`}
      >
        <div className="bg-surface-container-lowest rounded-[24px] p-5 shadow-soft-card">
          <span className="inline-flex items-center gap-1.5 bg-primary-container/30 text-primary rounded-full px-3 py-1 mb-3 text-xs font-bold tracking-wide uppercase">
            <span className="material-symbols-outlined text-sm">theater_comedy</span>
            {t("progress", { current: index + 1, total: questions.length })} · {t("modeBluff")}
          </span>
          <h1 className="text-headline-sm md:text-headline-md text-on-surface leading-snug">{question.questionText}</h1>
        </div>

        <div className="glass-card rounded-[24px] p-4 shadow-soft-card">
          <div className="flex items-center gap-2 mb-3 text-primary">
            <span className="material-symbols-outlined text-lg icon-fill">lock</span>
            <h2 className="text-label-md uppercase tracking-wide">{tb("answerTitle")}</h2>
          </div>
          <SecretChoiceButtons binary selected={selected} onSelect={(v) => void choose(v as Choice)} disabled={selected !== null} />
        </div>

        <p className="text-center text-label-md text-on-surface-variant">{tb("answerHint", { count: lieCount })}</p>
        {error && <ErrorBox message={error} />}
      </div>
    </div>
  );
}

/** 2. adım: tüm cevaplar tek listede; tam `count` tanesi ters çevrilir ve oyun bitirilir. */
function LiePick({
  roomCode,
  participantToken,
  rows,
  count,
  name,
  onComplete,
}: {
  roomCode: string;
  participantToken: string;
  rows: Array<BluffQuestionText & { answer: Choice }>;
  count: number;
  name: string;
  onComplete: () => void;
}) {
  const t = useTranslations("game");
  const tb = useTranslations("game.bluff");
  const tOpt = useTranslations("option");
  const [picked, setPicked] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const full = picked.length >= count;
  const toggle = (id: string) => setPicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : list.length < count ? [...list, id] : list));

  async function submit() {
    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/rooms/${roomCode}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ participantToken, lieQuestionIds: picked }),
      });
      if (res.ok) return onComplete();
      const data = await res.json().catch(() => null);
      setError(data?.error?.message ?? t("errorGeneric"));
    } catch {
      setError(t("errorConnection"));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="min-h-[calc(100vh-73px)] bg-background">
      <main className="max-w-[720px] mx-auto w-full px-5 py-6 pb-36 flex flex-col gap-3 animate-slide-in">
        <header className="text-center mb-2">
          <span className="material-symbols-outlined icon-fill text-primary" style={{ fontSize: "40px" }}>theater_comedy</span>
          <h1 className="text-headline-md text-on-surface">{tb("pickTitle")}</h1>
          <p className="text-body-md text-on-surface-variant mt-1">{tb("pickSubtitle", { count, name })}</p>
        </header>

        {rows.map((row) => {
          const lying = picked.includes(row.questionId);
          return (
            <button
              key={row.questionId}
              type="button"
              onClick={() => toggle(row.questionId)}
              disabled={sending || (!lying && full)}
              aria-pressed={lying}
              className={`w-full text-left p-4 rounded-[20px] border-2 transition-all active:scale-[0.99] disabled:opacity-50 ${
                lying ? "border-primary bg-primary-container/30" : "border-transparent bg-surface-container-lowest shadow-soft-card"
              }`}
            >
              <span className="block text-body-md font-semibold text-on-surface leading-snug mb-2">{row.questionText}</span>
              <span className="flex flex-wrap items-center gap-2">
                <AnswerChip value={row.answer} />
                {lying && (
                  <>
                    <span className="material-symbols-outlined text-lg text-primary" aria-hidden="true">arrow_forward</span>
                    <span className="text-label-md font-bold text-primary">{tb("pickWillSee", { name, value: tOpt(oppositeChoice(row.answer)) })}</span>
                  </>
                )}
              </span>
            </button>
          );
        })}
        {error && <ErrorBox message={error} />}
      </main>

      <div className="fixed bottom-0 left-0 w-full bg-gradient-to-t from-surface via-surface/95 to-transparent pt-8 pb-5 px-5 z-40 flex justify-center">
        <div className="w-full max-w-[720px]">
          <button
            type="button"
            onClick={() => void submit()}
            disabled={picked.length !== count || sending}
            className="w-full h-14 rounded-full bg-primary text-on-primary text-body-lg font-semibold shadow-primary-glow flex items-center justify-center gap-2 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {sending && <span className="material-symbols-outlined animate-spin text-xl">refresh</span>}
            {sending ? tb("sending") : tb("pickSubmit")}
          </button>
          <p className="mt-2 text-center text-xs font-semibold text-on-surface-variant" aria-live="polite">
            {tb("counter", { selected: picked.length, count })}
          </p>
        </div>
      </div>
    </div>
  );
}
