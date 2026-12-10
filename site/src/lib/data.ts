import { useEffect, useState } from "react";
import type { Lang, Row, Taxonomy, Titles } from "./types";

const cache = new Map<string, Promise<unknown>>();

export function load<T>(path: string): Promise<T> {
  let p = cache.get(path);
  if (!p) {
    p = fetch(`./data/${path}`).then((r) => {
      if (!r.ok) throw new Error(`${path}: ${r.status}`);
      return r.json();
    });
    cache.set(path, p);
    p.catch(() => cache.delete(path));
  }
  return p as Promise<T>;
}

export interface Loaded<T> {
  data: T | undefined;
  error: string | undefined;
}

/** Fetch a JSON file from ./data once and keep it. */
export function useJson<T>(path: string | null): Loaded<T> {
  const [state, setState] = useState<{ path: string | null; data?: T; error?: string }>({ path });
  useEffect(() => {
    let live = true;
    if (!path) return;
    load<T>(path).then(
      (data) => live && setState({ path, data }),
      (e: unknown) => live && setState({ path, error: String(e) }),
    );
    return () => {
      live = false;
    };
  }, [path]);
  if (state.path !== path) return { data: undefined, error: undefined };
  return { data: state.data, error: state.error };
}

export const REPO = "https://github.com/johnb8005/lean-swiss-law";
export const slug = (eli: string) => eli.replaceAll("/", "-");

/** The official page of a Fedlex object, optionally at one article. */
export function fedlex(eli: string, lang: Lang, anchor?: string) {
  return `https://www.fedlex.admin.ch/eli/${eli}/${lang}${anchor ? `#${anchor}` : ""}`;
}
export const shardUrl = (shard: string) => `${REPO}/blob/main/Gen/${shard}.lean`;

export function title(t: Titles | undefined, lang: Lang): string {
  return t?.[lang] ?? t?.de ?? t?.fr ?? t?.it ?? "";
}

export function taxPath(tax: Taxonomy, id: string): string[] {
  const path: string[] = [];
  let k = id;
  while (k && tax[k] && path.length < 12) {
    path.unshift(k);
    k = tax[k]!.p;
  }
  return path;
}
export function taxLabel(tax: Taxonomy, id: string, lang: Lang): string {
  const l = tax[id]?.l;
  return l?.[lang] ?? l?.de ?? l?.en ?? id;
}

export function pubLabel(target: string): string {
  const [coll, ...rest] = target.split("/");
  const name = coll === "oc" ? "AS" : coll === "fga" ? "BBl" : "SR";
  return `${name} ${rest.join(" ").replaceAll("_", " ")}`;
}

export function byEli(rows: Row[] | undefined): Map<string, Row> {
  return new Map((rows ?? []).map((r) => [r.e, r]));
}
/** SR numbers compare part by part: 142.20 comes before 142.201. */
export function artKey(ctx: string, label: string) {
  return encodeURIComponent(`${ctx}:${label}`);
}
