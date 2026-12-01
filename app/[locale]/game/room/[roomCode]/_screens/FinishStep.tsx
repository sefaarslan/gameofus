"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

/**
 * Tüm sorular cevaplandıktan sonraki adım: `complete` isteği gönderilir; başarısızsa tekrar denenebilir.
 * Sayfa son sorudan sonra yenilenirse de bu adım açılır. (Blöf modunda bu adım yerine "yalanını seç" ekranı vardır.)
 */
export function FinishStep({ roomCode, participantToken, onComplete }: { roomCode: string; participantToken: string; onComplete: () => void }) {
  const t = useTranslations("game");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  const send = useCallback(async () => {
    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/rooms/${roomCode}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ participantToken }),
      });
      if (res.ok) {
        onComplete();
        return;
      }
      const data = await res.json().catch(() => null);
      setError(data?.error?.message ?? t("errorGeneric"));
    } catch {
      setError(t("errorConnection"));
    } finally {
      setSending(false);
    }
  }, [roomCode, participantToken, onComplete, t]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    window.scrollTo({ top: 0, behavior: "instant" });
    void send();
  }, [send]);

  return (
    <div className="min-h-[calc(100vh-73px)] bg-background flex flex-col items-center justify-center gap-4 px-6 text-center">
      {error ? (
        <>
          <div role="alert" className="flex items-center gap-3 bg-error-container text-error rounded-xl px-4 py-3">
            <span className="material-symbols-outlined text-xl">error</span>
            <span className="text-body-md">{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void send()}
            disabled={sending}
            className="px-8 py-3 bg-primary text-on-primary rounded-full text-label-md font-bold shadow-primary-glow active:scale-95 disabled:opacity-40"
          >
            {t("retry")}
          </button>
        </>
      ) : (
        <>
          <span className="material-symbols-outlined animate-spin text-3xl text-primary">refresh</span>
          <p className="text-body-md text-on-surface-variant">{t("finishing")}</p>
        </>
      )}
    </div>
  );
}
