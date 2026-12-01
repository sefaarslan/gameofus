// DeepSeek ön ödemelidir: bakiye azalınca ya da bitince haber verir.
//
// Bakiye yalnızca kullanımla azaldığı için ayrı bir zamanlayıcı yoktur: her DeepSeek çağrısından sonra (en sık 10 dakikada bir)
// sorgulanır; "bakiye bitti" hatasında beklemeden uyarılır. Uyarı aynı durum için en sık 12 saatte bir tekrarlanır.
// Uyarı her zaman sunucu loguna yazılır; `AI_ALERT_WEBHOOK_URL` tanımlıysa oraya da gönderilir (Slack, Discord ya da Telegram
// `sendMessage?chat_id=…` adresi). Kullanıcı verisi gönderilmez ve loglanmaz.
// (Node'un tür soyma özelliği ile doğrudan çalışsın diye bağımsız modül.)

const BALANCE_URL = "https://api.deepseek.com/user/balance";
const CHECK_EVERY_MS = 10 * 60_000;
const ALERT_EVERY_MS = 12 * 60 * 60_000;

/** Bu tutarın (USD) altına inince "azaldı" uyarısı verilir. */
export const lowBalanceLimit = () => Number(process.env.DEEPSEEK_LOW_BALANCE_USD || 1);

export type BalanceLevel = "ok" | "low" | "empty";
export type BalanceCheck = BalanceLevel | "skipped" | "unknown";

let lastCheck = -Infinity;
const lastAlert: Record<Exclude<BalanceLevel, "ok">, number> = { low: -Infinity, empty: -Infinity };

/** Yalnızca testler için: sayaçları sıfırlar. */
export function resetBalanceState(): void {
  lastCheck = -Infinity;
  lastAlert.low = -Infinity;
  lastAlert.empty = -Infinity;
}

async function readBalance(key: string): Promise<{ total: number; currency: string; available: boolean } | null> {
  const res = await fetch(BALANCE_URL, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(5_000) });
  if (!res.ok) return null;
  const data = (await res.json()) as { is_available?: boolean; balance_infos?: Array<{ currency?: string; total_balance?: string }> };
  const info = data.balance_infos?.find((b) => b.currency === "USD") ?? data.balance_infos?.[0];
  const total = Number(info?.total_balance);
  if (!info || !Number.isFinite(total)) return null;
  return { total, currency: info.currency ?? "USD", available: data.is_available !== false };
}

async function sendAlert(message: string): Promise<void> {
  console.warn(`[ai-alert] ${message}`);
  const url = process.env.AI_ALERT_WEBHOOK_URL;
  if (!url) return;
  try {
    // `text` Slack ve Telegram için, `content` Discord için
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: message, content: message }),
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) console.error("[ai-alert] uyarı gönderilemedi", { status: res.status });
  } catch {
    console.error("[ai-alert] uyarı gönderilemedi"); // adres gizli anahtar içerir: loglanmaz
  }
}

/** Bakiyeyi denetler ve gerekiyorsa uyarır. `empty`: az önce "bakiye bitti" hatası alındı. Hata fırlatmaz. */
export async function checkDeepSeekBalance({ empty = false, now = Date.now() }: { empty?: boolean; now?: number } = {}): Promise<BalanceCheck> {
  const key = process.env.DEEPSEEK_API_KEY;
  if (!key) return "skipped";
  try {
    let level: BalanceLevel = "empty";
    let amount = "";
    if (!empty) {
      if (now - lastCheck < CHECK_EVERY_MS) return "skipped";
      lastCheck = now;
      const balance = await readBalance(key);
      if (!balance) return "unknown";
      level = !balance.available ? "empty" : balance.total < lowBalanceLimit() ? "low" : "ok";
      amount = `${balance.total.toFixed(2)} ${balance.currency}`;
    }
    if (level === "ok") {
      // Yükleme yapıldı: bir sonraki düşüşte yeniden uyar
      lastAlert.low = -Infinity;
      lastAlert.empty = -Infinity;
      return level;
    }
    if (now - lastAlert[level] >= ALERT_EVERY_MS) {
      lastAlert[level] = now;
      await sendAlert(
        level === "low"
          ? `Game of Us: DeepSeek bakiyesi azaldı: ${amount} (sınır ${lowBalanceLimit()} USD). Bakiye yükle; biterse yorumlar yedek modele geçer.`
          : "Game of Us: DeepSeek bakiyesi bitti. Yorumlar yedek modelden üretiliyor (yedek de dolarsa üretilemez). Bakiye yükle.",
      );
    }
    return level;
  } catch {
    return "unknown";
  }
}
