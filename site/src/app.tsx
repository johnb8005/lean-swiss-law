import { useMemo } from "react";
import { Failed, Loading } from "@/components/cards";
import { Layout } from "@/components/layout";
import { byEli, useJson } from "@/lib/data";
import { useRoute } from "@/lib/router";
import type { Meta, Row, Taxonomy } from "@/lib/types";
import { ArticlePage } from "./pages/article";
import { AskPage } from "./pages/ask";
import { Browse } from "./pages/browse";
import { Findings } from "./pages/findings";
import { InstrumentPage, type Shared } from "./pages/instrument";
import { OntologyPage } from "./pages/ontology";
import { Overview } from "./pages/overview";

export function App() {
  const route = useRoute();
  const meta = useJson<Meta>("meta.json");
  const rows = useJson<Row[]>("instruments.json");
  const tax = useJson<Taxonomy>("taxonomy.json");
  const index = useMemo(() => byEli(rows.data), [rows.data]);
  const [section = "", a, b, c] = route.parts;
  const error = meta.error ?? rows.error ?? tax.error;

  let page;
  if (error) page = <Failed what="the data" error={error} />;
  else if (!meta.data || !rows.data || !tax.data) page = <Loading what="the compilation" />;
  else {
    const shared: Shared = { meta: meta.data, rows: rows.data, index, tax: tax.data };
    if (section === "browse")
      page = <Browse route={route} meta={meta.data} rows={rows.data} tax={tax.data} />;
    else if (section === "i" && a && b === "a" && c)
      page = <ArticlePage id={a} artId={c} shared={shared} />;
    else if (section === "i" && a) page = <InstrumentPage key={a} id={a} shared={shared} />;
    else if (section === "findings") page = <Findings route={route} shared={shared} />;
    else if (section === "ask") page = <AskPage route={route} shared={shared} />;
    else if (section === "ontology") page = <OntologyPage selected={a} />;
    else page = <Overview meta={meta.data} rows={rows.data} tax={tax.data} />;
  }
  return (
    <Layout section={section} meta={meta.data}>
      {page}
    </Layout>
  );
}
