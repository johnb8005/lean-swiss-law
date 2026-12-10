export type Lang = "de" | "fr" | "it";
export const LANGS: Lang[] = ["de", "fr", "it"];
export const LANG_NAME: Record<Lang, string> = { de: "Deutsch", fr: "Français", it: "Italiano" };

export type Titles = Partial<Record<Lang, string>>;

/** One row of instruments.json. */
export interface Row {
  e: string; // ELI path, "cc/1999/404"
  s: string; // SR number
  y: string; // type id
  x: string; // systematic plan node
  d: string; // date of the document
  f: string; // entry into force
  t: Titles;
  a: Record<Lang, string>; // short title or abbreviation
  n: [number, number, number]; // articles in de, fr, it
  c: number; // article citations
  o: number; // instruments it cites
  i: number; // instruments citing it
  q: number; // faults, all languages
}

export interface LangStat {
  arts: number;
  cites: number;
  links: number;
  cf: number;
  lf: number;
  shard: string;
  def: string;
}

export interface InstrBase {
  eli: string;
  sr: string;
  version: string;
  basicAct: string;
  out: [string, number][];
  in: [string, number][];
  ext: Record<string, { t: Titles; st: string }>;
  pubs: string[];
  divergences: [string, string][];
  langs: Partial<Record<Lang, LangStat>>;
}

/** [context, label, Fedlex anchor id, heading, preview, paragraphs, list items] */
export type Art = [string, string, string, string, string, number, number];

export interface InstrLang {
  eli: string;
  lang: Lang;
  title: string;
  arts: Art[];
  cites: [number, number, string][]; // from index, to index (-1: missing), cited label
  links: [number, string, string][]; // from index (-1: not in an article), site, target
  citeFaults: [string, string, string, string][]; // site, cited label, class, context
  linkFaults: [string, string][];
  shard: string;
  def: string;
}

export interface TaxNode {
  l: Partial<Record<Lang | "en", string>>;
  p: string;
  n: number;
  sr: string;
}
export type Taxonomy = Record<string, TaxNode>;

export interface Fault {
  k: "cite" | "link";
  l: Lang;
  e: string;
  s: string;
  t: string;
  c: string;
  x: string;
}

export interface Meta {
  generatedAt: string;
  commit: string;
  run: string;
  fromCi: boolean;
  verification: { pass: number; fail: number; shards: number; theorems: number; ok: boolean };
  counts: {
    asOf: string;
    index: Record<string, number>;
    totals: Record<string, number>;
    de: Record<string, number>;
    fr: Record<string, number>;
    it: Record<string, number>;
    divergences: Record<string, number>;
  };
  types: Record<string, Partial<Record<Lang | "en", string>>>;
}

export interface OntClass {
  id: string;
  label: string;
  group: string;
  comment: string;
  subClassOf?: string;
  sameAs?: string[];
  count?: number | null;
}
export interface OntProp {
  id: string;
  label: string;
  domain: string;
  range: string;
  comment?: string;
  sameAs?: string[];
  count?: number | null;
}
export interface Ontology {
  namespace: string;
  prefix: string;
  title: string;
  description: string;
  prefixes: Record<string, string>;
  classes: OntClass[];
  properties: OntProp[];
}
