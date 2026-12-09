// Kullanım Koşulları (TR/EN/ES), `/{dil}/terms`. Coin/paket/oda kuralları değişirse ÜÇ DİLİ birlikte ve tarihi güncelle.
// Fiyat ve paket içeriği bilinçli olarak yazılmaz (satın alma ekranında gösterilir; metin eskimesin).
import type { LegalDoc, LegalLocale } from "./types";

const tr: LegalDoc = {
  title: "Kullanım Koşulları",
  updated: "Son güncelleme: 7 Aralık 2026",
  intro: ["Game of Us'ı (gameofus.app ve mobil uygulama) kullanarak bu koşulları kabul etmiş olursunuz."],
  sections: [
    {
      title: "Hizmet",
      blocks: [
        "Game of Us, iki kişinin birbirini daha iyi tanıması için hazırlanmış bir eğlence oyunudur; tek kişilik oyunlar da sunar. Skorlar, sonuçlar ve yorumlar eğlence amaçlıdır; psikolojik, ilişki veya tıbbi danışmanlık ya da teşhis değildir.",
        "Hizmet 13 yaşından küçüklere yönelik değildir. Bazı içerikler için daha yüksek yaş sınırı uygulanabilir.",
      ],
    },
    {
      title: "Kullanım kuralları",
      blocks: [
        {
          list: [
            "Hizmeti başkasını taciz etmek, tehdit etmek veya zorlamak için kullanmayın.",
            "Hakaret içeren, hukuka aykırı veya başkasının kişisel verisini içeren metin girmeyin.",
            "Başkasının adına, onun bilgisi olmadan oynamayın.",
            "Hizmeti otomatik yöntemlerle kötüye kullanmayın, güvenlik ve kullanım sınırlarını aşmaya çalışmayın.",
          ],
        },
      ],
    },
    {
      title: "Odalar",
      blocks: [
        "Her oda 24 saat sonra oynamaya kapanır. Davet bağlantısına veya koduna sahip olan kişi odaya katılabilir (en fazla iki oyuncu); bunları yalnızca davet etmek istediğiniz kişiyle paylaşın.",
      ],
    },
    {
      title: "Hesap (mobil)",
      blocks: [
        "Mobil uygulamada Google veya Apple ile giriş gerekir. Hesabınızın güvenliğinden siz sorumlusunuz. Hesabınızı uygulama içinden istediğiniz zaman silebilirsiniz.",
      ],
    },
    {
      title: "Coin ve satın almalar (mobil)",
      blocks: [
        {
          list: [
            "Coin, uygulama içi özelliklerde kullanılan sanal bir birimdir; para değeri yoktur, nakde çevrilemez ve devredilemez.",
            "Coin kazanma yolları, miktarlar ve özelliklerin coin bedelleri değişebilir.",
            "Paketlerin içeriği ve fiyatı satın alma ekranında gösterilir.",
            "Ödemeler Apple App Store veya Google Play üzerinden alınır; iadeler ilgili mağazanın kurallarına tabidir.",
            "Hesap silinirse coin bakiyesi ve paket erişimi de silinir. Tek seferlik satın aldığınız paketi, aynı mağaza hesabıyla uygulamadaki \"Satın alımları geri yükle\" seçeneğiyle yeni hesabınıza geri yükleyebilirsiniz; hediye ve satın alınan coinler geri yüklenmez.",
            "Satın aldığınız şey hesabınıza yansımazsa gameofusapp@gmail.com adresine işlem kimliğiyle yazın.",
          ],
        },
      ],
    },
    {
      title: "Uygulama mağazaları",
      blocks: [
        "Mobil uygulamayı Apple App Store veya Google Play'den indirdiyseniz, ilgili mağazanın kullanım kuralları da geçerlidir. Bu koşullar sizinle Game of Us arasındadır; Apple veya Google değildir ve uygulamadan, içeriğinden, bakım ve desteğinden Apple ve Google sorumlu değildir.",
        {
          list: [
            "Uygulamayı yalnızca sahip olduğunuz veya kontrol ettiğiniz Apple cihazlarında, App Store Kullanım Kuralları'nın izin verdiği şekilde kullanabilirsiniz.",
            "Uygulama yasal garantiye uymazsa Apple'a bildirebilirsiniz; Apple uygulama için ödediğiniz bedeli (varsa) iade edebilir. Yasaların izin verdiği ölçüde Apple'ın başka bir garanti yükümlülüğü yoktur.",
            "Uygulamayla ilgili ürün sorumluluğu, mevzuata uyum ve fikri mülkiyet ihlali iddiaları Apple'a değil, bize yöneltilir ve tarafımızdan ele alınır.",
            "Uygulamayı ABD ambargosu altındaki bir ülkede veya yasaklı kişi listelerinde yer alıyorsanız kullanamazsınız.",
            "Apple ve bağlı şirketleri bu koşulların üçüncü taraf lehtarıdır ve koşulları size karşı uygulayabilir.",
          ],
        },
        "Destek ve şikâyetler için: gameofusapp@gmail.com",
      ],
    },
    {
      title: "Yapay zekâ yorumları",
      blocks: [
        "Yorumlar otomatik üretilir; hatalı veya beklentinizden farklı olabilir ve profesyonel tavsiye değildir. Hangi verilerin kullanıldığı Gizlilik Politikası'nda anlatılır.",
      ],
    },
    {
      title: "Fikri mülkiyet",
      blocks: [
        "Game of Us adı, logosu, tasarımı, soruları, senaryoları ve yazılımı bize veya lisans verenlerimize aittir. Hizmeti kişisel ve ticari olmayan amaçla kullanabilirsiniz; kendi sonuç kartınızı paylaşabilirsiniz.",
      ],
    },
    {
      title: "Sorumluluk",
      blocks: [
        "Hizmet olduğu gibi sunulur; kesintisiz veya hatasız çalışacağını garanti etmeyiz. Yasaların izin verdiği ölçüde dolaylı zararlardan sorumlu değiliz. Tüketici mevzuatından doğan, sınırlanamayan haklarınız saklıdır.",
      ],
    },
    {
      title: "Değişiklik ve sonlandırma",
      blocks: [
        "Hizmeti ve bu koşulları güncelleyebiliriz; güncel metin bu sayfada yayınlanır. Kuralları ihlal eden hesap veya odaları kısıtlayabiliriz. Siz de hizmeti istediğiniz zaman bırakabilirsiniz.",
      ],
    },
    {
      title: "Uygulanacak hukuk ve iletişim",
      blocks: [
        "Bu koşullara Türkiye Cumhuriyeti hukuku uygulanır. Tüketiciler yerleşim yerlerindeki tüketici hakem heyetlerine ve mahkemelerine başvurabilir.",
        "İletişim: gameofusapp@gmail.com",
      ],
    },
  ],
};

const en: LegalDoc = {
  title: "Terms of Use",
  updated: "Last updated: December 7, 2026",
  intro: ["By using Game of Us (gameofus.app and the mobile app) you accept these terms."],
  sections: [
    {
      title: "The service",
      blocks: [
        "Game of Us is an entertainment game that helps two people get to know each other better; it also offers solo games. Scores, results and commentary are for fun; they are not psychological, relationship or medical advice or a diagnosis.",
        "The service is not directed at children under 13. Higher age limits may apply to some content.",
      ],
    },
    {
      title: "Rules of use",
      blocks: [
        {
          list: [
            "Do not use the service to harass, threaten or pressure anyone.",
            "Do not enter abusive or unlawful text, or other people's personal data.",
            "Do not play on someone's behalf without their knowledge.",
            "Do not abuse the service by automated means or try to bypass security and usage limits.",
          ],
        },
      ],
    },
    {
      title: "Rooms",
      blocks: [
        "Every room closes for play after 24 hours. Anyone who has the invite link or code can join the room (two players at most); share them only with the person you want to invite.",
      ],
    },
    {
      title: "Account (mobile)",
      blocks: [
        "The mobile app requires signing in with Google or Apple. You are responsible for keeping your account secure. You can delete your account in the app at any time.",
      ],
    },
    {
      title: "Coins and purchases (mobile)",
      blocks: [
        {
          list: [
            "Coins are a virtual unit used for in-app features; they have no monetary value and cannot be exchanged for cash or transferred.",
            "Ways of earning coins, amounts and the coin cost of features may change.",
            "The contents and price of packages are shown on the purchase screen.",
            "Payments are taken through the Apple App Store or Google Play; refunds follow the rules of that store.",
            "If you delete your account, your coin balance and package access are deleted too. You can restore a one-time package to a new account with the same store account using \"Restore purchases\" in the app; gift and purchased coins are not restored.",
            "If a purchase does not appear on your account, write to gameofusapp@gmail.com with the transaction ID.",
          ],
        },
      ],
    },
    {
      title: "App stores",
      blocks: [
        "If you downloaded the mobile app from the Apple App Store or Google Play, that store's terms of use also apply. These terms are between you and Game of Us, not Apple or Google, and Apple and Google are not responsible for the app, its content, maintenance or support.",
        {
          list: [
            "You may use the app only on Apple devices that you own or control, as permitted by the App Store Usage Rules.",
            "If the app fails to conform to an applicable warranty, you may notify Apple, and Apple may refund the price you paid for the app (if any). To the extent permitted by law, Apple has no other warranty obligation.",
            "Product liability, legal compliance and intellectual property infringement claims relating to the app are our responsibility, not Apple's.",
            "You may not use the app if you are in a country subject to a U.S. Government embargo or are listed on a U.S. Government list of prohibited or restricted parties.",
            "Apple and its subsidiaries are third-party beneficiaries of these terms and may enforce them against you.",
          ],
        },
        "Support and complaints: gameofusapp@gmail.com",
      ],
    },
    {
      title: "AI commentary",
      blocks: [
        "Commentary is generated automatically; it may be wrong or differ from what you expect and is not professional advice. The Privacy Policy explains which data is used.",
      ],
    },
    {
      title: "Intellectual property",
      blocks: [
        "The Game of Us name, logo, design, questions, scenarios and software belong to us or our licensors. You may use the service for personal, non-commercial purposes and share your own result cards.",
      ],
    },
    {
      title: "Liability",
      blocks: [
        "The service is provided as is; we do not guarantee that it will be uninterrupted or error-free. To the extent the law allows, we are not liable for indirect damages. Consumer rights that cannot be limited remain unaffected.",
      ],
    },
    {
      title: "Changes and termination",
      blocks: [
        "We may update the service and these terms; the current text is published on this page. We may restrict accounts or rooms that break the rules. You can stop using the service at any time.",
      ],
    },
    {
      title: "Governing law and contact",
      blocks: [
        "These terms are governed by the law of the Republic of Türkiye. Consumers may also rely on the mandatory protections and courts of their place of residence.",
        "Contact: gameofusapp@gmail.com",
      ],
    },
  ],
};

const es: LegalDoc = {
  title: "Términos de Uso",
  updated: "Última actualización: 7 de diciembre de 2026",
  intro: ["Al usar Game of Us (gameofus.app y la aplicación móvil) aceptas estos términos."],
  sections: [
    {
      title: "El servicio",
      blocks: [
        "Game of Us es un juego de entretenimiento para que dos personas se conozcan mejor; también ofrece juegos individuales. Las puntuaciones, los resultados y los comentarios son para divertirse; no son asesoramiento ni diagnóstico psicológico, de pareja o médico.",
        "El servicio no está dirigido a menores de 13 años. Algunos contenidos pueden exigir una edad mayor.",
      ],
    },
    {
      title: "Normas de uso",
      blocks: [
        {
          list: [
            "No uses el servicio para acosar, amenazar o presionar a nadie.",
            "No introduzcas textos ofensivos o ilegales, ni datos personales de otras personas.",
            "No juegues en nombre de alguien sin que lo sepa.",
            "No abuses del servicio con métodos automatizados ni intentes saltarte los límites de seguridad y de uso.",
          ],
        },
      ],
    },
    {
      title: "Salas",
      blocks: [
        "Cada sala se cierra al juego a las 24 horas. Quien tenga el enlace o el código de invitación puede entrar en la sala (dos personas como máximo); compártelos solo con quien quieras invitar.",
      ],
    },
    {
      title: "Cuenta (móvil)",
      blocks: [
        "La aplicación móvil exige iniciar sesión con Google o Apple. Eres responsable de la seguridad de tu cuenta. Puedes eliminarla desde la aplicación en cualquier momento.",
      ],
    },
    {
      title: "Monedas y compras (móvil)",
      blocks: [
        {
          list: [
            "Las monedas son una unidad virtual para funciones de la aplicación; no tienen valor monetario, no se canjean por dinero y no se transfieren.",
            "Las formas de ganar monedas, las cantidades y el coste de las funciones pueden cambiar.",
            "El contenido y el precio de los paquetes se muestran en la pantalla de compra.",
            "Los pagos se realizan a través de Apple App Store o Google Play; los reembolsos siguen las normas de la tienda.",
            "Si eliminas tu cuenta, también se eliminan el saldo de monedas y el acceso a los paquetes. Puedes restaurar un paquete de pago único en una cuenta nueva con la misma cuenta de la tienda usando \"Restaurar compras\" en la aplicación; las monedas de regalo y las compradas no se restauran.",
            "Si una compra no aparece en tu cuenta, escribe a gameofusapp@gmail.com con el identificador de la transacción.",
          ],
        },
      ],
    },
    {
      title: "Tiendas de aplicaciones",
      blocks: [
        "Si descargaste la aplicación móvil desde la Apple App Store o Google Play, también se aplican las condiciones de uso de esa tienda. Estas condiciones son entre tú y Game of Us, no Apple ni Google, y Apple y Google no son responsables de la aplicación, su contenido, mantenimiento ni soporte.",
        {
          list: [
            "Solo puedes usar la aplicación en dispositivos Apple que poseas o controles, según lo permitido por las Reglas de uso de la App Store.",
            "Si la aplicación no cumple una garantía aplicable, puedes notificarlo a Apple, que puede reembolsarte el precio que pagaste por ella (si lo hubo). En la medida en que la ley lo permita, Apple no tiene ninguna otra obligación de garantía.",
            "Las reclamaciones de responsabilidad por producto, cumplimiento legal e infracción de propiedad intelectual relacionadas con la aplicación nos corresponden a nosotros, no a Apple.",
            "No puedes usar la aplicación si te encuentras en un país sujeto a embargo del Gobierno de EE. UU. o figuras en una lista de personas prohibidas o restringidas del Gobierno de EE. UU.",
            "Apple y sus filiales son terceros beneficiarios de estas condiciones y pueden hacerlas cumplir frente a ti.",
          ],
        },
        "Soporte y reclamaciones: gameofusapp@gmail.com",
      ],
    },
    {
      title: "Comentarios de IA",
      blocks: [
        "Los comentarios se generan automáticamente; pueden contener errores o no ser lo que esperas y no son asesoramiento profesional. La Política de Privacidad explica qué datos se usan.",
      ],
    },
    {
      title: "Propiedad intelectual",
      blocks: [
        "El nombre, el logotipo, el diseño, las preguntas, los escenarios y el software de Game of Us son nuestros o de nuestros licenciantes. Puedes usar el servicio con fines personales y no comerciales y compartir tus propias tarjetas de resultado.",
      ],
    },
    {
      title: "Responsabilidad",
      blocks: [
        "El servicio se ofrece tal cual; no garantizamos que funcione sin interrupciones ni errores. En la medida en que la ley lo permita, no respondemos de daños indirectos. Se mantienen los derechos de consumo que no pueden limitarse.",
      ],
    },
    {
      title: "Cambios y finalización",
      blocks: [
        "Podemos actualizar el servicio y estos términos; el texto vigente se publica en esta página. Podemos restringir cuentas o salas que incumplan las normas. Puedes dejar de usar el servicio cuando quieras.",
      ],
    },
    {
      title: "Ley aplicable y contacto",
      blocks: [
        "Estos términos se rigen por la legislación de la República de Turquía. Los consumidores conservan además la protección obligatoria y los tribunales de su lugar de residencia.",
        "Contacto: gameofusapp@gmail.com",
      ],
    },
  ],
};

export const termsDocs: Record<LegalLocale, LegalDoc> = { tr, en, es };
