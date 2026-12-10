import { useMemo } from "react";
import { InstrumentCard, Section, Sr, typeLabel } from "@/components/cards";
import { More } from "@/components/more";
import { Input, Select } from "@/components/ui/input";
import { taxLabel, taxPath, title } from "@/lib/data";
import { go, href, useLang, type Route } from "@/lib/router";
import type { Meta, Row, Taxonomy } from "@/lib/types";
import { num } from "@/lib/utils";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export function Browse({
  route,
  meta,
  rows,
  tax,
}: {
  route: Route;
  meta: Meta;
  rows: Row[];
  tax: Taxonomy;
}) {
  const { lang } = useLang();
  const x = route.query.get("x") ?? "";
  const q = route.query.get("q") ?? "";
  const y = route.query.get("y") ?? "";
  const only = route.query.get("only") ?? "";
  const set = (patch: Record<string, string>) => go("browse", { x, q, y, only, ...patch });

  const under = useMemo(() => {
    if (!x) return null;
    const ok = new Set<string>([x]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const [id, n] of Object.entries(tax)) {
        if (!ok.has(id) && ok.has(n.p)) {
          ok.add(id);
          grew = true;
        }
      }
    }
    return ok;
  }, [x, tax]);

  const children = useMemo(
    () =>
      Object.entries(tax)
        .filter(([, n]) => n.p === x && n.n > 0)
        .sort((a, b) => a[1].sr.localeCompare(b[1].sr, undefined, { numeric: true })),
    [x, tax],
  );

  const results = useMemo(() => {
    const needle = fold(q.trim());
    return rows.filter((r) => {
      if (under && !under.has(r.x)) return false;
      if (y && r.y !== y) return false;
      if (only === "faults" && r.q === 0) return false;
      if (!needle) return true;
      if (r.s.startsWith(needle)) return true;
      return (
        fold(title(r.t, lang)).includes(needle) ||
        fold(r.a[lang]).includes(needle) ||
        fold(r.a.de).includes(needle)
      );
    });
  }, [rows, under, y, q, only, lang]);

  const types = useMemo(() => {
    const c = new Map<string, number>();
    for (const r of rows) c.set(r.y, (c.get(r.y) ?? 0) + 1);
    return [...c.entries()].sort((a, b) => b[1] - a[1]);
  }, [rows]);
  const path = taxPath(tax, x);

  return (
    <>
      <section className="flex flex-col gap-4">
        <nav aria-label="Place in the systematic plan" className="flex flex-wrap gap-x-2 text-sm">
          <a className="underline decoration-1" href={href("browse", { q, y })}>
            All instruments
          </a>
          {path.map((id) => (
            <span key={id} className="flex gap-2">
              <span aria-hidden className="text-muted-foreground">
                /
              </span>
              <a className="underline decoration-1" href={href("browse", { x: id, q, y })}>
                {taxLabel(tax, id, lang)}
              </a>
            </span>
          ))}
        </nav>
        <h1 className="text-3xl font-semibold tracking-tight [font-stretch:85%]">
          {x ? taxLabel(tax, x, lang) : "Browse the compilation"}
        </h1>
        <div className="flex flex-wrap gap-2">
          <Input
            className="max-w-md"
            defaultValue={q}
            key={q}
            placeholder="SR number, title or abbreviation"
            aria-label="Filter instruments"
            onKeyDown={(e) => {
              if (e.key === "Enter") set({ q: e.currentTarget.value });
            }}
            onBlur={(e) => {
              if (e.currentTarget.value !== q) set({ q: e.currentTarget.value });
            }}
          />
          <Select
            value={y}
            onChange={(e) => set({ y: e.target.value })}
            aria-label="Instrument type"
          >
            <option value="">All types</option>
            {types.map(([id, n]) => (
              <option key={id} value={id}>
                {typeLabel(meta, id, lang) || id} ({n})
              </option>
            ))}
          </Select>
          <Select value={only} onChange={(e) => set({ only: e.target.value })} aria-label="Show">
            <option value="">All instruments</option>
            <option value="faults">With unresolved references</option>
          </Select>
        </div>
      </section>

      {children.length > 0 && !q && (
        <Section title="Headings below this one">
          <ul className="grid gap-x-10 md:grid-cols-2">
            {children.map(([id, n]) => (
              <li key={id} className="border-b">
                <a
                  href={href("browse", { x: id, y })}
                  className="grid grid-cols-[5.5rem_1fr_auto] items-baseline gap-2 py-2 hover:bg-accent"
                >
                  <Sr value={n.sr} className="truncate text-sm text-muted-foreground" />
                  <span className="leading-snug">{taxLabel(tax, id, lang)}</span>
                  <span className="text-sm tabular-nums text-muted-foreground">{num(n.n)}</span>
                </a>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="Instruments" count={results.length}>
        {results.length === 0 ? (
          <p className="text-muted-foreground">
            Nothing matches. Try an SR number such as 220, or{" "}
            <a className="underline" href={href("browse")}>
              clear the filters
            </a>
            .
          </p>
        ) : (
          <More
            key={`${x}|${q}|${y}|${only}`}
            items={results}
            step={20}
            wrap={(c) => <div className="grid gap-3 md:grid-cols-2">{c}</div>}
            render={(r) => <InstrumentCard key={r.e} row={r} lang={lang} meta={meta} />}
          />
        )}
      </Section>
    </>
  );
}
