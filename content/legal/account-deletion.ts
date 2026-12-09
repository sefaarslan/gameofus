// Hesap silme sayfası (TR/EN/ES), `/{dil}/account-deletion` (mağaza formlarındaki "hesap silme bağlantısı").
// Metin TEK yerde tutulur: gizlilik politikasının `account-deletion` bölümünden üretilir; değişiklik orada yapılır.
import { privacyDocs } from "./privacy";
import type { LegalDoc, LegalLocale } from "./types";

const COPY: Record<LegalLocale, { title: string; intro: string }> = {
  tr: {
    title: "Hesap silme",
    intro: "Game of Us mobil hesabınızı ve verilerinizi aşağıdaki yollarla sildirebilirsiniz. Ayrıntılar Gizlilik Politikası'ndadır (gameofus.app/tr/privacy).",
  },
  en: {
    title: "Account deletion",
    intro: "You can delete your Game of Us mobile account and data in the ways below. More details are in the Privacy Policy (gameofus.app/en/privacy).",
  },
  es: {
    title: "Eliminación de cuenta",
    intro: "Puedes eliminar tu cuenta móvil de Game of Us y tus datos de las formas indicadas abajo. Más detalles en la Política de Privacidad (gameofus.app/es/privacy).",
  },
};

function build(locale: LegalLocale): LegalDoc {
  const policy = privacyDocs[locale];
  const section = policy.sections.find((s) => s.id === "account-deletion");
  if (!section) throw new Error(`account-deletion bölümü yok (${locale})`);
  return { title: COPY[locale].title, updated: policy.updated, intro: [COPY[locale].intro], sections: [section] };
}

export const accountDeletionDocs: Record<LegalLocale, LegalDoc> = { tr: build("tr"), en: build("en"), es: build("es") };
