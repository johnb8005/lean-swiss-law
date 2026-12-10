import { useMemo } from "react";
import { Failed, Loading, Official, PubLink, Section, Sr } from "@/components/cards";
import { More } from "@/components/more";
import { Input, Select } from "@/components/ui/input";
import { artKey, fedlex, slug, title, useJson } from "@/lib/data";
import { go, href, type Route } from "@/lib/router";
import { LANG_NAME, type Fault, type Lang } from "@/lib/types";
import { num } from "@/lib/utils";
import type { Shared } from "./instrument";

const CLASSES: [string, string][] = [
  ["domestic-withinRange", "Domestic law, number within the act's range (start here)"],
  ["domestic-beyondRange", "Domestic law, number beyond the act's last article"],
  ["international-withinRange", "Treaties, number within range"],
  ["international-beyondRange", "Treaties, number beyond range"],
];

export function Findings({ route, shared }: { route: Route; shared: Shared }) {
  const faults = useJson<Fault[]>("faults.json");
  const kind = route.query.get("kind") ?? "link";
  const cls = route.query.get("class") ?? "domestic-withinRange";
  const l = route.query.get("lang") ?? "";
  const q = route.query.get("q") ?? "";
  const set = (patch: Record<string, string>) =>
    go("findings", { kind, class: cls, lang: l, q, ...patch });

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (faults.data ?? []).filter((f) => {
      if (f.k !== kind) return false;
      if (kind === "cite" && cls && f.c !== cls) return false;
      if (l && f.l !== l) return false;
      if (!needle) return true;
      const r = shared.index.get(f.e);
      return (
        (r?.s ?? "").startsWith(needle) ||
        f.t.toLowerCase().includes(needle) ||
        f.x.toLowerCase().includes(needle) ||
        title(r?.t, f.l).toLowerCase().includes(needle)
      );
    });
  }, [faults.data, kind, cls, l, q, shared.index]);

  const t = shared.meta.counts.totals;
  return (
    <>
      <section className="flex flex-col gap-4">
        <h1 className="text-3xl font-semibold tracking-tight [font-stretch:85%]">
          References that resolve to nothing
        </h1>
        <p className="max-w-[68ch] text-muted-foreground">
          Lean proved each of these for the text as extracted. Dead links come from official markup
          and are reliable. Missing-article citations are found by pattern, so many are citations of
          another act that the pattern misread. Read each one as a lead.
        </p>
        <div className="flex gap-6 border-b text-sm font-medium">
          {(
            [
              ["link", `Dead links (${num(t.linkFaults)})`],
              ["cite", `Citations of a missing article (${num(t.citeFaults)})`],
            ] as const
          ).map(([k, label]) => (
            <a
              key={k}
              href={href("findings", { kind: k })}
              aria-current={kind === k ? "page" : undefined}
              className="-mb-px border-b-2 border-transparent pb-2 text-muted-foreground aria-[current=page]:border-foreground aria-[current=page]:text-foreground"
            >
              {label}
            </a>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {kind === "cite" && (
            <Select value={cls} onChange={(e) => set({ class: e.target.value })} aria-label="Class">
              {CLASSES.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
              <option value="">All classes</option>
            </Select>
          )}
          <Select
            value={l}
            onChange={(e) => set({ lang: e.target.value })}
            aria-label="Language version"
          >
            <option value="">All languages</option>
            {(["de", "fr", "it"] as const).map((x) => (
              <option key={x} value={x}>
                {LANG_NAME[x]}
              </option>
            ))}
          </Select>
          <Input
            className="max-w-xs"
            defaultValue={q}
            key={q}
            placeholder="SR number or words"
            aria-label="Filter findings"
            onKeyDown={(e) => {
              if (e.key === "Enter") set({ q: e.currentTarget.value });
            }}
          />
        </div>
      </section>

      {faults.error && <Failed what="the findings" error={faults.error} />}
      {!faults.data && !faults.error && <Loading what="findings" />}
      {faults.data && (
        <Section title="Findings" count={list.length}>
          {list.length === 0 && (
            <p className="text-muted-foreground">Nothing matches these filters.</p>
          )}
          <More
            key={`${kind}|${cls}|${l}|${q}`}
            items={list}
            step={25}
            wrap={(c) => <ul className="flex flex-col gap-3">{c}</ul>}
            render={(f, i) => {
              const r = shared.index.get(f.e);
              const inArticle = f.s.includes(":");
              const [ctx = "", label = ""] = inArticle
                ? [f.s.slice(0, f.s.indexOf(":")), f.s.slice(f.s.indexOf(":") + 1)]
                : [];
              return (
                <li key={i} className="flex flex-col gap-2 rounded-lg border p-4">
                  <div className="flex flex-wrap items-baseline gap-x-3">
                    <Sr value={r?.s ?? ""} className="text-lg" />
                    <a
                      className="font-medium leading-snug hover:underline"
                      href={href(`i/${slug(f.e)}`)}
                    >
                      {title(r?.t, f.l as Lang)}
                    </a>
                  </div>
                  {f.k === "cite" ? (
                    <>
                      <p>
                        Article {label} cites{" "}
                        <span className="font-semibold text-destructive">article {f.t}</span>, which
                        the {LANG_NAME[f.l]} version does not have.
                      </p>
                      {f.x && (
                        <p className="statute text-[0.9375rem]">…{f.x.replaceAll("‡", "")}…</p>
                      )}
                    </>
                  ) : (
                    <p className="flex flex-wrap items-center gap-2">
                      A footnote link in the {LANG_NAME[f.l]} version
                      {inArticle ? ` at article ${label}` : ""} points to
                      <PubLink target={f.t} lang={f.l} />
                      which Fedlex does not hold.
                    </p>
                  )}
                  <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    {inArticle && (
                      <a
                        className="font-medium underline decoration-1"
                        href={href(`i/${slug(f.e)}/a/${artKey(ctx, label)}`)}
                      >
                        Explore the citing article
                      </a>
                    )}
                    <Official url={fedlex(f.e, f.l)} />
                  </p>
                </li>
              );
            }}
          />
        </Section>
      )}
    </>
  );
}
