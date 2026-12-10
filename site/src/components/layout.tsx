import type { ReactNode } from "react";
import { REPO } from "@/lib/data";
import { href, useLang } from "@/lib/router";
import { LANGS, type Meta } from "@/lib/types";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "", label: "Overview", match: "" },
  { to: "ask", label: "Ask", match: "ask" },
  { to: "browse", label: "Browse", match: "browse" },
  { to: "findings", label: "Findings", match: "findings" },
  { to: "ontology", label: "Ontology", match: "ontology" },
];

export function Layout({
  section,
  meta,
  children,
}: {
  section: string;
  meta?: Meta;
  children: ReactNode;
}) {
  const { lang, setLang } = useLang();
  return (
    <div className="mx-auto flex min-h-screen max-w-5xl flex-col px-4 sm:px-6">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b py-3">
        <a href={href("")} className="flex items-center gap-2 font-semibold">
          <span
            aria-hidden
            className="grid size-5 place-items-center rounded-[3px] bg-destructive text-white"
          >
            <svg viewBox="0 0 10 10" className="size-3">
              <path d="M4 1h2v3h3v2H6v3H4V6H1V4h3z" fill="currentColor" />
            </svg>
          </span>
          Lean Swiss Law
        </a>
        <nav
          className="order-3 flex w-full gap-5 text-sm sm:order-none sm:w-auto"
          aria-label="Sections"
        >
          {NAV.map((n) => (
            <a
              key={n.to}
              href={href(n.to)}
              aria-current={
                section === n.match || (n.match === "browse" && section === "i")
                  ? "page"
                  : undefined
              }
              className={cn(
                "py-1 text-muted-foreground hover:text-foreground aria-[current=page]:font-medium aria-[current=page]:text-foreground aria-[current=page]:underline",
              )}
            >
              {n.label}
            </a>
          ))}
        </nav>
        <div
          className="ml-auto flex rounded-md border text-sm"
          role="group"
          aria-label="Language of the law"
        >
          {LANGS.map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLang(l)}
              aria-pressed={lang === l}
              className="px-2.5 py-1 font-medium uppercase first:rounded-l-[5px] last:rounded-r-[5px] aria-pressed:bg-foreground aria-pressed:text-background"
            >
              {l}
            </button>
          ))}
        </div>
      </header>
      <main className="flex flex-1 flex-col gap-10 py-8">{children}</main>
      <footer className="flex flex-col gap-1 border-t py-6 text-sm text-muted-foreground">
        <p>
          Not an official publication. Only the Official Compilation is binding. Texts come from a
          mirror of Fedlex; previews show the opening words of each article.
        </p>
        <p>
          <a className="underline" href={REPO}>
            Source on GitHub
          </a>
          {meta?.commit ? `, built from commit ${meta.commit.slice(0, 7)}` : ""}
          {meta?.generatedAt ? ` on ${meta.generatedAt.slice(0, 10)}` : ""}. Method after{" "}
          <a className="underline" href="https://github.com/richardsondx/lean-canadian-law">
            lean-canadian-law
          </a>
          .
        </p>
      </footer>
    </div>
  );
}
