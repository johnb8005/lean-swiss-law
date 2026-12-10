import { useMemo, useState } from "react";
import { Proved, Section, Sr } from "@/components/cards";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { REPO, slug, taxLabel, title } from "@/lib/data";
import { go, href, useLang } from "@/lib/router";
import type { Meta, Row, Taxonomy } from "@/lib/types";
import { num } from "@/lib/utils";

const KNOWN = ["101", "210", "220", "311.0", "0.101"];

export function Overview({ meta, rows, tax }: { meta: Meta; rows: Row[]; tax: Taxonomy }) {
  const { lang } = useLang();
  const [q, setQ] = useState("");
  const v = meta.verification;
  const t = meta.counts.totals;
  const chapters = useMemo(() => {
    const top = Object.entries(tax).filter(([, n]) => !n.p && n.n > 0);
    const key = (sr: string) =>
      sr
        .split(".")
        .map((p) => p.padStart(4, "0"))
        .join(".");
    top.sort((a, b) => key(a[1].sr).localeCompare(key(b[1].sr)));
    return {
      domestic: top.filter(([, n]) => !n.sr.startsWith("0.")),
      international: top.filter(([, n]) => n.sr.startsWith("0.")),
    };
  }, [tax]);
  const known = KNOWN.map((s) => rows.find((r) => r.s === s)).filter((r): r is Row => !!r);
  const chapterNo = (sr: string) => (sr.startsWith("0.") ? sr.slice(0, 3) : sr.slice(0, 1));

  return (
    <>
      <section className="flex flex-col gap-5">
        <h1 className="max-w-[22ch] text-4xl font-semibold leading-[1.05] tracking-tight [font-stretch:85%] sm:text-5xl">
          Swiss federal law as a graph you can check
        </h1>
        <p className="max-w-[62ch] text-lg text-muted-foreground">
          Every act, ordinance and treaty in force, with its articles and what they refer to. The
          Lean proof checker confirmed which references resolve and which point nowhere.
        </p>
        <form
          className="flex max-w-xl gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            go("browse", { q });
          }}
        >
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="SR number, title or abbreviation, e.g. 220 or StGB"
            aria-label="Find an instrument"
          />
          <Button type="submit">Search</Button>
        </form>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
          {meta.fromCi ? (
            <Proved ok={v.ok}>
              {num(v.pass)} of {num(v.shards)} Lean files pass
            </Proved>
          ) : (
            <Badge variant="outline">Local build, verified in CI</Badge>
          )}
          <span>
            {num(v.theorems)} theorems over {num(t.cites! + t.links!)} references.{" "}
            {meta.run ? (
              <a className="underline" href={`${REPO}/actions/runs/${meta.run}`}>
                See this verification run
              </a>
            ) : (
              <a className="underline" href={`${REPO}/actions`}>
                See the verification runs
              </a>
            )}
          </span>
        </p>
      </section>

      <Section
        title="The systematic plan"
        hint="The Classified Compilation files every instrument under a decimal number. Start from a chapter."
      >
        <div className="grid gap-x-10 gap-y-6 md:grid-cols-2">
          {(
            [
              ["Domestic law", chapters.domestic],
              ["International law", chapters.international],
            ] as const
          ).map(([name, list]) => (
            <div key={name}>
              <h3 className="border-b pb-1 text-sm font-medium text-muted-foreground">{name}</h3>
              <ul>
                {list.map(([id, n]) => (
                  <li key={id} className="border-b">
                    <a
                      href={href("browse", { x: id })}
                      className="grid grid-cols-[3.25rem_1fr_auto] items-baseline gap-2 py-2 hover:bg-accent"
                    >
                      <Sr value={chapterNo(n.sr)} className="text-2xl" />
                      <span className="font-medium leading-snug">{taxLabel(tax, id, lang)}</span>
                      <span className="text-sm tabular-nums text-muted-foreground">{num(n.n)}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Where people usually start">
        <ul className="flex flex-col">
          {known.map((r) => (
            <li key={r.e} className="border-b first:border-t">
              <a
                href={href(`i/${slug(r.e)}`)}
                className="grid grid-cols-[4.5rem_1fr] items-baseline gap-2 py-2 hover:bg-accent sm:grid-cols-[4.5rem_5rem_1fr]"
              >
                <Sr value={r.s} className="text-lg" />
                <span className="hidden text-sm font-medium sm:block">{r.a[lang]}</span>
                <span className="leading-snug">{title(r.t, lang)}</span>
              </a>
            </li>
          ))}
        </ul>
      </Section>

      <Section
        title="What was checked"
        hint={`Consolidation in force on ${meta.counts.asOf.replace(/(\d{4})(\d\d)(\d\d)/, "$1-$2-$3")}. A fault is a reference that resolves to nothing; most citation faults are not drafting errors.`}
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[30rem] text-sm tabular-nums">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="py-2 pr-4 font-medium"></th>
                <th className="py-2 pr-4 text-right font-medium">German</th>
                <th className="py-2 pr-4 text-right font-medium">French</th>
                <th className="py-2 pr-4 text-right font-medium">Italian</th>
                <th className="py-2 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ["Instruments", "instruments", false],
                  ["Articles", "articles", false],
                  ["Article citations", "cites", false],
                  ["Links to official publications", "links", false],
                  ["Dead links", "linkFaults", true],
                  ["Citations of a missing article", "citeFaults", true],
                  ["of those, domestic and within range", "citeFaults_domestic-withinRange", true],
                ] as const
              ).map(([label, key, fault]) => (
                <tr key={key} className="border-b">
                  <th className="py-2 pr-4 text-left font-normal">
                    {fault ? (
                      <a className="underline decoration-1" href={href("findings")}>
                        {label}
                      </a>
                    ) : (
                      label
                    )}
                  </th>
                  {(["de", "fr", "it", "totals"] as const).map((l) => (
                    <td key={l} className="py-2 pr-4 text-right last:pr-0 last:font-semibold">
                      {num(meta.counts[l][key] ?? 0)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  );
}
