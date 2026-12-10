#!/usr/bin/env python3
"""Write README.md from results/counts.json, so no count is typed by hand."""
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
c = json.load(open(os.path.join(ROOT, 'results', 'counts.json')))
t, d, ix = c['totals'], c['divergences'], c['index']
n = lambda x: f"{x:,}"
S = json.load(open(os.path.join(ROOT, 'ontology', 'schema.json')))
BUN = '1.4.5'
NAMES = {'law': 'The law', 'classification': 'Classification', 'sources': 'Official sources', 'references': 'References', 'verification': 'Verification'}
groups = '\n'.join('| %s | %s |' % (NAMES[g], ', '.join(c['label'] for c in S['classes'] if c['group'] == g)) for g in NAMES)
art_only = sum(v for k, v in d.items() if k.startswith('articleOnly'))
link_only = sum(v for k, v in d.items() if k.startswith('linkTargetOnly'))
nshards = t['shards']
PAGES = 'https://johnb8005.github.io/lean-swiss-law/'
REPO = 'https://github.com/johnb8005/lean-swiss-law'
def row(label, key):
    return f"| {label} | {n(c['de'].get(key, 0))} | {n(c['fr'].get(key, 0))} | {n(c['it'].get(key, 0))} | {n(t.get(key, 0))} |"
R = f"""# Lean Swiss Law

[![Verify and publish]({REPO}/actions/workflows/verify.yml/badge.svg)]({REPO}/actions/workflows/verify.yml)

**Browse it: [{PAGES}]({PAGES})**

Swiss federal law, written in Lean 4, so a proof checker can check
what the law says about itself and find where it fails.

Every instrument of the Classified Compilation (SR / RS) that is in
force, in German, French and Italian, turned into structural data:
articles, their subdivisions, the article citations in the text, and
the links to other official publications. Then Lean checks the
references. Where a reference points nowhere, the failure is proved,
and the fault is listed in [results/](results/).

## Where this comes from

This repo applies to Swiss law the method of
**[richardsondx/lean-canadian-law](https://github.com/richardsondx/lean-canadian-law)**,
which formalizes every federal Act and regulation of Canada in Lean 4
and proves, instrument by instrument, which cross-references resolve.
That repo is the direct model for this one: the three layers
(generated structure, kernel-proved reference checks, executable
checks labelled as such), the "position carried by the reference"
trick, the sharding, the result files and the habit of stating limits
plainly all come from it. It credits in turn Lexifina's
[lean-us-law](https://github.com/lexifina/lean-us-law), which did the
same for the US Code.

No code or data was copied from either. The Swiss sources are shaped
differently, so the generator and the checks were written again; the
section [Differences from the Canadian repo](#differences-from-the-canadian-repo)
says where and why. This is independent work, not affiliated with
either project or with the Swiss Confederation.

## Contents

- [What was formalized](#what-was-formalized)
- [Results](#results)
- [How the checking works](#how-the-checking-works)
- [What a passing build proves](#what-a-passing-build-proves)
- [The site](#the-site)
- [The ontology](#the-ontology)
- [Differences from the Canadian repo](#differences-from-the-canadian-repo)
- [Repository layout](#repository-layout)
- [Reading the result files](#reading-the-result-files)
- [Limits, stated plainly](#limits-stated-plainly)
- [Build](#build)
- [What comes next](#what-comes-next)
- [Sources and licence](#sources-and-licence)

## What was formalized

Counts are written by `tools/readme.py` from
[results/counts.json](results/counts.json), not typed by hand.
Consolidation in force on Dec 8, 2026.

| | German | French | Italian | Total |
|---|---:|---:|---:|---:|
{row('Instruments', 'instruments')}
{row('of which domestic law', 'instruments_domestic')}
{row('of which international law (SR 0.…)', 'instruments_international')}
{row('Articles', 'articles')}
{row('Subdivisions (paragraphs, list items)', 'subdivisions')}
{row('Article citations checked', 'cites')}
{row('Links checked', 'links')}
{row('to the Official Compilation (AS/RO/RU)', 'links_oc')}
{row('to the Federal Gazette (BBl/FF)', 'links_fga')}
{row('to other SR instruments', 'links_cc')}

References checked by the kernel in total: {n(t['cites'] + t['links'])}.

The links are checked against an index of {n(ix['objects'])} Fedlex
objects: {n(ix['cc'])} in the Classified Compilation, {n(ix['oc'])} in the
Official Compilation, {n(ix['fga'])} in the Federal Gazette.

## Results

### Kernel-proved

| | German | French | Italian | Total |
|---|---:|---:|---:|---:|
{row('Links that resolve to nothing', 'linkFaults')}
{row('Citations of an article that is not there', 'citeFaults')}
{row('in international law', 'citeFaults_international')}
{row('in domestic law, number beyond the last article', 'citeFaults_domestic-beyondRange')}
{row('in domestic law, number within range', 'citeFaults_domestic-withinRange')}

How to read these:

- **Dead links ({t['linkFaults']} of {n(t['links'])}).** Footnote links whose target
  is not an object Fedlex holds. Several are visibly mistyped:
  Official Compilation years 2901, 2197, 2055 and 2044, for example in
  RS 632.421.0 art. 7 (French) and RS 742.31 art. 20 (Italian). Full
  list: [results/faults-links.csv](results/faults-links.csv).
- **Missing-article citations ({n(t['citeFaults'])} of {n(t['cites'])}).** Do not
  quote the total as a count of errors.
  - International law ({n(t['citeFaults_international'])}): treaties are often
    published with protocols, amending instruments and declarations
    in one file, each citing "Article 5" of a different text. Most
    of these are not errors.
  - Domestic, beyond range ({t['citeFaults_domestic-beyondRange']}): the cited number is
    higher than the instrument's last article. Almost always an
    article of another act, named somewhere the pattern did not look.
  - Domestic, within range ({t['citeFaults_domestic-withinRange']}): the candidate list
    worth reading.
  Full list with context: [results/faults-cites.csv](results/faults-cites.csv).

One candidate, checked by hand against the source text: the German
Luftreinhalte-Verordnung (SR 814.318.142.1), art. 42 para. 3, cites
"Artikel 3l", with a lower-case L where the digit 1 belongs. The
instrument has an art. 31 on the plans in question and no art. 3l.

### Executable checks (not proofs)

- Duplicate article numbers within one context: {n(t['duplicates'])}
  ([results/duplicates.csv](results/duplicates.csv))
- Links to an SR instrument that exists but is no longer in force: {t['linksStale']}
  ([results/links-stale.csv](results/links-stale.csv))
- Divergence between the language versions
  ([results/divergences.csv](results/divergences.csv)):
  - article present in one or two languages only: {n(art_only)}
  - link target present in one or two languages only: {n(link_only)}

Every row is a candidate, not a verdict.

## How the checking works

Three layers.

**1. Structure.** `tools/generate.py` reads the official HTML of each
instrument and writes one Lean value per instrument and language:

```lean
def instr_63 : Instr := {{
  sr := "0.132.349.14", eli := "cc/1957/874_884_908", lang := "de",
  title := "Abkommen vom 25. Februar 1953 zwischen der Schweiz und Frankreich über die Festlegung der Grenze im Genfersee",
  articles := [⟨"body", "1", []⟩, ⟨"body", "2", []⟩, ⟨"body", "3", []⟩, ⟨"body", "4", []⟩, ⟨"body", "5", []⟩],
  citeRefs := [("body:3", "1", 0), ("body:3", "2", 1)],
  linkRefs := [("frontmatter", "oc/1957/855_865_889", 20702)] }}
```

An article is `⟨context, label, subdivisions⟩`. The context is `body`
for the main text, or the container that restarts numbering: an annex,
final provisions, an attached protocol. An article's identity is
context plus label, never the label alone.

A citation is `(site, cited label, position)`: article 3 above cites
article 1, which sits at position 0 of the article list. A link is
`(site, target, position)`: the position of the target in the index.
A target that does not exist carries an out-of-range position.

**2. Reference proofs.** Two functions in
[ChLaw/Basic.lean](ChLaw/Basic.lean) compute the fault list of an
instrument: `citeFaults` and `linkFaults`. For each instrument two
theorems state the exact result:

```lean
theorem instr_63_cites : citeFaults instr_63 = [] := by decide +kernel
theorem instr_63_links : linkFaults eliIndex instr_63 = [] := by decide +kernel
```

When there are faults, the right-hand side lists them. The kernel does
one lookup and one string comparison per reference: it checks that the
position holds exactly the label or target the reference names. The
index is a tree four levels deep with 24 entries per node, so finding
one of {n(ix['objects'])} objects costs at most 96 list steps.

**3. Executable checks.** Duplicates, language divergence, links to
repealed instruments and the classification of citation faults are
computed by the generator. They are run, not proved, and are labelled
that way everywhere.

### How citations are found

Swiss texts do not tag citations, so the generator finds them by
pattern, with separate rules for German ("Art.", "Artikel", "Abs.",
"Bst.", "Ziff."), French ("art.", "al.", "let.", "ch.") and Italian
("art.", "cpv.", "lett.", "n."). For each "Art. N" in the running
text it:

1. collects the article numbers ("Artikel 5, 6 und 8–10", "Artikeln
   12 Absatz 2 und 13 Absatz 1");
2. skips past paragraph, letter and number qualifiers;
3. decides whether the citation names another instrument: a following
   abbreviation ("OR", "CP", "LAsi"), a short title known from the
   Fedlex metadata, or a phrase such as "des Gesetzes vom", "de la
   loi", "dell'ordinanza". If so, it is dropped;
4. keeps the rest as citations of the instrument's own articles.

Footnotes, headings, titles, preambles and annex text outside any
article are not searched ({n(t['citesOutsideArticles'])} citations there are counted
and left unchecked).

## What a passing build proves

Compiling a shard makes the Lean kernel recompute every fault list
and compare it with the list in the theorem. A shard passes only if
all of them match exactly.

- It proves: given the extracted data, the fault lists are exactly
  right. A fault the generator invented, missed or miscounted would
  fail the build.
- It does not prove: that the extraction read the law correctly, or
  that a listed fault is a drafting error. That part is code and
  judgement.

{nshards} shards, {n(t['instruments'] * 2)} theorems. No `sorry`, no `native_decide`. The
badge at the top is the current state: every push is verified from a
clean checkout in CI, and the site is published only when every shard
passes. Each run's summary page shows the pass count and its log.

## The site

[{PAGES}]({PAGES}) is built by CI from the verified shards and published
to GitHub Pages. It is a graph browser:

- **Systematic plan.** The decimal classification of the compilation,
  from the nine chapters down to single subjects.
- **Instrument pages.** Title, type, dates, the instruments it cites and
  the ones citing it, the official publications behind it, and the two
  theorems per language that state its fault list.
- **Article pages.** Every article is a card with its heading and
  opening words. Below it, as cards of the same kind: the articles it
  cites, the articles citing it, the other instruments it refers to and
  the publications that enacted or amended it.
- **Official links everywhere.** Each card links to the same instrument
  or article on fedlex.admin.ch, in the language you are reading.
- **Ask.** Type or speak a request in your own words: "article 41 of
  the code of obligations", "which acts cite the energy act". In desktop
  Chrome with the built-in Prompt API, Gemini Nano reads the sentence on
  the device; elsewhere a keyword reader does. Either way the model only
  works out what was asked for, and the answer is drawn from the checked
  data. The microphone uses the browser's own speech-to-text.
- **Findings.** The dead links and the missing-article citations, with
  context, filterable by class and language.
- **Ontology.** The classes and relations below, with counts, each
  linking to where its instances can be browsed.

Stack: Bun {BUN}, React, Tailwind and shadcn-style components, in
[site/](site/). Type checking and formatting use Bun's own `bun check`
and `bun fmt`.

```sh
python3 tools/export_site.py site/public/data   # data from Gen/, text/, results/
cd site
bun install
bun fmt --check && bun check && bun test
bun run build                                   # writes site/dist
bun run dev                                     # local server
```

The data the site reads is not committed. CI makes it in the `site` job
from the shards that the `verify` job just checked, so the site cannot
show something that was not proved in that run.

## The ontology

[ontology/schema.json](ontology/schema.json) names the kinds of things
in the data and how they relate; [ontology/chlaw.ttl](ontology/chlaw.ttl)
is the same as OWL in Turtle. {len(S['classes'])} classes and {len(S['properties'])} relations, aligned with
[ELI](https://eur-lex.europa.eu/eli-register/about.html) and with JOLux,
the ontology Fedlex uses.

| Group | Classes |
|---|---|
{groups}

The main chain: an **Instrument** has three **language versions**, each
has **Articles**; an Article **cites** Articles of the same instrument
and **links to** other Instruments and to **official publications**;
each language version is **proved by** two **Theorems**, which state its
**Faults**. Instruments are identified by their official ELI URIs, so
the graph joins with Fedlex's own linked data.

CI also writes the instrument-level graph as N-Triples (`chlaw.nt`,
about 22 MB), served next to the site.

## Differences from the Canadian repo

| | [lean-canadian-law](https://github.com/richardsondx/lean-canadian-law) | this repo |
|---|---|---|
| Source | Justice Canada LIMS XML | Fedlex HTML, through a GitHub mirror |
| Languages | English, French | German, French, Italian |
| Unit | section, with part or schedule context | article, with body, annex or provisions context |
| Tagged references | internal and external cross-references, tagged in the XML | hyperlinks to SR, AS and BBl objects, mostly in footnotes |
| Internal references | tagged, kernel-checked | found by pattern, then kernel-checked |
| Definitions | tagged, kernel-checked | none: Swiss texts do not mark defined terms |
| External index | chapter list of the consolidation | every object of three Fedlex collections |
| Rules layer | pilot of 63 hand-encoded rules | none |
| Constitution | separate hand-checked module | the Federal Constitution is SR 101, included like any other instrument |

The main consequence: in the Canadian repo the references themselves
come from official markup, so a fault is a fact about the published
XML. Here the article citations come from a pattern, so a citation
fault is a fact about the published text only if the pattern read the
sentence correctly. The links are the layer that is comparable to the
Canadian tagged references.

## Repository layout

```
ChLaw/Basic.lean     types and the two checks (hand-written, about 90 lines)
ChLaw/Index.lean     the ELI index (generated)
Gen/*.lean           {nshards} shards, one value and two theorems per instrument (generated)
tools/generate.py    parser and citation finder
tools/emit.py        writes the index, the shards and the result files
tools/metadata.py    titles, types, dates and the systematic plan, from the mirror
tools/textlayer.py   article headings and opening words, from the mirror
tools/export_site.py the site's data, from the shards (runs in CI)
tools/readme.py      writes this README from results/counts.json
text/                article anchors, headings and opening words (generated)
ontology/            the vocabulary: schema.json and chlaw.ttl
site/                the Bun + React + Tailwind site
tools/build-all.sh   builds the library and checks every shard
tools/ci-summary.py  results table for the CI run
.github/workflows/   verification on every push
results/             counts, fault lists, build log
REPRODUCE.md         how to rebuild everything from the sources
```

## Reading the result files

| File | Rows | One row is |
|---|---:|---|
| `faults-cites.csv` | {n(t['citeFaults'])} | a citation of an article the instrument does not have, with `class` and 150 characters of `context` |
| `faults-links.csv` | {n(t['linkFaults'])} | a link whose target is not in the index |
| `links-stale.csv` | {n(t['linksStale'])} | a link to an SR instrument that is not in force (`target_status` 3 = no longer in force) |
| `duplicates.csv` | {n(t['duplicates'])} | an article label that occurs more than once in one context |
| `divergences.csv` | {n(art_only + link_only)} | an article or link target missing from one or two language versions |
| `counts.json` | | every count in this README, per language |
| `metadata.json` | | titles, types, dates and the systematic plan |
| `shards.txt` | | the shard list |

`site` is `context:label` of the citing article (`body:42`), a
container id, or `frontmatter`. `eli` is the Fedlex path of the
instrument: `cc/1986/208_208_208` is
`fedlex.data.admin.ch/eli/cc/1986/208_208_208`. `version` is the
consolidation date. In `context`, `‡` marks a footnote call.

`class` in `faults-cites.csv` is `domestic` or `international`, then
`withinRange`, `beyondRange` or `roman`. Start with
`domestic-withinRange`.

## Limits, stated plainly

- Precision of the citation finder has not been measured on a judged
  sample. An informal reading of 38 German `domestic-withinRange`
  rows found most of them to be references to another act, named in
  a way the pattern missed ("dessen Artikel 9bis", commencement
  clauses, lists introduced by the act's name). A minority look like
  real drafting slips. Treat every row as a lead.
- Recall is deliberately lower than it could be. When in doubt the
  finder treats a citation as pointing to another instrument and
  drops it.
- Citations of another instrument's articles ("Art. 41 OR") are not
  checked against that instrument. Fedlex links carry no article
  anchor.
- {n(t['instrumentsWithoutArticles'])} instrument texts (about {n(t['instrumentsWithoutArticles'] // 3)} per language, mostly old
  treaties and exchanges of notes) have no article markup. They are
  present with an empty article list; only their links are checked.
- A heading that covers a run of articles ("Art. 77a–77c") is
  expanded into one entry per article by the generator.
- The index is a mirror. "Not in the index" means the mirror of
  Fedlex holds no such object, not that the official endpoint was
  asked.
- No rules layer: duties, permissions and penalties are not encoded,
  so this finds dangling references, not contradictions.
- Whether the three language versions mean the same thing is not
  checked. Only their structure is compared.
- Romansh and English versions exist for a small part of the SR and
  are not included. Cantonal law is not included.

## Build

Lean 4.23.0 (pinned in `lean-toolchain`), core Lean only, no Mathlib.

```sh
lake build ChLaw          # library: Basic, Index (about 2 minutes)
sh tools/build-all.sh 2   # library, then every shard, 2 at a time
```

Roughly 15 to 30 seconds per shard. To regenerate everything from the sources, see
[REPRODUCE.md](REPRODUCE.md).

### Continuous verification

[.github/workflows/verify.yml](.github/workflows/verify.yml) runs on
every push and pull request, in four jobs:

1. `verify` installs the pinned Lean, builds the library, kernel-checks
   every shard and fails if one does not pass. The results table is on
   the run's summary page; the log and `results/` are the
   `verification-results` artifact.
   When no Lean file changed since a passing run, the build is skipped
   and that run's result is reused; the summary says so and links to
   the run that did the checking. A failing result is never reused.
2. `lint` runs `bun fmt --check`, `bun check` and `bun test` on the site.
3. `site` turns the verified shards into the site's data, builds the
   site and uploads it as the Pages artifact.
4. `deploy` publishes that artifact to GitHub Pages, on `main` only.

A full verification takes about 17 minutes on a GitHub-hosted runner;
a run that reuses a result takes a few minutes.

## What comes next

- Judge a sample of `domestic-withinRange` rows by hand and publish
  the precision.
- Resolve citations that name another act by its abbreviation, and
  check the cited article against that act.
- Rebuild from the official Fedlex endpoint (Akoma Ntoso XML) instead
  of the HTML mirror.
- Trace each fault to the amending act that introduced it, using the
  Official Compilation links already in the data.
- A rules layer, as in the Canadian pilot.

## Sources and licence

- Data: [droid-f/fedlex](https://github.com/droid-f/fedlex) and
  [droid-f/fedlex-assets](https://github.com/droid-f/fedlex-assets),
  mirrors of the Federal Chancellery's Fedlex platform
  (`fedlex.data.admin.ch`), cloned Dec 8, 2026.
- Method: [richardsondx/lean-canadian-law](https://github.com/richardsondx/lean-canadian-law)
  and, through it, [lexifina/lean-us-law](https://github.com/lexifina/lean-us-law).
- Swiss federal enactments are not protected by copyright (Copyright
  Act, SR 231.1, art. 5). The mirror itself is published by its
  maintainer under CC BY-NC-SA 4.0, non-commercial; the generated
  data in this repo (`ChLaw/Index.lean`, `Gen/`, `results/`) comes
  from that mirror. Rebuild from the official endpoint if that
  matters for your use.
- Code: MIT, see [LICENSE](LICENSE).
- This is not an official version of the law. Only the Official
  Compilation is binding. Nothing here is legal advice.
"""
open(os.path.join(ROOT, 'README.md'), 'w', encoding='utf-8').write(R)
print('README.md', len(R), 'chars', 'linkFaults', t['linkFaults'])
