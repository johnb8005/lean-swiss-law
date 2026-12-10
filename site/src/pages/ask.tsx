import { useEffect, useMemo, useRef, useState } from "react";
import { AskBar } from "@/components/ask-bar";
import { ArticleCard, Failed, Grid, InstrumentCard, Loading, Section } from "@/components/cards";
import { More } from "@/components/more";
import { Badge } from "@/components/ui/badge";
import {
  detectEngine,
  findInstruments,
  restate,
  understandWithKeywords,
  understandWithNano,
  type Engine,
  type Intent,
} from "@/lib/ask";
import { artKey, slug, useJson } from "@/lib/data";
import { go, href, useLang, type Route } from "@/lib/router";
import type { InstrBase, InstrLang, Lang, Row } from "@/lib/types";
import { num } from "@/lib/utils";
import type { Shared } from "./instrument";

const EXAMPLES = [
  "article 41 of the code of obligations",
  "which acts cite the energy act",
  "Art. 8 BV auf Französisch",
  "ordinances about Kernenergie",
  "dead links in the Italian versions",
];

interface Answer {
  text: string;
  intent: Intent;
  by: "Gemini Nano" | "keywords";
  note?: string;
}

function ArticleAnswer({ row, article, lang }: { row: Row; article: string; lang: Lang }) {
  const id = slug(row.e);
  const text = useJson<InstrLang>(`i/${id}.${lang}.json`);
  const found = useMemo(() => {
    const d = text.data;
    if (!d) return null;
    const want = article.toLowerCase().replace(/\s+/g, "");
    const k = d.arts.findIndex((a) => a[0] === "body" && a[1].toLowerCase() === want);
    const kk = k >= 0 ? k : d.arts.findIndex((a) => a[1].toLowerCase() === want);
    if (kk < 0) return { k: -1, out: [] as number[], inc: [] as number[] };
    const uniq = (xs: number[]) => [...new Set(xs)];
    return {
      k: kk,
      out: uniq(d.cites.filter(([f, t]) => f === kk && t >= 0).map(([, t]) => t)),
      inc: uniq(d.cites.filter(([f, t]) => t === kk && f >= 0).map(([f]) => f)),
    };
  }, [text.data, article]);
  if (text.error) return <Failed what="the article" error={text.error} />;
  if (!text.data || !found) return <Loading what="the article" />;
  if (found.k < 0)
    return (
      <p>
        SR {row.s} has no article {article} in its {lang.toUpperCase()} version.{" "}
        <a className="underline" href={href(`i/${id}`)}>
          See all its articles
        </a>
        .
      </p>
    );
  const d = text.data;
  const art = d.arts[found.k]!;
  return (
    <>
      <ArticleCard
        eli={d.eli}
        lang={lang}
        art={art}
        outCount={found.out.length}
        inCount={found.inc.length}
        instrument={`SR ${row.s}${row.a[lang] ? `, ${row.a[lang]}` : ""}`}
      />
      {found.out.length > 0 && (
        <Section title="It cites" count={found.out.length}>
          <Grid>
            {found.out.slice(0, 6).map((i) => (
              <ArticleCard key={i} eli={d.eli} lang={lang} art={d.arts[i]!} />
            ))}
          </Grid>
        </Section>
      )}
      {found.inc.length > 0 && (
        <Section title="Cited by" count={found.inc.length}>
          <Grid>
            {found.inc.slice(0, 6).map((i) => (
              <ArticleCard key={i} eli={d.eli} lang={lang} art={d.arts[i]!} />
            ))}
          </Grid>
        </Section>
      )}
      <p>
        <a
          className="font-medium underline decoration-1"
          href={href(`i/${id}/a/${artKey(art[0], art[1])}`)}
        >
          Open this article with all its connections
        </a>
      </p>
    </>
  );
}

function GraphAnswer({
  row,
  dir,
  shared,
  lang,
}: {
  row: Row;
  dir: "out" | "in";
  shared: Shared;
  lang: Lang;
}) {
  const base = useJson<InstrBase>(`i/${slug(row.e)}.json`);
  if (base.error) return <Failed what="the connections" error={base.error} />;
  if (!base.data) return <Loading what="connections" />;
  const list = base.data[dir].map(([e, n]) => ({ r: shared.index.get(e), n })).filter((x) => x.r);
  return (
    <Section
      title={dir === "out" ? `SR ${row.s} cites` : `Cited by, among the instruments in force`}
      count={list.length}
    >
      {list.length === 0 && <p className="text-muted-foreground">None in the data.</p>}
      <More
        items={list}
        step={10}
        wrap={(c) => <Grid>{c}</Grid>}
        render={({ r, n }) => (
          <InstrumentCard
            key={r!.e}
            row={r!}
            lang={lang}
            meta={shared.meta}
            note={`(${n} links)`}
          />
        )}
      />
    </Section>
  );
}

export function AskPage({ route, shared }: { route: Route; shared: Shared }) {
  const { lang, setLang } = useLang();
  const q = route.query.get("q") ?? "";
  const [engine, setEngine] = useState<Engine>("checking");
  const [progress, setProgress] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null);

  useEffect(() => {
    void detectEngine().then(setEngine);
  }, []);

  const asked = useRef("");

  const ask = async (text: string, viaGesture: boolean) => {
    asked.current = text;
    setBusy(true);
    let intent: Intent | null = null;
    let by: Answer["by"] = "keywords";
    let note: string | undefined;
    // A model that still has to be fetched may only start on a click or a key press.
    if (engine === "nano" || (engine === "nano-download" && viaGesture)) {
      try {
        intent = await understandWithNano(text, (f) => setProgress(f));
        by = "Gemini Nano";
        setEngine("nano");
      } catch {
        note = "Gemini Nano did not answer, so the keyword reader was used.";
      }
      setProgress(null);
    }
    if (!intent || intent.action === "unknown") {
      const k = understandWithKeywords(text);
      if (!intent || k.action !== "unknown") {
        intent = k;
        by = "keywords";
      }
    }
    if (intent.language && intent.language !== lang) setLang(intent.language);
    setAnswer({ text, intent, by, note });
    setBusy(false);
  };

  // A question that arrives in the address (from the start page, or a shared link).
  useEffect(() => {
    if (q && engine !== "checking" && asked.current !== q) void ask(q, false);
  }, [q, engine]);

  const i = answer?.intent;
  const candidates = useMemo(
    () =>
      i && i.action !== "search" && i.instrument
        ? findInstruments(i.instrument, shared.rows, i.language || lang)
        : [],
    [i, shared.rows, lang],
  );
  const searchHits = useMemo(
    () =>
      i?.action === "search" && i.query ? findInstruments(i.query, shared.rows, lang, 12) : [],
    [i, shared.rows, lang],
  );
  const top = candidates[0];
  const others = candidates.slice(1, 5);
  const t = shared.meta.counts.totals;

  return (
    <>
      <section className="flex flex-col gap-4">
        <h1 className="text-3xl font-semibold tracking-tight [font-stretch:85%]">
          Ask for it in your own words
        </h1>
        <AskBar
          initial={q}
          busy={busy}
          autoFocus={!q}
          onAsk={(text) => {
            setAnswer(null);
            void ask(text, true);
            if (text !== q) go("ask", { q: text });
          }}
        />
        <p className="max-w-[70ch] text-sm text-muted-foreground">
          {engine === "nano" &&
            "Your sentence is read by Gemini Nano, the model built into this Chrome. It runs on your device and only works out what you asked for; the answer comes from the checked data."}
          {engine === "nano-download" &&
            (progress != null
              ? `Chrome is downloading Gemini Nano: ${Math.round(progress * 100)}%.`
              : "This Chrome can run Gemini Nano on your device. It downloads the model the first time you ask; until then a keyword reader is used.")}
          {engine === "keywords" &&
            "This browser has no built-in Gemini Nano (it needs desktop Chrome 148 or later), so a keyword reader is used. It handles act names, abbreviations, SR numbers and article numbers."}
        </p>
        {!answer && !busy && (
          <ul className="flex flex-wrap gap-2 text-sm">
            {EXAMPLES.map((e) => (
              <li key={e}>
                <a
                  className="inline-block rounded-sm border px-2 py-1 hover:bg-accent"
                  href={href("ask", { q: e })}
                >
                  {e}
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      {busy && <Loading what="your question" />}

      {answer && i && !busy && (
        <section className="flex flex-col gap-6" aria-live="polite">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-muted-foreground">Understood as</span>
            <span className="font-semibold">
              {restate(i, top) || "nothing this site can look up"}
            </span>
            <Badge variant="outline">read by {answer.by}</Badge>
          </p>
          {answer.note && <p className="text-sm text-muted-foreground">{answer.note}</p>}

          {i.action === "unknown" && (
            <p className="max-w-[65ch]">
              Name an act by its abbreviation, title or SR number, optionally with an article: “Art.
              12 DSG”, “SR 730.0”, “what cites the Zivilgesetzbuch”. Or{" "}
              <a className="underline" href={href("browse")}>
                browse the compilation
              </a>
              .
            </p>
          )}

          {(i.action === "open_instrument" ||
            i.action === "open_article" ||
            i.action === "cites" ||
            i.action === "cited_by") &&
            !top && (
              <p className="max-w-[65ch]">
                No instrument in force matches “{i.instrument}”. Try its German abbreviation or its
                SR number, or{" "}
                <a className="underline" href={href("browse", { q: i.instrument })}>
                  search the titles
                </a>
                .
              </p>
            )}

          {top && i.action === "open_article" && (
            <ArticleAnswer
              key={`${top.e}|${i.article}|${lang}`}
              row={top}
              article={i.article}
              lang={lang}
            />
          )}
          {top && i.action === "open_instrument" && (
            <InstrumentCard row={top} lang={lang} meta={shared.meta} />
          )}
          {top && (i.action === "cites" || i.action === "cited_by") && (
            <>
              <InstrumentCard row={top} lang={lang} meta={shared.meta} />
              <GraphAnswer
                key={`${top.e}|${i.action}`}
                row={top}
                dir={i.action === "cites" ? "out" : "in"}
                shared={shared}
                lang={lang}
              />
            </>
          )}
          {top && others.length > 0 && (
            <Section title="Or did you mean" hint="Other instruments that match the name.">
              <Grid>
                {others.map((r) => (
                  <InstrumentCard key={r.e} row={r} lang={lang} meta={shared.meta} />
                ))}
              </Grid>
            </Section>
          )}

          {i.action === "search" && (
            <Section title="Matching instruments" count={searchHits.length}>
              {searchHits.length === 0 && (
                <p>
                  No title contains “{i.query}”.{" "}
                  <a className="underline" href={href("browse", { q: i.query })}>
                    Try the browse filter
                  </a>
                  .
                </p>
              )}
              <Grid>
                {searchHits.map((r) => (
                  <InstrumentCard key={r.e} row={r} lang={lang} meta={shared.meta} />
                ))}
              </Grid>
              {searchHits.length > 0 && (
                <p>
                  <a
                    className="font-medium underline decoration-1"
                    href={href("browse", { q: i.query })}
                  >
                    See every match in Browse
                  </a>
                </p>
              )}
            </Section>
          )}

          {i.action === "findings" && (
            <p className="max-w-[65ch]">
              Lean proved {num(t.linkFaults)} dead links and {num(t.citeFaults)} citations of a
              missing article.{" "}
              <a
                className="font-medium underline decoration-1"
                href={href("findings", {
                  kind: i.finding === "dead_links" ? "link" : "cite",
                  lang: i.language || undefined,
                })}
              >
                Open the {i.finding === "dead_links" ? "dead links" : "missing-article citations"}
                {i.language ? ` in the ${i.language.toUpperCase()} versions` : ""}
              </a>
            </p>
          )}
          {i.action === "ontology" && (
            <p>
              <a className="font-medium underline decoration-1" href={href("ontology")}>
                Open the ontology
              </a>
              : the kinds of things in this data and how they connect.
            </p>
          )}
        </section>
      )}
    </>
  );
}
