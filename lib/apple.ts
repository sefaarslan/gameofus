// Sign in with Apple: hesap silinirken Apple yetkisinin iptali (App Store Kuralları 5.1.1(v)).
//
// Akış: mobil, silmeden hemen önce Apple ile yeniden giriş yaptırıp tek kullanımlık `authorizationCode` alır ve `DELETE /api/users/me`
// gövdesinde gönderir. Sunucu kodu Apple'da yenileme belirtecine çevirir (`/auth/token`), sonra belirteci iptal eder (`/auth/revoke`).
// İstemci sırrı, Apple'ın .p8 anahtarıyla imzalanan kısa ömürlü bir ES256 JWT'dir.
// Ortam: APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY (.p8 içeriği; satır sonları "\n" olarak yazılabilir), APPLE_CLIENT_ID (iOS paket kimliği).
// (Node'un tür soyma özelliği ile doğrudan çalışsın diye bağımsız modül; dış bağımlılık yok.)

import { createPrivateKey, sign } from "node:crypto";

const APPLE = "https://appleid.apple.com";

interface AppleConfig {
  teamId: string;
  keyId: string;
  privateKey: string;
  clientId: string;
}

/**
 * .p8 içeriğini PEM'e çevirir. Ortam değişkeni panellerinde satır sonları sık bozulur: üç biçim de kabul edilir —
 * gerçek satır sonları, `\n` yazıları ya da tek satırda boşlukla ayrılmış (BEGIN ve END satırları şarttır).
 */
export function normalizePem(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const text = raw.trim().replace(/^["']|["']$/g, "").replace(/\\n/g, "\n");
  const m = text.match(/-----BEGIN ([A-Z ]+)-----([\s\S]*?)-----END \1-----/);
  if (!m) return text;
  const body = m[2].replace(/\s+/g, "");
  return `-----BEGIN ${m[1]}-----\n${body.match(/.{1,64}/g)?.join("\n") ?? ""}\n-----END ${m[1]}-----\n`;
}

export function appleConfig(): AppleConfig | null {
  const teamId = process.env.APPLE_TEAM_ID;
  const keyId = process.env.APPLE_KEY_ID;
  const privateKey = normalizePem(process.env.APPLE_PRIVATE_KEY);
  const clientId = process.env.APPLE_CLIENT_ID;
  return teamId && keyId && privateKey && clientId ? { teamId, keyId, privateKey, clientId } : null;
}

const b64url = (v: Buffer | string) => Buffer.from(v).toString("base64url");

/** Apple'ın istediği istemci sırrı: ES256 JWT (iss = ekip, sub = istemci, aud = appleid.apple.com, 5 dk geçerli). */
export function appleClientSecret(cfg: AppleConfig, now = Math.floor(Date.now() / 1000)): string {
  const header = b64url(JSON.stringify({ alg: "ES256", kid: cfg.keyId }));
  const payload = b64url(JSON.stringify({ iss: cfg.teamId, iat: now, exp: now + 300, aud: APPLE, sub: cfg.clientId }));
  const data = `${header}.${payload}`;
  const signature = sign("sha256", Buffer.from(data), { key: createPrivateKey(cfg.privateKey), dsaEncoding: "ieee-p1363" });
  return `${data}.${b64url(signature)}`;
}

export type AppleRevokeResult = "revoked" | "no_code" | "not_configured" | "failed";

async function post(path: string, form: Record<string, string>): Promise<Response> {
  return fetch(`${APPLE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(form),
    signal: AbortSignal.timeout(8_000),
  });
}

/** Yetkilendirme kodunu belirtece çevirip iptal eder. Hata fırlatmaz: sonuç türünü döner (hesap silme bundan bağımsız sürer). */
export async function revokeAppleAuthorization(authorizationCode: unknown): Promise<AppleRevokeResult> {
  if (typeof authorizationCode !== "string" || authorizationCode.length < 10 || authorizationCode.length > 2000) return "no_code";
  const cfg = appleConfig();
  if (!cfg) return "not_configured";
  try {
    const secret = appleClientSecret(cfg);
    const tokenRes = await post("/auth/token", {
      client_id: cfg.clientId,
      client_secret: secret,
      code: authorizationCode,
      grant_type: "authorization_code",
    });
    if (!tokenRes.ok) return "failed";
    const tokens = (await tokenRes.json()) as { refresh_token?: string; access_token?: string };
    const token = tokens.refresh_token ?? tokens.access_token;
    if (!token) return "failed";
    const revokeRes = await post("/auth/revoke", {
      client_id: cfg.clientId,
      client_secret: secret,
      token,
      token_type_hint: tokens.refresh_token ? "refresh_token" : "access_token",
    });
    return revokeRes.ok ? "revoked" : "failed";
  } catch {
    return "failed";
  }
}
