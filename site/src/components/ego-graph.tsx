import { href } from "@/lib/router";

export interface EgoNode {
  label: string;
  to?: string;
  fault?: boolean;
}

/** The node in the middle, what points at it on the left, what it points
    at on the right. A picture of the same lists the cards below spell out. */
export function EgoGraph({
  center,
  incoming,
  outgoing,
  inLabel,
  outLabel,
}: {
  center: string;
  incoming: EgoNode[];
  outgoing: EgoNode[];
  inLabel: string;
  outLabel: string;
}) {
  if (incoming.length + outgoing.length === 0) return null;
  const MAX = 9;
  const left = incoming.slice(0, MAX);
  const right = outgoing.slice(0, MAX);
  const rows = Math.max(left.length, right.length, 1);
  const H = Math.max(120, rows * 30 + 44);
  const W = 640;
  const cy = H / 2 + 8;
  const y = (i: number, n: number) => cy + (i - (n - 1) / 2) * 30;
  const side = (nodes: EgoNode[], x: number, anchor: "start" | "end", from: number) =>
    nodes.map((n, i) => {
      const yy = y(i, nodes.length);
      const text = (
        <text
          x={x}
          y={yy + 4}
          textAnchor={anchor}
          className={n.fault ? "fill-destructive" : "fill-foreground"}
          fontSize="13"
          fontWeight="500"
        >
          {n.label.length > 22 ? `${n.label.slice(0, 21)}…` : n.label}
        </text>
      );
      return (
        <g key={`${anchor}${i}`}>
          <path
            d={`M ${from} ${cy} C ${(from + x) / 2} ${cy}, ${(from + x) / 2} ${yy}, ${anchor === "end" ? x + 8 : x - 8} ${yy}`}
            fill="none"
            className={n.fault ? "stroke-destructive" : "stroke-input"}
            strokeWidth="1"
            strokeDasharray={n.fault ? "3 3" : undefined}
          />
          {n.to ? <a href={n.to}>{text}</a> : text}
        </g>
      );
    });
  return (
    <figure className="overflow-x-auto rounded-lg border">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="min-w-[520px]"
        role="img"
        aria-label={`Connections of ${center}`}
      >
        <text x={170} y={18} textAnchor="end" fontSize="12" className="fill-muted-foreground">
          {inLabel}{" "}
          {incoming.length > MAX ? `(${MAX} of ${incoming.length})` : `(${incoming.length})`}
        </text>
        <text x={W - 170} y={18} textAnchor="start" fontSize="12" className="fill-muted-foreground">
          {outLabel}{" "}
          {outgoing.length > MAX ? `(${MAX} of ${outgoing.length})` : `(${outgoing.length})`}
        </text>
        {side(left, 170, "end", W / 2 - 62)}
        {side(right, W - 170, "start", W / 2 + 62)}
        <rect
          x={W / 2 - 62}
          y={cy - 17}
          width={124}
          height={34}
          rx={6}
          className="fill-foreground"
        />
        <text
          x={W / 2}
          y={cy + 5}
          textAnchor="middle"
          fontSize="14"
          fontWeight="600"
          className="fill-background"
        >
          {center.length > 15 ? `${center.slice(0, 14)}…` : center}
        </text>
      </svg>
    </figure>
  );
}

export const artHref = (slugged: string, key: string) => href(`i/${slugged}/a/${key}`);
