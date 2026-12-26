// iOS evrensel bağlantılar (universal links): davet linkleri uygulamada açılır.
//   https://www.gameofus.app/.well-known/apple-app-site-association
// Gereksinimler (Apple): HTTPS, YÖNLENDİRME YOK, uzantısız, Content-Type application/json. `proxy.ts` matcher'ı noktalı yolları zaten
// atlar (`.*\..*`), bu yüzden next-intl bu yolu `/en/...`'e yönlendirmez. Paylaşım linkleri dil önekiyle üretilir
// (`/{tr|en|es}/game/room/{kod}`; ShareScreen), bu yüzden hem öneksiz hem önekli desenler vardır. Uygulama kimliği: `<EkipID>.<bundleId>`.

export const dynamic = "force-static";

const APP_ID = "B9K63ZPD7Z.app.gameofus";

const body = {
  applinks: {
    details: [
      {
        appIDs: [APP_ID],
        components: [{ "/": "/game/room/*" }, ...["tr", "en", "es"].map((l) => ({ "/": `/${l}/game/room/*` }))],
      },
    ],
  },
};

export function GET() {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      // Apple CDN'i dosyayı önbelleğe alır; kısa tutulur ki değişiklik çabuk yayılsın
      "Cache-Control": "public, max-age=300, s-maxage=300",
    },
  });
}
