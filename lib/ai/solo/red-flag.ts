// Red Flag Mayın Tarlası adaptörü: 9 sabit senaryo, her birine Green / Yellow / Red. DOĞRU CEVAP YOKTUR; analiz bir tolerans profilidir.
//
// Modele giden veri: set kategorisi (arkadaşlık / sevgili), her kartın senaryo metni + tema + seçilen bayrak, kodda hesaplanmış sayılar.
// Ad, cinsiyet, doğum tarihi, e-posta, kimlikler GİTMEZ. Senaryo metinleri herkese açık, cinsiyetsiz içeriktir.

import { computeProfile, getPack, isFlag } from "../../solo.ts";
import type { Flag } from "../../solo.ts";
import type { Locale } from "../digest.ts";
import type { ModelOutput, SoloAdapter, SoloSessionRow } from "./types.ts";

export const RED_FLAG_GAME_TYPE = "red_flag";

/** Tema (insight_tag) → modele giden İngilizce ad */
const THEME_LABEL: Record<string, string> = {
  boundaries: "personal boundaries",
  trust: "trust",
  communication: "communication",
  jealousy: "jealousy and possessiveness",
  money_lifestyle: "money and lifestyle",
  respect: "respect",
};

export interface RedFlagInput {
  scenarios: Array<{ id: string; scenario_text: string; insight_tag: string }>;
}

export type ProfileKind =
  | "all_green"
  | "green_with_single_red"
  | "mostly_green"
  | "all_red"
  | "mostly_red"
  | "all_yellow"
  | "mostly_yellow"
  | "mixed";

export interface RedFlagDigest {
  locale: Locale;
  /** Set kategorisi = ilişki bağlamı */
  context: "friends" | "romantic";
  counts: Record<Flag, number>;
  /** 0-100 tolerans (modele hazır verilir; metinde sayı olarak YAZILMAZ) */
  tolerance: number;
  profile: ProfileKind;
  /** Kart sırasıyla: senaryo metni (oturum dilinde), tema, seçilen bayrak, kartın nerede anlatılacağı */
  cards: Array<{ theme: string; scenario: string; flag: Flag; use: "list" | "question" }>;
  /** Tema başına bayrak sayıları */
  themes: Array<{ theme: string; green: number; yellow: number; red: number }>;
  /** Hem Green hem Red içeren temalar: en ilginç karşıtlıklar */
  mixedThemes: string[];
  /** Özetin tek kaynağı: temalar rahat / net / kararsız / karışık diye gruplanır (özet tek tek kartları anlatmasın) */
  overview: Overview;
}

export interface Overview {
  relaxedOn: string[];
  firmOn: string[];
  undecidedOn: string[];
  mixedOn: string[];
}

/** Tema başına baskın tutum: Green+Red birlikteyse karışık; yalnızca Red varsa net; baskın Green rahat; aksi halde kararsız. */
export function overviewOf(themes: Array<{ theme: string; green: number; yellow: number; red: number }>): Overview {
  const out: Overview = { relaxedOn: [], firmOn: [], undecidedOn: [], mixedOn: [] };
  for (const t of themes) {
    if (t.green > 0 && t.red > 0) out.mixedOn.push(t.theme);
    else if (t.red > 0) out.firmOn.push(t.theme);
    else if (t.green >= t.yellow && t.green > 0) out.relaxedOn.push(t.theme);
    else out.undecidedOn.push(t.theme);
  }
  return out;
}

export function profileKindOf(c: Record<Flag, number>): ProfileKind {
  const n = c.green + c.yellow + c.red;
  if (c.green === n) return "all_green";
  if (c.red === n) return "all_red";
  if (c.yellow === n) return "all_yellow";
  if (c.green === n - 1 && c.red === 1) return "green_with_single_red";
  if (c.red >= 6) return "mostly_red";
  if (c.yellow >= 6) return "mostly_yellow";
  if (c.green >= 7) return "mostly_green";
  return "mixed";
}

/** "Kendine sor" için en fazla bu kadar kart ayrılır */
const MAX_QUESTION_CARDS = 3;

/**
 * Her kart TEK yerde anlatılır: ya renk listesinde ya da "Kendine sor" sorusunda (solo-v1.1; aynı kart özet, liste ve soruda üç kez
 * geçiyordu). Sorulara öncelik sırasıyla sarı kartlar, sonra aynı temada hem yeşil hem kırmızı olanlar gider; her rengin kartlarının
 * en az yarısı listede kalır (bölüm boş kalmasın). 9 kartta her dağılımda en az 3 aday vardır.
 */
export function questionCardIndexes(cards: Array<{ theme: string; flag: Flag }>, mixedThemes: string[]): Set<number> {
  const room: Record<Flag, number> = { green: 0, yellow: 0, red: 0 };
  for (const c of cards) room[c.flag]++;
  for (const f of Object.keys(room) as Flag[]) room[f] = Math.floor(room[f] / 2); // sorulara gidebilecek en fazla kart
  const picked = new Set<number>();
  const themes = new Set<string>();
  while (picked.size < MAX_QUESTION_CARDS) {
    const score = (i: number) => (cards[i].flag === "yellow" ? 4 : 0) + (mixedThemes.includes(cards[i].theme) ? 2 : 0) + (themes.has(cards[i].theme) ? 0 : 1);
    const next = cards
      .map((_, i) => i)
      .filter((i) => !picked.has(i) && room[cards[i].flag] > 0)
      .sort((a, b) => score(b) - score(a) || a - b)[0];
    if (next === undefined) break;
    picked.add(next);
    room[cards[next].flag]--;
    themes.add(cards[next].theme);
  }
  return picked;
}

/** Profile göre oyuna özel ton ve bölüm yönergesi (İngilizce) */
const PROFILE_NOTES: Record<ProfileKind, string> = {
  all_green:
    "PROFILE: the player marked EVERY card green. Be warm and appreciative of how easygoing and open they are, then get curious: where does their line begin? Leave \"red_lines\" and \"gray_areas\" EMPTY. The self-questions probe where a line might start, without suggesting they are naive.",
  green_with_single_red:
    "PROFILE: almost everything green and exactly ONE red card. Put that single red card in the spotlight: it is where the player's line is crystal clear. Describe the contrast between the relaxed rest and that one firm line. Leave \"gray_areas\" EMPTY.",
  mostly_green:
    "PROFILE: mostly green, with a few yellow or red cards. Easygoing overall; name the few exceptions concretely.",
  all_red:
    "PROFILE: the player marked EVERY card red. Be clear and protective of those standards: firm, never paranoid, rigid, closed-off or difficult, and no exaggeration. Leave \"green_zone\" and \"gray_areas\" EMPTY. The self-questions ask what a red protects and whether such a situation could ever be 'it depends'.",
  mostly_red:
    "PROFILE: mostly red. Clear and protective standards, no exaggeration, never paranoid or rigid. Use the few green or yellow cards as the contrast: where the player is willing to be flexible.",
  all_yellow:
    "PROFILE: EVERY card yellow ('it depends'). Contextual and thoughtful, not wishy-washy. Leave \"green_zone\" and \"red_lines\" EMPTY. The self-questions explore what would tip a yellow to green or to red.",
  mostly_yellow:
    "PROFILE: mostly 'it depends'. Contextual and thoughtful; use the few green or red cards as anchors and ask what tips the rest.",
  mixed:
    "PROFILE: a mix. Say in which themes the player is relaxed and in which firm (use 'overview'). Themes that contain BOTH a green and a red card are the most interesting contrast.",
};

function isCompleted(session: SoloSessionRow): boolean {
  if (session.status !== "completed" || !session.answers || typeof session.answers !== "object") return false;
  const saved = session.answers as Record<string, unknown>;
  return session.scenario_ids.length > 0 && session.scenario_ids.every((id) => isFlag(saved[id]));
}

export const redFlagAdapter: SoloAdapter<RedFlagInput, RedFlagDigest> = {
  gameType: RED_FLAG_GAME_TYPE,

  sections: [
    {
      id: "common_thread",
      kind: "text",
      min: 0,
      max: 0,
      titles: { tr: "Seçimlerini birleştiren çizgi", en: "What ties your choices together", es: "Lo que une tus decisiones" },
      instruction:
        "One paragraph of 3 or 4 sentences about what ties the player's choices together across ALL nine cards: the line that seems to separate what they accept from what they do not. Find that line in THESE cards: compare the green cards with the red ones (and the yellow ones) and name what the reds share that the greens lack. Every distinction you name must be visible in at least two of these cards; never borrow a distinction (such as a one-off versus a habit) that the cards do not show. Base it only on the flags they chose and say it as an observation about these choices (\"your choices suggest\", \"it seems\"), never as a personality trait or a cause from their past. Do not retell or list cards; you may refer to a kind of situation in a few general words. Do not repeat the summary.",
    },
    {
      id: "green_zone",
      kind: "bullets",
      min: 0,
      max: 3,
      titles: { tr: "Rahat bölgen", en: "Your comfort zone", es: "Tu zona de confort" },
      instruction:
        "Based ONLY on GREEN cards in \"listCards\": what kinds of situations the player is relaxed about. Each bullet brings together the cards that have something in common (use fewer bullets rather than one per card) and names each situation in a few words, never retelling the scenario. Empty array if there are no green cards.",
    },
    {
      id: "red_lines",
      kind: "bullets",
      min: 0,
      max: 3,
      titles: { tr: "Kırmızı çizgilerin", en: "Your red lines", es: "Tus líneas rojas" },
      instruction:
        "Based ONLY on RED cards in \"listCards\": where the player's line is clear. Group cards and name each situation in a few words, never retelling the scenario. Empty array if there are no red cards.",
    },
    {
      id: "gray_areas",
      kind: "bullets",
      min: 0,
      max: 3,
      titles: { tr: "Gri alanların", en: "Your gray areas", es: "Tus zonas grises" },
      instruction:
        "Based ONLY on YELLOW cards ('it depends') in \"listCards\": what the player could not decide on at a glance. Name each situation in a few words; do not invent what tips it either way. Empty array if there are no yellow cards.",
    },
    {
      id: "self_questions",
      kind: "questions",
      min: 2,
      max: 3,
      titles: { tr: "Kendine sor", en: "Ask yourself", es: "Pregúntate" },
      instruction:
        "Open questions the player can ask THEMSELVES, built ONLY from \"questionCards\": one question per card there, under 30 words. These cards appear nowhere else. Every question must go beyond the card: change one concrete detail (\"what if it happened again and again\", \"what if it were someone you had just met\") or ask what they would want to happen next. Never simply ask how acceptable the card is or how it would make them feel. No steering and no verdict.",
    },
  ],

  isEligible: isCompleted,

  async loadInput(session, db) {
    const { data } = await db.from("solo_scenarios").select("id, scenario_text, insight_tag").in("id", session.scenario_ids);
    if (!data || data.length !== session.scenario_ids.length) return null;
    return { scenarios: data };
  },

  buildDigest(session, input) {
    if (!isCompleted(session)) return null;
    const saved = session.answers as Record<string, Flag>;
    const byId = new Map(input.scenarios.map((s) => [s.id, s]));
    const cards: Array<{ theme: string; scenario: string; flag: Flag }> = [];
    for (const id of session.scenario_ids) {
      const s = byId.get(id);
      if (!s) return null;
      cards.push({ theme: THEME_LABEL[s.insight_tag] ?? s.insight_tag, scenario: s.scenario_text, flag: saved[id] });
    }
    const profile = computeProfile(cards.map((c) => c.flag));
    const themes = new Map<string, { theme: string; green: number; yellow: number; red: number }>();
    for (const c of cards) {
      const t = themes.get(c.theme) ?? { theme: c.theme, green: 0, yellow: 0, red: 0 };
      t[c.flag]++;
      themes.set(c.theme, t);
    }
    const mixedThemes = [...themes.values()].filter((t) => t.green > 0 && t.red > 0).map((t) => t.theme);
    const forQuestions = questionCardIndexes(cards, mixedThemes);
    const locale = (["tr", "en", "es"] as const).includes(session.locale as Locale) ? (session.locale as Locale) : "tr";
    return {
      locale,
      context: getPack(session.pack_key)?.category === "romantic" ? "romantic" : "friends",
      counts: profile.counts,
      tolerance: profile.tolerance,
      profile: profileKindOf(profile.counts),
      cards: cards.map((c, i) => ({ ...c, use: forQuestions.has(i) ? ("question" as const) : ("list" as const) })),
      themes: [...themes.values()],
      mixedThemes,
      overview: overviewOf([...themes.values()]),
    };
  },

  payload(d) {
    // Kartlar AYRI listelerde gider: tek listede "use" etiketi verildiğinde model aynı kartı hem listede hem soruda anlatabiliyordu.
    const cards = (use: "list" | "question") => d.cards.filter((c) => c.use === use).map(({ theme, scenario, flag }) => ({ theme, scenario, flag }));
    return {
      context: d.context,
      counts: d.counts,
      tolerance: d.tolerance,
      profile: d.profile,
      // Boş gruplar gönderilmez (özet olmayan bir tutumdan söz etmesin)
      overview: Object.fromEntries(Object.entries(d.overview).filter(([, v]) => v.length > 0)),
      listCards: cards("list"),
      questionCards: cards("question"),
    };
  },

  promptNotes(d) {
    const context =
      d.context === "friends"
        ? "The card set is about FRIENDSHIPS (the scenarios talk about friends): no romantic wording at all."
        : "The card set is about ROMANTIC relationships (the scenarios talk about a partner).";
    return [
      "GAME: \"Red Flag Minefield\". The player saw 9 situations and marked each one as GREEN (fine with me), YELLOW (it depends) or RED (red flag). There is NO right answer: the result is only a tolerance profile built from these choices.",
      context,
      'The payload splits the 9 cards (scenario text, theme, the player\'s flag) into two lists that never overlap: "listCards" are told ONLY in the colour sections, "questionCards" ONLY in "self_questions". It also has "overview" (themes grouped as relaxedOn / firmOn / undecidedOn / mixedOn: the only source for the summary), "counts" (all 9 cards), "tolerance" (0-100, for you only: never write it as a number) and "profile".',
      PROFILE_NOTES[d.profile],
      "SENSITIVE: some scenarios touch control, humiliation, pressure, harassment or violence. Never joke about them. If the player marked such a situation GREEN, you may add at most one gentle, non-judgmental line (in \"gray_areas\" or in a self-question) saying it can be worth a second look, perhaps with someone they trust. Never alarm, never judge, never diagnose.",
    ].join("\n");
  },

  quotable: (d) => d.cards.map((c) => c.scenario),

  normalize(out, d) {
    const next: ModelOutput = { ...out };
    if (d.counts.green === 0) next.green_zone = [];
    if (d.counts.red === 0) next.red_lines = [];
    if (d.counts.yellow === 0) next.gray_areas = [];
    return next;
  },
};
