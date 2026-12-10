import { useMemo } from "react";
import {
  ArticleCard,
  ExternalInstrumentCard,
  Failed,
  Grid,
  InstrumentCard,
  Loading,
  PubLink,
  Section,
  artName,
} from "@/components/cards";
import { EgoGraph, artHref } from "@/components/ego-graph";
import { More } from "@/components/more";
import { artKey, slug, useJson } from "@/lib/data";
import { href, useLang } from "@/lib/router";
import type { InstrBase, InstrLang } from "@/lib/types";
import { InstrumentHeader, type Shared } from "./instrument";

export function ArticlePage({ id, artId, shared }: { id: string; artId: string; shared: Shared }) {
  const { lang } = useLang();
  const row = shared.rows.find((r) => slug(r.e) === id);
  const text = useJson<InstrLang>(row ? `i/${id}.${lang}.json` : null);
  const base = useJson<InstrBase>(row ? `i/${id}.json` : null);
  const d = text.data;

  const view = useMemo(() => {
    if (!d) return null;
    const sep = artId.indexOf(":");
    const ctx = artId.slice(0, sep);
    const label = artId.slice(sep + 1);
    const k = d.arts.findIndex((a) => a[0] === ctx && a[1] === label);
    if (k < 0) return { k };
    const uniq = (xs: number[]) => [...new Set(xs)];
    const out = uniq(d.cites.filter(([f, t]) => f === k && t >= 0).map(([, t]) => t));
    const inc = uniq(d.cites.filter(([f, t]) => t === k && f >= 0).map(([f]) => f));
    const missing = [...new Set(d.cites.filter(([f, t]) => f === k && t < 0).map(([, , l]) => l))];
    const targets = [...new Set(d.links.filter(([f]) => f === k).map(([, , t]) => t))];
    return {
      k,
      out,
      inc,
      missing,
      instruments: targets.filter((t) => t.startsWith("cc/") && t !== d.eli),
      pubs: targets.filter((t) => !t.startsWith("cc/")),
    };
  }, [d, artId]);

  if (!row) return <p>No instrument with this address.</p>;
  if (text.error) return <Failed what="this article" error={text.error} />;
  if (!d || !view) return <Loading what="the article" />;
  if (view.k < 0 || !view.out)
    return (
      <>
        <InstrumentHeader row={row} shared={shared} compact />
        <p>
          The {lang.toUpperCase()} version has no article {artId.split(":")[1]} here.{" "}
          <a className="underline" href={href(`i/${id}`)}>
            See all its articles
          </a>
          .
        </p>
      </>
    );

  const art = d.arts[view.k]!;
  const prev = d.arts[view.k - 1];
  const next = d.arts[view.k + 1];
  const node = (i: number) => {
    const a = d.arts[i]!;
    return { label: `Art. ${a[1]}`, to: artHref(id, artKey(a[0], a[1])) };
  };

  return (
    <>
      <InstrumentHeader row={row} shared={shared} compact />

      <div className="flex flex-col gap-3">
        <ArticleCard eli={d.eli} lang={lang} art={art} emphasis />
        <nav className="flex justify-between gap-4 text-sm" aria-label="Neighbouring articles">
          {prev ? (
            <a className="underline decoration-1" href={artHref(id, artKey(prev[0], prev[1]))}>
              Previous: {artName(prev)}
            </a>
          ) : (
            <span />
          )}
          {next && (
            <a
              className="text-right underline decoration-1"
              href={artHref(id, artKey(next[0], next[1]))}
            >
              Next: {artName(next)}
            </a>
          )}
        </nav>
      </div>

      <EgoGraph
        center={`Art. ${art[1]}`}
        inLabel="Cited by"
        outLabel="Cites"
        incoming={view.inc.map(node)}
        outgoing={[
          ...view.out.map(node),
          ...view.missing.map((l) => ({ label: `Art. ${l} (missing)`, fault: true })),
        ]}
      />

      {view.missing.length > 0 && (
        <Section
          title="Cites an article that is not there"
          count={view.missing.length}
          hint="Proved by Lean for the text as extracted. It may still be a citation of another act that the pattern misread."
        >
          <ul className="flex flex-col gap-2">
            {d.citeFaults
              .filter(([site]) => site === `${art[0]}:${art[1]}`)
              .map(([, target, , ctx], i) => (
                <li key={i} className="rounded-lg border border-destructive/40 p-4">
                  <p className="font-medium text-destructive">Article {target}</p>
                  {ctx && (
                    <p className="statute mt-1 text-[0.9375rem]">…{ctx.replaceAll("‡", "")}…</p>
                  )}
                </li>
              ))}
          </ul>
        </Section>
      )}

      <Section
        title="Cites"
        count={view.out.length}
        hint="Articles of this instrument that this article names. Lean checked that each one exists."
      >
        {view.out.length === 0 && (
          <p className="text-muted-foreground">It names no other article of this instrument.</p>
        )}
        <More
          key={`o${view.k}`}
          items={view.out}
          step={10}
          wrap={(c) => <Grid>{c}</Grid>}
          render={(i) => <ArticleCard key={i} eli={d.eli} lang={lang} art={d.arts[i]!} />}
        />
      </Section>

      <Section
        title="Cited by"
        count={view.inc.length}
        hint="Articles of this instrument that name this one."
      >
        {view.inc.length === 0 && (
          <p className="text-muted-foreground">No article of this instrument names it.</p>
        )}
        <More
          key={`i${view.k}`}
          items={view.inc}
          step={10}
          wrap={(c) => <Grid>{c}</Grid>}
          render={(i) => <ArticleCard key={i} eli={d.eli} lang={lang} art={d.arts[i]!} />}
        />
      </Section>

      {view.instruments.length > 0 && (
        <Section
          title="Refers to other instruments"
          count={view.instruments.length}
          hint="Links in this article's text and footnotes to other instruments of the compilation."
        >
          <Grid>
            {view.instruments.map((e) => {
              const r = shared.index.get(e);
              return r ? (
                <InstrumentCard key={e} row={r} lang={lang} meta={shared.meta} />
              ) : (
                <ExternalInstrumentCard
                  key={e}
                  eli={e}
                  lang={lang}
                  titles={base.data?.ext[e]?.t}
                  status={base.data?.ext[e]?.st}
                />
              );
            })}
          </Grid>
        </Section>
      )}

      {view.pubs.length > 0 && (
        <Section
          title="Official publications behind this article"
          count={view.pubs.length}
          hint="Where its wording was enacted or amended: Official Compilation (AS) and Federal Gazette (BBl)."
        >
          <div className="flex flex-wrap gap-2">
            {view.pubs.map((p) => (
              <PubLink key={p} target={p} lang={lang} />
            ))}
          </div>
        </Section>
      )}
    </>
  );
}
