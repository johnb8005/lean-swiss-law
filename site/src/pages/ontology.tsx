import { Failed, Loading, Section } from "@/components/cards";
import { REPO, useJson } from "@/lib/data";
import { href } from "@/lib/router";
import type { OntClass, Ontology } from "@/lib/types";
import { cn, num } from "@/lib/utils";

const GROUPS: [string, string][] = [
  ["law", "The law"],
  ["classification", "How it is classified"],
  ["sources", "Where it was published"],
  ["references", "What points at what"],
  ["verification", "What was proved"],
];

/** Where the instances of a class can be browsed in this site. */
const BROWSE: Record<string, [string, string]> = {
  Instrument: [href("browse"), "Browse all instruments"],
  Expression: [href("i/cc-1999-404"), "See the three versions of the Federal Constitution"],
  Article: [href("i/cc-27-317_321_377"), "See the articles of the Code of Obligations"],
  Context: [href("i/cc-27-317_321_377"), "See an act with final provisions"],
  TaxonomyEntry: [href(""), "Open the systematic plan"],
  InstrumentType: [href("browse", { y: "21" }), "Browse the federal acts"],
  Publication: [href("i/cc-1999-404"), "See the publications behind the Constitution"],
  OfficialCompilationEntry: [href("i/cc-1999-404"), "See the publications behind the Constitution"],
  FederalGazetteEntry: [href("i/cc-1999-404"), "See the publications behind the Constitution"],
  ArticleCitation: [href("i/cc-27-317_321_377/a/body%3A622"), "See an article and what it cites"],
  Link: [href("i/cc-2017-762"), "See an act and what it links to"],
  Reference: [href("i/cc-27-317_321_377/a/body%3A622"), "See an article and what it cites"],
  Fault: [href("findings"), "Open the findings"],
  MissingArticleFault: [href("findings", { kind: "cite" }), "Open the missing-article citations"],
  DeadLinkFault: [href("findings", { kind: "link" }), "Open the dead links"],
  Theorem: [`${REPO}/tree/main/Gen`, "Read the theorems on GitHub"],
  Shard: [`${REPO}/tree/main/Gen`, "Open the shards on GitHub"],
};

// Hand-placed: the core chain runs left to right, everything else hangs off it.
const POS: Record<string, [number, number]> = {
  TaxonomyEntry: [90, 40],
  InstrumentType: [90, 150],
  Instrument: [340, 95],
  Expression: [590, 95],
  Article: [840, 95],
  Publication: [340, 215],
  Theorem: [590, 215],
  Fault: [840, 215],
};
const EDGES: [string, string, string, number?][] = [
  ["Instrument", "TaxonomyEntry", "classified by"],
  ["Instrument", "InstrumentType", "type"],
  ["Instrument", "Expression", "has version"],
  ["Expression", "Article", "has article"],
  ["Instrument", "Publication", "amendment source"],
  ["Expression", "Theorem", "proved by"],
  ["Expression", "Fault", "has fault"],
];

function Diagram({ o, selected }: { o: Ontology; selected?: string }) {
  const W = 930;
  const H = 260;
  const box = (id: string) => {
    const [x, y] = POS[id]!;
    const c = o.classes.find((k) => k.id === id);
    const on = selected === id;
    return (
      <a key={id} href={href(`ontology/${id}`)}>
        <rect
          x={x - 78}
          y={y - 22}
          width={156}
          height={44}
          rx={6}
          className={cn(on ? "fill-foreground" : "fill-card", "stroke-foreground")}
          strokeWidth={on ? 2 : 1}
        />
        <text
          x={x}
          y={y - 2}
          textAnchor="middle"
          fontSize="13"
          fontWeight="600"
          className={on ? "fill-background" : "fill-foreground"}
        >
          {c?.label}
        </text>
        <text
          x={x}
          y={y + 14}
          textAnchor="middle"
          fontSize="11"
          className={on ? "fill-background" : "fill-muted-foreground"}
        >
          {num(c?.count)}
        </text>
      </a>
    );
  };
  return (
    <figure className="overflow-x-auto rounded-lg border">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="min-w-[720px]"
        role="img"
        aria-label="The main classes and how they relate"
      >
        <defs>
          <marker
            id="arrow"
            viewBox="0 0 8 8"
            refX="7"
            refY="4"
            markerWidth="7"
            markerHeight="7"
            orient="auto"
          >
            <path d="M0 0 L8 4 L0 8 z" className="fill-muted-foreground" />
          </marker>
        </defs>
        {EDGES.map(([a, b, label]) => {
          const [x1, y1] = POS[a]!;
          const [x2, y2] = POS[b]!;
          const dx = x2 - x1;
          const dy = y2 - y1;
          const horizontal = Math.abs(dx) > Math.abs(dy) * 1.2;
          const sx = horizontal ? x1 + Math.sign(dx) * 78 : x1 + Math.sign(dx) * 30;
          const sy = horizontal ? y1 + Math.sign(dy) * 8 : y1 + Math.sign(dy) * 22;
          const ex = horizontal ? x2 - Math.sign(dx) * 80 : x2 - Math.sign(dx) * 30;
          const ey = horizontal ? y2 - Math.sign(dy) * 8 : y2 - Math.sign(dy) * 24;
          return (
            <g key={a + b}>
              <line
                x1={sx}
                y1={sy}
                x2={ex}
                y2={ey}
                className="stroke-muted-foreground"
                markerEnd="url(#arrow)"
              />
              <text
                x={(sx + ex) / 2}
                y={(sy + ey) / 2 - 5}
                textAnchor="middle"
                fontSize="11"
                className="fill-muted-foreground"
              >
                {label}
              </text>
            </g>
          );
        })}
        <path
          d="M 840 73 C 840 30, 910 30, 890 78"
          fill="none"
          className="stroke-muted-foreground"
          markerEnd="url(#arrow)"
        />
        <text x={872} y={28} textAnchor="middle" fontSize="11" className="fill-muted-foreground">
          cites article
        </text>
        <path
          d="M 340 73 C 340 30, 410 30, 390 78"
          fill="none"
          className="stroke-muted-foreground"
          markerEnd="url(#arrow)"
        />
        <text x={372} y={28} textAnchor="middle" fontSize="11" className="fill-muted-foreground">
          cites
        </text>
        {Object.keys(POS).map(box)}
      </svg>
    </figure>
  );
}

function ClassDetail({ o, c }: { o: Ontology; c: OntClass }) {
  const out = o.properties.filter((p) => p.domain === c.id);
  const inc = o.properties.filter((p) => p.range.split(" or ").includes(c.id));
  const subs = o.classes.filter((k) => k.subClassOf === c.id);
  const browse = BROWSE[c.id];
  const cls = (id: string) =>
    o.classes.some((k) => k.id === id) ? (
      <a className="underline decoration-1" href={href(`ontology/${id}`)}>
        {o.classes.find((k) => k.id === id)!.label}
      </a>
    ) : (
      <span className="text-muted-foreground">{id}</span>
    );
  return (
    <section className="flex flex-col gap-4 rounded-lg border border-foreground p-4 sm:p-6">
      <div className="flex flex-wrap items-baseline gap-x-4">
        <h2 className="text-2xl font-semibold">{c.label}</h2>
        <code className="text-sm text-muted-foreground">
          {o.prefix}:{c.id}
        </code>
        {c.count != null && (
          <span className="ml-auto tabular-nums">{num(c.count)} in the data</span>
        )}
      </div>
      <p className="max-w-[68ch]">{c.comment}</p>
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
        {c.subClassOf && (
          <>
            <dt className="text-muted-foreground">A kind of</dt>
            <dd>{cls(c.subClassOf)}</dd>
          </>
        )}
        {subs.length > 0 && (
          <>
            <dt className="text-muted-foreground">Kinds</dt>
            <dd className="flex flex-wrap gap-x-3">
              {subs.map((s) => (
                <span key={s.id}>{cls(s.id)}</span>
              ))}
            </dd>
          </>
        )}
        {c.sameAs && (
          <>
            <dt className="text-muted-foreground">Corresponds to</dt>
            <dd>{c.sameAs.join(", ")}</dd>
          </>
        )}
      </dl>
      {(out.length > 0 || inc.length > 0) && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[30rem] text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="py-2 pr-4 font-medium">From</th>
                <th className="py-2 pr-4 font-medium">Relation</th>
                <th className="py-2 pr-4 font-medium">To</th>
                <th className="py-2 text-right font-medium">In the data</th>
              </tr>
            </thead>
            <tbody>
              {[...out, ...inc.filter((p) => p.domain !== c.id)].map((p) => (
                <tr key={p.id} className="border-b align-baseline">
                  <td className="py-2 pr-4">{cls(p.domain)}</td>
                  <td className="py-2 pr-4">
                    <span className="font-medium">{p.label}</span>
                    {p.comment && <span className="block text-muted-foreground">{p.comment}</span>}
                  </td>
                  <td className="py-2 pr-4">
                    {p.range.split(" or ").map((r, i) => (
                      <span key={r}>
                        {i > 0 && " or "}
                        {cls(r)}
                      </span>
                    ))}
                  </td>
                  <td className="py-2 text-right tabular-nums">{num(p.count)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {browse && (
        <p>
          <a className="font-medium underline decoration-1" href={browse[0]}>
            {browse[1]}
          </a>
        </p>
      )}
    </section>
  );
}

export function OntologyPage({ selected }: { selected?: string }) {
  const { data: o, error } = useJson<Ontology>("ontology.json");
  if (error) return <Failed what="the ontology" error={error} />;
  if (!o) return <Loading what="the ontology" />;
  const current = o.classes.find((c) => c.id === selected);
  return (
    <>
      <section className="flex flex-col gap-4">
        <h1 className="text-3xl font-semibold tracking-tight [font-stretch:85%]">The ontology</h1>
        <p className="max-w-[68ch] text-muted-foreground">
          The kinds of things in this data and how they connect. Pick a kind to see its relations,
          then follow the link to browse the real instruments and articles. The terms line up with
          ELI and with JOLux, the vocabulary Fedlex itself uses.
        </p>
        <Diagram o={o} selected={selected} />
      </section>

      {current && <ClassDetail o={o} c={current} />}

      <div className="grid gap-x-10 gap-y-8 md:grid-cols-2">
        {GROUPS.map(([g, name]) => (
          <Section key={g} title={name}>
            <ul>
              {o.classes
                .filter((c) => c.group === g)
                .map((c) => (
                  <li key={c.id} className="border-b first:border-t">
                    <a
                      href={href(`ontology/${c.id}`)}
                      aria-current={selected === c.id ? "true" : undefined}
                      className={cn(
                        "grid grid-cols-[1fr_auto] items-baseline gap-3 py-2 hover:bg-accent aria-[current=true]:font-semibold",
                        c.subClassOf && "pl-5",
                      )}
                    >
                      <span>{c.label}</span>
                      <span className="text-sm tabular-nums text-muted-foreground">
                        {num(c.count)}
                      </span>
                    </a>
                  </li>
                ))}
            </ul>
          </Section>
        ))}
        <Section title="Take the data with you">
          <ul className="text-sm">
            <li className="border-b border-t py-2">
              <a className="font-medium underline decoration-1" href="./data/chlaw.ttl">
                chlaw.ttl
              </a>{" "}
              the vocabulary as OWL, in Turtle
            </li>
            <li className="border-b py-2">
              <a className="font-medium underline decoration-1" href="./data/chlaw.nt">
                chlaw.nt
              </a>{" "}
              every instrument, its classification and its citations as N-Triples (22 MB)
            </li>
            <li className="border-b py-2">
              <a className="font-medium underline decoration-1" href="./data/instruments.json">
                instruments.json
              </a>{" "}
              the instrument list this site uses
            </li>
          </ul>
        </Section>
      </div>
    </>
  );
}
