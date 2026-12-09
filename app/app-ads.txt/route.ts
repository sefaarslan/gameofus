// `https://www.gameofus.app/app-ads.txt` (AdMob yetkili satıcı dosyası). Yayıncı kimliği ortam değişkeninden gelir
// (`ADMOB_PUBLISHER_ID`, ör. "pub-1234567890123456"); tanımlı değilse 404 (yanlış satır yayınlanmasın).
export const dynamic = "force-dynamic";

export function GET() {
  const pub = (process.env.ADMOB_PUBLISHER_ID || "").trim();
  if (!/^pub-\d{10,20}$/.test(pub)) return new Response("Not found", { status: 404 });
  return new Response(`google.com, ${pub}, DIRECT, f08c47fec0942fa0\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
