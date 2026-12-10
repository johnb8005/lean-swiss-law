// Natural-language browsing. A sentence becomes an Intent, and the site
// carries the intent out against its own data. Two ways to get the intent:
// Gemini Nano through Chrome's built-in Prompt API when the browser has
// it, and a keyword reader everywhere else. The model never answers from
// its own knowledge of the law: it only says what the person asked for.

import type { Lang, Row } from "./types";

export type Action =
  | "open_instrument"
  | "open_article"
  | "cites"
  | "cited_by"
  | "search"
  | "findings"
  | "ontology"
  | "unknown";

export interface Intent {
  action: Action;
  instrument: string; // abbreviation, SR number or name, as close to the official one as possible
  article: string; // article number, "" if none
  query: string; // subject words for a search
  finding: "" | "dead_links" | "missing_articles";
  language: "" | Lang;
}

export const EMPTY: Intent = {
  action: "unknown",
  instrument: "",
  article: "",
  query: "",
  finding: "",
  language: "",
};

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["action", "instrument", "article", "query", "finding", "language"],
  properties: {
    action: {
      type: "string",
      enum: [
        "open_instrument",
        "open_article",
        "cites",
        "cited_by",
        "search",
        "findings",
        "ontology",
        "unknown",
      ],
    },
    instrument: { type: "string" },
    article: { type: "string" },
    query: { type: "string" },
    finding: { type: "string", enum: ["", "dead_links", "missing_articles"] },
    language: { type: "string", enum: ["", "de", "fr", "it"] },
  },
};

const SYSTEM = `You turn a request about Swiss federal law into one JSON command for a law browser. You never answer the request yourself.

Fields:
- action: open_instrument (show one act, ordinance or treaty), open_article (show one article of an act), cites (which acts does this act cite), cited_by (which acts cite this act), search (find acts about a subject), findings (the list of broken references), ontology (the data model), unknown.
- instrument: the act meant. Use its official German abbreviation if you know it (BV, ZGB, OR, StGB, StPO, ZPO, DSG, SchKG, EnG, ...), or its SR number, or else the name as given. Empty if no act is named.
- article: the article number only, like "41" or "8a". Empty if none.
- query: for search, the subject in German keywords. Otherwise empty.
- finding: dead_links or missing_articles when the request is about broken references, else empty.
- language: de, fr or it only if the request asks for a language version, else empty.`;

const SHOTS: [string, Intent][] = [
  [
    "show me article 41 of the code of obligations",
    { ...EMPTY, action: "open_article", instrument: "OR", article: "41" },
  ],
  [
    "Art. 8 BV auf Französisch",
    { ...EMPTY, action: "open_article", instrument: "BV", article: "8", language: "fr" },
  ],
  ["which laws cite the energy act?", { ...EMPTY, action: "cited_by", instrument: "EnG" }],
  ["what does the data protection act refer to", { ...EMPTY, action: "cites", instrument: "DSG" }],
  ["ordinances about nuclear energy", { ...EMPTY, action: "search", query: "Kernenergie" }],
  ["open SR 311.0", { ...EMPTY, action: "open_instrument", instrument: "311.0" }],
  [
    "are there broken links in the Italian versions",
    { ...EMPTY, action: "findings", finding: "dead_links", language: "it" },
  ],
  ["what kinds of things are in this data", { ...EMPTY, action: "ontology" }],
];

const MODEL_OPTIONS: LanguageModelCreateOptions = {
  expectedInputs: [{ type: "text", languages: ["en", "de", "fr"] }],
  expectedOutputs: [{ type: "text", languages: ["en"] }],
};

export type Engine = "checking" | "nano" | "nano-download" | "keywords";

/** What the browser offers. "nano-download" means the model is there to fetch. */
export async function detectEngine(): Promise<Engine> {
  try {
    if (typeof LanguageModel === "undefined") return "keywords";
    const a = await LanguageModel.availability(MODEL_OPTIONS);
    if (a === "available") return "nano";
    if (a === "downloadable" || a === "downloading") return "nano-download";
  } catch {
    // an older or disabled implementation: fall through
  }
  return "keywords";
}

let base: Promise<LanguageModelSession> | null = null;

function session(onProgress?: (fraction: number) => void): Promise<LanguageModelSession> {
  if (!base) {
    if (typeof LanguageModel === "undefined") return Promise.reject(new Error("no model"));
    base = LanguageModel.create({
      ...MODEL_OPTIONS,
      initialPrompts: [
        { role: "system", content: SYSTEM },
        ...SHOTS.flatMap(([q, a]): LanguageModelMessage[] => [
          { role: "user", content: q },
          { role: "assistant", content: JSON.stringify(a) },
        ]),
      ],
      monitor(m) {
        m.addEventListener("downloadprogress", (e) => onProgress?.((e as ProgressEvent).loaded));
      },
    });
    base.catch(() => {
      base = null;
    });
  }
  return base;
}

function clean(raw: unknown): Intent {
  const o = (raw ?? {}) as Record<string, unknown>;
  const s = (k: string) => (typeof o[k] === "string" ? (o[k] as string).trim() : "");
  const action = SCHEMA.properties.action.enum.includes(s("action"))
    ? (s("action") as Action)
    : "unknown";
  const language = s("language");
  const finding = s("finding");
  return {
    action,
    instrument: s("instrument"),
    article: s("article").replace(/^art(?:\.|icle|ikel)?\s*/i, ""),
    query: s("query"),
    finding: finding === "dead_links" || finding === "missing_articles" ? finding : "",
    language: language === "de" || language === "fr" || language === "it" ? language : "",
  };
}

/** Ask Gemini Nano what the sentence asks for. Must follow a user gesture
    the first time, because creating the session may start a download. */
export async function understandWithNano(
  text: string,
  onProgress?: (fraction: number) => void,
): Promise<Intent> {
  const root = await session(onProgress);
  const s = await root.clone();
  try {
    const out = await s.prompt(text, {
      responseConstraint: SCHEMA,
      signal: AbortSignal.timeout(30_000),
    });
    return clean(JSON.parse(out));
  } finally {
    s.destroy();
  }
}

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

const STOP = new Set(
  "a an the of in on for to me my is are do does which what who that this show open find list give see about and or with please law laws act acts all any there it its der die das des dem den und oder von vom im in zu zur zum fur mit ein eine zeig zeige mir offne uber le la les l de du des et ou un une sur dans pour avec montre moi ouvre il lo gli i e o di del della dei delle su per con mostra apri".split(
    " ",
  ),
);

/** The keyword reader: no model, a handful of patterns. */
export function understandWithKeywords(text: string): Intent {
  const t = fold(text);
  const intent: Intent = { ...EMPTY };
  if (/\b(french|francais|franzosisch|francese)\b/.test(t)) intent.language = "fr";
  else if (/\b(italian|italien|italienisch|italiano)\b/.test(t)) intent.language = "it";
  else if (/\b(german|deutsch|allemand|tedesco)\b/.test(t)) intent.language = "de";

  const art = t.match(
    /\b(?:art(?:icles?|ikel|icolo)?\.?|§)\s*(\d+[a-z]{0,2}(?:bis|ter|quater)?)\b/,
  );
  let rest = t
    .replace(/\b(?:art(?:icles?|ikel|icolo)?\.?|§)\s*\d+[a-z]{0,2}(?:bis|ter|quater)?\b/, " ")
    .replace(
      /\b(in |auf |en |in )?(french|francais|franzosisch|francese|italian|italien|italienisch|italiano|german|deutsch|allemand|tedesco)( version)?\b/g,
      " ",
    );

  if (/\b(dead|broken) links?\b|\btote links?\b|\bliens? morts?\b/.test(t)) {
    return { ...intent, action: "findings", finding: "dead_links" };
  }
  if (
    /\bmissing articles?\b|\bfehlende[rn]? artikel\b|\b(findings|faults|errors|fehler|erreurs|errori)\b/.test(
      t,
    )
  ) {
    return {
      ...intent,
      action: "findings",
      finding: /link/.test(t) ? "dead_links" : "missing_articles",
    };
  }
  if (/\b(ontology|ontologie|ontologia|data model|schema)\b/.test(t))
    return { ...intent, action: "ontology" };

  let action: Action = art ? "open_article" : "open_instrument";
  if (
    /\b(cited by|who cites|which .* cites?|what cites|zitiert von|wer zitiert|cite par|qui cite|citato da)\b/.test(
      t,
    )
  ) {
    action = "cited_by";
    rest = rest.replace(
      /\b(cited by|who cites|which|what|cites?|zitiert von|wer zitiert|zitiert|cite par|qui cite|citato da)\b/g,
      " ",
    );
  } else if (/\b(cites?|refers? to|references|zitiert|verweist auf|renvoie)\b/.test(t)) {
    action = "cites";
    rest = rest.replace(
      /\b(does|cites?|refers? to|references|zitiert|verweist auf|renvoie a?)\b/g,
      " ",
    );
  } else if (
    /\b(about|concerning|on the subject|zum thema|betreffend|concernant|riguardo)\b/.test(t)
  ) {
    action = "search";
  }
  // A well-known name ("code of obligations") is settled before the small
  // words are dropped, because the small words are part of it.
  const known = ALIASES.find(([re]) => re.test(t))?.[1];
  if (known && action !== "search")
    return { ...intent, action, instrument: known, article: art?.[1] ?? "" };
  const words = rest
    .replace(/[^a-z0-9.\- ]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w));
  const name = words
    .join(" ")
    .replace(/\bsr\s*/, "")
    .trim();
  if (action === "search") return { ...intent, action, query: name };
  return {
    ...intent,
    action: name ? action : "unknown",
    instrument: name,
    article: art?.[1] ?? "",
  };
}

// Names people use in English for acts whose titles exist only in the
// three official languages.
const ALIASES: [RegExp, string][] = [
  [/\b(federal )?constitution\b|\bbundesverfassung\b|\bcostituzione\b/, "101"],
  [/\bcivil code\b|\bzivilgesetzbuch\b|\bcode civil\b|\bcodice civile\b/, "210"],
  [
    /\bcode of obligations\b|\bobligationenrecht\b|\bcode des obligations\b|\bcodice delle obbligazioni\b/,
    "220",
  ],
  [/\b(criminal|penal) code\b|\bstrafgesetzbuch\b|\bcode penal\b|\bcodice penale\b/, "311.0"],
  [/\bcriminal procedure\b|\bstrafprozessordnung\b/, "312.0"],
  [/\bcivil procedure\b|\bzivilprozessordnung\b/, "272"],
  [/\bdata protection act\b|\bdatenschutzgesetz\b/, "235.1"],
  [/\benergy act\b|\benergiegesetz\b/, "730.0"],
  [/\bhuman rights convention\b|\bechr\b|\bemrk\b|\bcedh\b/, "0.101"],
];

/** The instruments a name most likely means, best first. */
export function findInstruments(name: string, rows: Row[], lang: Lang, limit = 8): Row[] {
  const q = fold(name)
    .replace(/^sr\s*/, "")
    .trim();
  if (!q) return [];
  if (/^\d[\d.]*$/.test(q)) {
    const exact = rows.filter((r) => r.s === q);
    return (exact.length ? exact : rows.filter((r) => r.s.startsWith(q))).slice(0, limit);
  }
  for (const [re, sr] of ALIASES) {
    if (re.test(q)) {
      const hit = rows.filter((r) => r.s === sr);
      if (hit.length) return hit;
    }
  }
  const abbr = rows.filter((r) => [r.a.de, r.a.fr, r.a.it].some((a) => a && fold(a) === q));
  if (abbr.length) return abbr.sort((a, b) => b.i - a.i).slice(0, limit);
  const words = q.split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w));
  if (!words.length) return [];
  const scored: [number, Row][] = [];
  for (const r of rows) {
    const titles = [r.t[lang], r.t.de, r.t.fr, r.t.it].map((x) => fold(x ?? ""));
    const best = titles.find((x) => words.every((w) => x.includes(w)));
    if (best === undefined) continue;
    // Prefer short titles (the act itself, not an ordinance about it),
    // domestic law, and acts many others cite.
    scored.push([best.length - Math.min(r.i, 60) * 3 + (r.s.startsWith("0.") ? 40 : 0), r]);
  }
  return scored
    .sort((a, b) => a[0] - b[0])
    .slice(0, limit)
    .map(([, r]) => r);
}

/** A sentence saying what was understood, shown above the result. */
export function restate(i: Intent, top?: Row): string {
  const act = top
    ? `SR ${top.s}${top.a.de ? ` (${top.a.de})` : ""}`
    : i.instrument
      ? `"${i.instrument}"`
      : "";
  switch (i.action) {
    case "open_article":
      return `Article ${i.article} of ${act}`;
    case "open_instrument":
      return act ? `The instrument ${act}` : "An instrument";
    case "cites":
      return `What ${act} cites`;
    case "cited_by":
      return `What cites ${act}`;
    case "search":
      return `Instruments about "${i.query}"`;
    case "findings":
      return i.finding === "dead_links" ? "Dead links" : "Citations of a missing article";
    case "ontology":
      return "The ontology";
    default:
      return "";
  }
}
