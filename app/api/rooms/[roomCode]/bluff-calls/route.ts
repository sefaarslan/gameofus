import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { extractToken } from "@/lib/token";
import { bearerJwt } from "@/lib/auth";
import { findParticipant } from "@/lib/participant-auth";
import { isRoomExpired } from "@/lib/expire";
import { apiError, apiOk } from "@/lib/api";
import { normalizeRoomCode } from "@/lib/room-code-utils";
import { denyUnknownRoom, tokenDenied } from "@/lib/room-lookup";
import { corsOptions } from "@/lib/cors";
import { impliedTruth, lieCountFor, pickExactly, type BluffCall } from "@/lib/bluff";
import { callItems, scoreCalls, type BluffDetail, type BluffPrediction } from "@/lib/bluff-view";
import type { Json } from "@/types/database.types";

export function OPTIONS() {
  return corsOptions();
}

type SupabaseClient = ReturnType<typeof createAdminClient>;

/**
 * Blöf avı: oyuncu, karşı tarafın yalan söylediğini düşündüğü soruları (`suspects`; tam olarak yalan sayısı kadar) gönderir.
 * Her soru için bir tahmin satırı yazılır (seçilenler "bluff", kalanlar "believe"). Tek istekte ve yalnızca bir kez;
 * yanıt doğruluk bilgisi taşımaz.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ roomCode: string }> }) {
  const roomCode = normalizeRoomCode((await params).roomCode);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError("INVALID_PAYLOAD", "Geçersiz istek gövdesi.");
  }
  const { suspects, participantToken: rawBodyToken } = (body ?? {}) as Record<string, unknown>;
  const token = extractToken(req, typeof rawBodyToken === "string" ? rawBodyToken : null);
  if (!token && bearerJwt(req) === null) return apiError("INVALID_TOKEN", "Token gereklidir.", 403);

  const supabase = createAdminClient();
  const { data: room } = await supabase
    .from("rooms")
    .select("id, status, expires_at, game_mode, question_count")
    .eq("room_code", roomCode)
    .maybeSingle();

  // Oda yok ile token yanlış AYNI yanıtı verir; oda durumları kimlik doğrulandıktan sonra söylenir
  if (!room) return denyUnknownRoom(req, token);

  const { data: participants } = await supabase.from("participants").select("id, role, token_hash, user_id").eq("room_id", room.id);
  const { participant: me, viaUser, jwt } = await findParticipant(req, token, participants ?? [], { requireUnique: true });
  if (!me && jwt === "invalid") return apiError("UNAUTHORIZED", "Oturum geçersiz, tekrar giriş yapın.", 401);
  if (!me) return tokenDenied(req);
  // Sonuçlarla aynı kural: süresi dolmuş oda yalnızca hesabıyla (JWT) giren oyuncuya açıktır (geçmişten blöf avı tamamlanabilir)
  if (isRoomExpired(room.expires_at) && !viaUser) return apiError("ROOM_EXPIRED", "Bu odanın süresi dolmuş.");
  if (room.game_mode !== "bluff") return apiError("INVALID_PAYLOAD", "Bu oda blöf modunda değil.");
  const partner = (participants ?? []).find((p) => p.id !== me.id);
  if (!partner || (room.status !== "result_ready" && room.status !== "completed")) {
    return apiError("RESULT_NOT_READY", "Blöf avı için iki oyuncu da oyunu bitirmeli.");
  }

  const [{ data: result, error: resultErr }, { data: mine, error: mineErr }] = await Promise.all([
    supabase.from("results").select("details_json").eq("room_id", room.id).maybeSingle(),
    supabase.from("predictions").select("bluff_call").eq("room_id", room.id).eq("predictor_participant_id", me.id),
  ]);
  if (resultErr || mineErr || !mine) return apiError("INTERNAL_ERROR", "Oyun okunamadı.", 500);
  if (!result) return apiError("RESULT_NOT_READY", "Sonuçlar henüz hazır değil.");
  if (mine.some((p) => p.bluff_call !== null)) return apiError("ALREADY_SUBMITTED", "Blöf avını zaten tamamladın.");

  const details = (result.details_json as unknown as BluffDetail[] | null) ?? [];
  const items = callItems(details, partner.id);
  const count = lieCountFor(room.question_count);
  const chosen = pickExactly(suspects, count, items.map((i) => i.questionId));
  if (!chosen) return apiError("INVALID_PAYLOAD", `Tam ${count} farklı soru seçmelisin.`);

  const now = new Date().toISOString();
  const rows = items.flatMap((item) => {
    if (!item.shownAnswer.value) return [];
    const call: BluffCall = chosen.has(item.questionId) ? "bluff" : "believe";
    return [
      {
        room_id: room.id,
        question_id: item.questionId,
        predictor_participant_id: me.id,
        target_participant_id: partner.id,
        predicted_value: { value: impliedTruth(item.shownAnswer.value, call) } as Json,
        bluff_call: call,
        locked_at: now,
      },
    ];
  });

  // Kararsız (eski akıştan kalmış) tahmin satırları temizlenir; tüm kararlar TEK ifadede eklenir. Eşzamanlı ikinci istek
  // benzersizlik kısıtına takılır, hiçbir satırı yazılmaz.
  const { error: clearErr } = await supabase
    .from("predictions")
    .delete()
    .eq("room_id", room.id)
    .eq("predictor_participant_id", me.id)
    .is("bluff_call", null);
  if (clearErr) return apiError("INTERNAL_ERROR", "Kararlar kaydedilemedi.", 500);
  const { error: writeErr } = await supabase.from("predictions").insert(rows);
  if (writeErr?.code === "23505") return apiError("ALREADY_SUBMITTED", "Blöf avını zaten tamamladın.");
  if (writeErr) return apiError("INTERNAL_ERROR", "Kararlar kaydedilemedi.", 500);

  await refreshScore(supabase, room.id, details);

  // Mobil Realtime yalnızca `rooms` UPDATE olaylarını dinler: karşı tarafın sonuç ekranı yenilenebilsin
  await supabase.from("rooms").update({ status: room.status }).eq("id", room.id);

  return apiOk({ saved: true });
}

/**
 * Saklanan Okuma Skorunu ve dökümü av kararlarından günceller (geçmiş listesi bunu okur; sonuç ekranı anında hesaplar).
 * Karşı taraf aynı anda gönderdiyse bir kez daha hesaplanır. Başarısızlık kararları geçersiz kılmaz.
 */
async function refreshScore(supabase: SupabaseClient, roomId: string, details: BluffDetail[]) {
  const read = async () => {
    const { data } = await supabase
      .from("predictions")
      .select("predictor_participant_id, question_id, predicted_value, bluff_call")
      .eq("room_id", roomId)
      .not("bluff_call", "is", null);
    return (data ?? null) as BluffPrediction[] | null;
  };
  let calls = await read();
  for (let attempt = 0; calls && attempt < 2; attempt++) {
    const scored = scoreCalls(details, calls);
    await supabase
      .from("results")
      .update({ reading_score: scored.readingScore, details_json: scored.details as unknown as Json })
      .eq("room_id", roomId);
    const again = await read();
    if (!again || again.length === calls.length) return;
    calls = again;
  }
}
