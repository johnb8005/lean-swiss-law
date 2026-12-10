import { useMemo, useState } from "react";
import {
  ArticleCard,
  ExternalInstrumentCard,
  Failed,
  Grid,
  InstrumentCard,
  Loading,
  Official,
  Proved,
  PubLink,
  Section,
  Sr,
  artName,
  contextName,
  typeLabel,
} from "@/components/cards";
import { EgoGraph, artHref } from "@/components/ego-graph";
import { More } from "@/components/more";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { artKey, fedlex, shardUrl, slug, taxLabel, taxPath, title, useJson } from "@/lib/data";
import { href, useLang } from "@/lib/router";
import {
  LANGS,
  LANG_NAME,
  type InstrBase,
  type InstrLang,
  type Meta,
  type Row,
  type Taxonomy,
} from "@/lib/types";
import { num } from "@/lib/utils";

export interface Shared {
  meta: Meta;
  rows: Row[];
  index: Map<string, Row>;
  tax: Taxonomy;
}

export function InstrumentHeader({
  row,
  shared,
  compact,
}: {
  row: Row;
  shared: Shared;
  compact?: boolean;
}) {
  const { lang } = useLang();
  const path = taxPath(shared.tax, row.x);
  return (
    <section className="flex flex-col gap-3">
      <nav aria-label="Place in the systematic plan" className="flex flex-wrap gap-x-2 text-sm">
        {path.map((id, i) => (
          <span key={id} className="flex gap-2">
            {i > 0 && (
              <span aria-hidden className="text-muted-foreground">
                /
              </span>
            )}
            <a className="underline decoration-1" href={href("browse", { x: id })}>
              {taxLabel(shared.tax, id, lang)}
            </a>
          </span>
        ))}
      </nav>
      <div className="flex flex-wrap items-baseline gap-x-4">
        <Sr value={row.s} className={compact ? "text-2xl" : "text-5xl leading-none sm:text-6xl"} />
        {row.a[lang] && <span className="text-lg font-medium">{row.a[lang]}</span>}
      </div>
      {compact ? (
        <a
          href={href(`i/${slug(row.e)}`)}
          className="max-w-[60ch] font-medium leading-snug hover:underline"
        >
          {title(row.t, lang)}
        </a>
      ) : (
        <h1 className="max-w-[40ch] text-2xl font-semibold leading-tight">{title(row.t, lang)}</h1>
      )}
      {!compact && (
        <p className="text-sm text-muted-foreground">
          {[
            typeLabel(shared.meta, row.y, lang),
            row.d && `dated ${row.d}`,
            row.f && `in force since ${row.f}`,
          ]
            .filter(Boolean)
            .join(", ")}
        </p>
      )}
      {!compact && (
        <p className="text-sm">
          <Official url={fedlex(row.e, lang)} />
        </p>
      )}
    </section>
  );
}

export function InstrumentPage({ id, shared }: { id: string; shared: Shared }) {
  const { lang } = useLang();
  const row = shared.rows.find((r) => slug(r.e) === id);
  const base = useJson<InstrBase>(row ? `i/${id}.json` : null);
  const text = useJson<InstrLang>(row ? `i/${id}.${lang}.json` : null);
  const [filter, setFilter] = useState("");

  const degree = useMemo(() => {
    const out = new Map<number, number>();
    const inc = new Map<number, number>();
    const bad = new Set<number>();
    for (const [from, to] of text.data?.cites ?? []) {
      if (to < 0) bad.add(from);
      else {
        out.set(from, (out.get(from) ?? 0) + 1);
        inc.set(to, (inc.get(to) ?? 0) + 1);
      }
    }
    return { out, inc, bad };
  }, [text.data]);

  if (!row)
    return (
      <p>
        No instrument with this address.{" "}
        <a className="underline" href={href("browse")}>
          Browse the compilation
        </a>
        .
      </p>
    );

  const arts = text.data?.arts ?? [];
  const needle = filter.trim().toLowerCase();
  const shown = arts
    .map((a, k) => ({ a, k }))
    .filter(
      ({ a }) =>
        !needle ||
        a[1] === needle ||
        a[3].toLowerCase().includes(needle) ||
        a[4].toLowerCase().includes(needle),
    );
  const b = base.data;
  const stat = b?.langs[lang];

  return (
    <>
      <InstrumentHeader row={row} shared={shared} />

      {b && (
        <EgoGraph
          center={`SR ${row.s}`}
          inLabel="Cited by"
          outLabel="Cites"
          incoming={b.in.map(([e]) => ({
            label: shared.index.get(e)?.a[lang] || `SR ${shared.index.get(e)?.s ?? "?"}`,
            to: href(`i/${slug(e)}`),
          }))}
          outgoing={b.out.map(([e]) => {
            const r = shared.index.get(e);
            return r
              ? { label: r.a[lang] || `SR ${r.s}`, to: href(`i/${slug(e)}`) }
              : { label: "not in force", fault: false };
          })}
        />
      )}

      <Tabs defaultValue="articles">
        <TabsList>
          <TabsTrigger value="articles">
            Articles {text.data ? `(${num(arts.length)})` : ""}
          </TabsTrigger>
          <TabsTrigger value="connections">
            Connections {b ? `(${num(b.out.length + b.in.length)})` : ""}
          </TabsTrigger>
          <TabsTrigger value="verification">Verification</TabsTrigger>
        </TabsList>

        <TabsContent value="articles" className="flex flex-col gap-4">
          {text.error && <Failed what="the articles" error={text.error} />}
          {!text.data && !text.error && <Loading what="articles" />}
          {text.data && arts.length === 0 && (
            <p className="max-w-[65ch] text-muted-foreground">
              The published text of this instrument has no article markup, so it has no articles
              here. Its links are still checked.{" "}
              <Official url={fedlex(row.e, lang)}>Read it on Fedlex</Official>
            </p>
          )}
          {arts.length > 8 && (
            <Input
              className="max-w-md"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Article number or words, e.g. 41"
              aria-label="Filter articles"
            />
          )}
          <More
            key={`${lang}|${needle}`}
            items={shown}
            step={24}
            wrap={(c) => <Grid>{c}</Grid>}
            render={({ a, k }) => (
              <ArticleCard
                key={k}
                eli={row.e}
                lang={lang}
                art={a}
                outCount={degree.out.get(k)}
                inCount={degree.inc.get(k)}
                fault={degree.bad.has(k)}
              />
            )}
          />
        </TabsContent>

        <TabsContent value="connections" className="flex flex-col gap-8">
          {base.error && <Failed what="the connections" error={base.error} />}
          {!b && !base.error && <Loading what="connections" />}
          {b && (
            <>
              <Section
                title="Cites"
                count={b.out.length}
                hint="Other instruments of the compilation that this text links to."
              >
                {b.out.length === 0 && (
                  <p className="text-muted-foreground">It links to no other instrument.</p>
                )}
                <More
                  items={b.out}
                  step={10}
                  wrap={(c) => <Grid>{c}</Grid>}
                  render={([e, n]) => {
                    const r = shared.index.get(e);
                    return r ? (
                      <InstrumentCard
                        key={e}
                        row={r}
                        lang={lang}
                        meta={shared.meta}
                        note={`(${n} links from here)`}
                      />
                    ) : (
                      <ExternalInstrumentCard
                        key={e}
                        eli={e}
                        lang={lang}
                        titles={b.ext[e]?.t}
                        status={b.ext[e]?.st}
                        count={n}
                      />
                    );
                  }}
                />
              </Section>
              <Section
                title="Cited by"
                count={b.in.length}
                hint="Instruments in force whose text links to this one."
              >
                {b.in.length === 0 && (
                  <p className="text-muted-foreground">No instrument in force links here.</p>
                )}
                <More
                  items={b.in}
                  step={10}
                  wrap={(c) => <Grid>{c}</Grid>}
                  render={([e, n]) => {
                    const r = shared.index.get(e);
                    return r ? (
                      <InstrumentCard
                        key={e}
                        row={r}
                        lang={lang}
                        meta={shared.meta}
                        note={`(${n} links to here)`}
                      />
                    ) : null;
                  }}
                />
              </Section>
              <Section
                title="Official publications"
                count={b.pubs.length + (b.basicAct ? 1 : 0)}
                hint="The enactment and every amendment named in the footnotes, in the Official Compilation (AS) and the Federal Gazette (BBl)."
              >
                <div className="flex flex-wrap gap-2">
                  {b.basicAct && <PubLink target={b.basicAct} lang={lang} />}
                  <More
                    items={b.pubs.filter((p) => p !== b.basicAct)}
                    step={40}
                    wrap={(c) => <>{c}</>}
                    render={(p) => <PubLink key={p} target={p} lang={lang} />}
                  />
                </div>
              </Section>
            </>
          )}
        </TabsContent>

        <TabsContent value="verification" className="flex flex-col gap-8">
          {b && (
            <Section
              title="What Lean proved"
              hint="For each language version two theorems state the exact list of unresolved references. The kernel recomputed each list."
            >
              <div className="overflow-x-auto">
                <table className="w-full min-w-[34rem] text-sm tabular-nums">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="py-2 pr-4 font-medium">Version</th>
                      <th className="py-2 pr-4 text-right font-medium">Articles</th>
                      <th className="py-2 pr-4 text-right font-medium">Citations</th>
                      <th className="py-2 pr-4 text-right font-medium">Links</th>
                      <th className="py-2 pr-4 text-right font-medium">Unresolved</th>
                      <th className="py-2 font-medium">Lean</th>
                    </tr>
                  </thead>
                  <tbody>
                    {LANGS.map((l) => {
                      const s = b.langs[l];
                      if (!s) return null;
                      return (
                        <tr key={l} className="border-b">
                          <th className="py-2 pr-4 text-left font-normal">{LANG_NAME[l]}</th>
                          <td className="py-2 pr-4 text-right">{num(s.arts)}</td>
                          <td className="py-2 pr-4 text-right">{num(s.cites)}</td>
                          <td className="py-2 pr-4 text-right">{num(s.links)}</td>
                          <td className="py-2 pr-4 text-right">
                            {s.cf + s.lf > 0 ? (
                              <span className="font-semibold text-destructive">
                                {num(s.cf + s.lf)}
                              </span>
                            ) : (
                              "0"
                            )}
                          </td>
                          <td className="py-2">
                            <a className="underline decoration-1" href={shardUrl(s.shard)}>
                              {s.def} in {s.shard}.lean
                            </a>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {shared.meta.fromCi && (
                <p>
                  <Proved ok={shared.meta.verification.ok}>
                    {shared.meta.verification.ok
                      ? "all theorems checked by the Lean kernel in this build"
                      : "the last build failed"}
                  </Proved>
                </p>
              )}
            </Section>
          )}
          {text.data && stat && stat.cf + stat.lf > 0 && (
            <Section
              title={`Unresolved references in the ${LANG_NAME[lang]} version`}
              count={stat.cf + stat.lf}
              hint="A lead, not a verdict: a citation found by pattern can belong to another act named elsewhere in the sentence."
            >
              <ul className="flex flex-col gap-3">
                {text.data.citeFaults.map(([site, target, cls, ctx], i) => {
                  const [c, ...rest] = site.split(":");
                  const from = arts.find((a) => a[0] === c && a[1] === rest.join(":"));
                  return (
                    <li key={`c${i}`} className="rounded-lg border p-4">
                      <p className="font-medium">
                        {from ? (
                          <a
                            className="underline decoration-1"
                            href={artHref(id, artKey(from[0], from[1]))}
                          >
                            {artName(from)}
                          </a>
                        ) : (
                          site
                        )}{" "}
                        cites article {target}, which this instrument does not have
                      </p>
                      {ctx && (
                        <p className="statute mt-1 text-[0.9375rem]">…{ctx.replaceAll("‡", "")}…</p>
                      )}
                      <p className="mt-1 text-sm text-muted-foreground">
                        {cls.replaceAll("-", ", ")}
                      </p>
                    </li>
                  );
                })}
                {text.data.linkFaults.map(([site, target], i) => (
                  <li key={`l${i}`} className="rounded-lg border p-4">
                    <p className="font-medium">
                      A link at{" "}
                      {site.includes(":") ? `article ${site.split(":")[1]}` : contextName(site)}{" "}
                      points to an object Fedlex does not hold
                    </p>
                    <p className="mt-1 text-sm">
                      <PubLink target={target} lang={lang} />
                    </p>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {b && b.divergences.length > 0 && (
            <Section
              title="Differences between the language versions"
              count={b.divergences.length}
              hint="Structure only: an article or a link target present in one or two versions but not all three."
            >
              <More
                items={b.divergences}
                step={20}
                wrap={(c) => <ul className="text-sm">{c}</ul>}
                render={([kind, detail], i) => (
                  <li key={i} className="border-b py-1.5">
                    {kind.startsWith("article")
                      ? "Article"
                      : kind.startsWith("link")
                        ? "Link target"
                        : kind}{" "}
                    <span className="font-medium">{detail}</span>{" "}
                    <span className="text-muted-foreground">
                      {kind.includes("OnlyIn_")
                        ? `only in ${kind.split("OnlyIn_")[1]?.replaceAll("+", " and ")}`
                        : ""}
                    </span>
                  </li>
                )}
              />
            </Section>
          )}
        </TabsContent>
      </Tabs>
    </>
  );
}
