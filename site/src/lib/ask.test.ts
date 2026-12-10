import { describe, expect, test } from "bun:test";
import { findInstruments, restate, understandWithKeywords } from "./ask";
import type { Row } from "./types";

const row = (s: string, de: string, abbr = "", cited = 0): Row => ({
  e: `cc/x/${s}`,
  s,
  y: "21",
  x: "",
  d: "",
  f: "",
  t: { de },
  a: { de: abbr, fr: "", it: "" },
  n: [1, 1, 1],
  c: 0,
  o: 0,
  i: cited,
  q: 0,
});
const rows = [
  row("101", "Bundesverfassung der Schweizerischen Eidgenossenschaft", "BV", 300),
  row(
    "220",
    "Bundesgesetz betreffend die Ergänzung des Schweizerischen Zivilgesetzbuches (Obligationenrecht)",
    "OR",
    200,
  ),
  row("730.0", "Energiegesetz", "EnG", 19),
  row("730.01", "Energieverordnung", "EnV", 5),
  row("0.101", "Konvention zum Schutze der Menschenrechte und Grundfreiheiten", "EMRK", 50),
];

describe("keyword reader", () => {
  test("article of a named act", () => {
    const i = understandWithKeywords("show me article 41 of the code of obligations");
    expect(i.action).toBe("open_article");
    expect(i.article).toBe("41");
    expect(findInstruments(i.instrument, rows, "de")[0]?.s).toBe("220");
  });
  test("abbreviation, article and language", () => {
    const i = understandWithKeywords("Art. 8 BV auf Französisch");
    expect(i).toMatchObject({ action: "open_article", article: "8", language: "fr" });
    expect(findInstruments(i.instrument, rows, "de")[0]?.s).toBe("101");
  });
  test("who cites an act", () => {
    const i = understandWithKeywords("which acts cite the energy act");
    expect(i.action).toBe("cited_by");
    expect(findInstruments(i.instrument, rows, "de")[0]?.s).toBe("730.0");
  });
  test("SR number", () => {
    const i = understandWithKeywords("open SR 730.0");
    expect(i.action).toBe("open_instrument");
    expect(findInstruments(i.instrument, rows, "de").map((r) => r.s)).toEqual(["730.0"]);
  });
  test("findings", () => {
    expect(understandWithKeywords("dead links in the Italian versions")).toMatchObject({
      action: "findings",
      finding: "dead_links",
      language: "it",
    });
  });
  test("nothing to look up", () => {
    expect(understandWithKeywords("please").action).toBe("unknown");
  });
});

describe("finding instruments", () => {
  test("a title word prefers the act over its ordinance", () => {
    expect(findInstruments("energie", rows, "de")[0]?.s).toBe("730.0");
  });
  test("an SR prefix lists what is filed under it", () => {
    expect(findInstruments("730", rows, "de").map((r) => r.s)).toEqual(["730.0", "730.01"]);
  });
  test("restating names the act found", () => {
    const i = understandWithKeywords("Art. 8 BV");
    expect(restate(i, rows[0])).toBe("Article 8 of SR 101 (BV)");
  });
});
