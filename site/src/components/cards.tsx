import { ArrowUpRight, Check, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { artKey, fedlex, pubLabel, slug, title } from "@/lib/data";
import { href } from "@/lib/router";
import type { Art, Lang, Meta, Row, Titles } from "@/lib/types";
import { cn, num } from "@/lib/utils";

/** A link to the official source. Every card that shows law carries one. */
export function Official({ url, children }: { url: string; children?: ReactNode }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 font-medium underline decoration-1 hover:no-underline"
    >
      {children ?? "Official text on Fedlex"}
      <ArrowUpRight className="size-3.5" aria-hidden />
    </a>
  );
}

export function typeLabel(meta: Meta | undefined, id: string, lang: Lang) {
  const t = meta?.types[id];
  return t?.[lang] ?? t?.en ?? "";
}

export function Sr({ value, className }: { value: string; className?: string }) {
  return <span className={cn("sr", className)}>{value || "–"}</span>;
}

export function InstrumentCard({
  row,
  lang,
  meta,
  note,
}: {
  row: Row;
  lang: Lang;
  meta?: Meta;
  note?: ReactNode;
}) {
  const arts = row.n[lang === "de" ? 0 : lang === "fr" ? 1 : 2];
  return (
    <Card>
      <CardContent className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <Sr value={row.s} className="text-lg" />
          {row.a[lang] && <span className="text-sm font-medium">{row.a[lang]}</span>}
          <span className="text-sm text-muted-foreground">{typeLabel(meta, row.y, lang)}</span>
        </div>
        <a href={href(`i/${slug(row.e)}`)} className="font-medium leading-snug hover:underline">
          {title(row.t, lang)}
        </a>
        <p className="text-sm text-muted-foreground">
          {num(arts)} articles, cites {num(row.o)} instruments, cited by {num(row.i)}
          {note ? <> {note}</> : null}
        </p>
      </CardContent>
      <CardFooter>
        <a
          href={href(`i/${slug(row.e)}`)}
          className="font-medium underline decoration-1 hover:no-underline"
        >
          Explore connections
        </a>
        <Official url={fedlex(row.e, lang)} />
        {row.q > 0 && (
          <Badge variant="fault" className="ml-auto">
            <TriangleAlert className="size-3" aria-hidden />
            {num(row.q)} unresolved
          </Badge>
        )}
      </CardFooter>
    </Card>
  );
}

/** An instrument that is cited but no longer in force, or not in the data. */
export function ExternalInstrumentCard({
  eli,
  titles,
  status,
  lang,
  count,
}: {
  eli: string;
  titles?: Titles;
  status?: string;
  lang: Lang;
  count?: number;
}) {
  return (
    <Card className="border-dashed">
      <CardContent className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <span className="text-sm text-muted-foreground">
            {status === "3" ? "No longer in force" : "Not among the instruments in force"}
          </span>
        </div>
        <p className="font-medium leading-snug">{title(titles, lang) || pubLabel(eli)}</p>
        {count ? <p className="text-sm text-muted-foreground">{num(count)} links</p> : null}
      </CardContent>
      <CardFooter>
        <Official url={fedlex(eli, lang)} />
      </CardFooter>
    </Card>
  );
}

export function artName(a: Art) {
  return a[3] || `Art. ${a[1]}`;
}

export function ArticleCard({
  eli,
  lang,
  art,
  outCount,
  inCount,
  fault,
  emphasis,
  instrument,
}: {
  eli: string;
  lang: Lang;
  art: Art;
  outCount?: number;
  inCount?: number;
  fault?: boolean;
  emphasis?: boolean;
  instrument?: ReactNode;
}) {
  const [ctx, label, id, , preview, nAbs] = art;
  const to = href(`i/${slug(eli)}/a/${artKey(ctx, label)}`);
  return (
    <Card className={cn(emphasis && "border-foreground")}>
      <CardContent className="flex flex-col gap-2">
        {instrument && <div className="text-sm text-muted-foreground">{instrument}</div>}
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          {emphasis ? (
            <h1 className="text-xl font-semibold leading-snug">{artName(art)}</h1>
          ) : (
            <a href={to} className="font-semibold leading-snug hover:underline">
              {artName(art)}
            </a>
          )}
          {ctx !== "body" && <Badge variant="outline">{contextName(ctx)}</Badge>}
        </div>
        {preview ? (
          <p
            className={cn(
              "statute",
              emphasis ? "text-[1.0625rem]" : "text-[0.9375rem] line-clamp-4",
            )}
          >
            {preview}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">No text captured for this article.</p>
        )}
        {(outCount != null || inCount != null || nAbs > 0) && (
          <p className="text-sm text-muted-foreground">
            {[
              nAbs > 0 ? `${nAbs} paragraphs` : "",
              outCount ? `cites ${outCount}` : "",
              inCount ? `cited by ${inCount}` : "",
            ]
              .filter(Boolean)
              .join(", ")}
          </p>
        )}
      </CardContent>
      <CardFooter>
        {!emphasis && (
          <a href={to} className="font-medium underline decoration-1 hover:no-underline">
            Explore connections
          </a>
        )}
        <Official url={fedlex(eli, lang, id || undefined)}>
          {emphasis ? "Read the full article on Fedlex" : "Official text on Fedlex"}
        </Official>
        {fault && (
          <Badge variant="fault" className="ml-auto">
            <TriangleAlert className="size-3" aria-hidden />
            unresolved reference
          </Badge>
        )}
      </CardFooter>
    </Card>
  );
}

export function contextName(ctx: string) {
  if (ctx === "body") return "Main text";
  const top = ctx.split("/")[0] ?? ctx;
  const n = top.match(/\d+/)?.[0];
  if (top.startsWith("annex")) return `Annex${n ? ` ${n}` : ""}`;
  if (top.startsWith("disp")) return `Final provisions${n ? ` ${n}` : ""}`;
  if (top.startsWith("proto")) return `Protocol${n ? ` ${n}` : ""}`;
  if (top.startsWith("decl")) return `Declaration${n ? ` ${n}` : ""}`;
  return top.replaceAll("_", " ");
}

export function PubLink({ target, lang }: { target: string; lang: Lang }) {
  return (
    <a
      href={fedlex(target, lang)}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 rounded-sm border px-2 py-1 text-sm hover:bg-accent"
    >
      {pubLabel(target)}
      <ArrowUpRight className="size-3" aria-hidden />
    </a>
  );
}

export function Proved({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <Badge variant={ok ? "proved" : "fault"}>
      {ok ? (
        <Check className="size-3" aria-hidden />
      ) : (
        <TriangleAlert className="size-3" aria-hidden />
      )}
      {children}
    </Badge>
  );
}

export function Section({
  title: heading,
  count,
  children,
  hint,
}: {
  title: string;
  count?: number;
  children: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="text-lg font-semibold">
          {heading}
          {count != null && (
            <span className="ml-2 font-normal text-muted-foreground">{num(count)}</span>
          )}
        </h2>
        {hint && <p className="max-w-[70ch] text-sm text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

export function Grid({ children }: { children: ReactNode }) {
  return <div className="grid gap-3 md:grid-cols-2">{children}</div>;
}

export function Loading({ what }: { what: string }) {
  return <p className="py-8 text-muted-foreground">Loading {what}…</p>;
}
export function Failed({ what, error }: { what: string; error: string }) {
  return (
    <p className="py-8">
      Could not load {what}. Reload the page to try again.{" "}
      <span className="text-muted-foreground">({error})</span>
    </p>
  );
}
