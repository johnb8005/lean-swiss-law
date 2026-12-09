/-!
# ChLaw.Basic: core types for formalised Swiss federal law

Same shape as `lean-canadian-law` and Lexifina's `lean-us-law`: the
law as plain Lean values, faults as data, checks as decidable
functions whose results are proved in the generated shards.
Core Lean only, no Mathlib.
-/

namespace ChLaw

/-- One article of an instrument.
    `ctx` is `"body"` for the main text, or the id of the container
    that restarts numbering: an annex (`annex_1`), final or
    transitional provisions (`disp_u1`), a protocol, and so on.
    An article's identity is the pair (ctx, label), never the label
    alone. `label` is the article number as cited: `"8"`, `"10a"`,
    `"5bis"`. `subs` are its numbered subdivisions in order:
    `"abs:2"` for a paragraph (Absatz, alinéa, capoverso),
    `"lit:a"` for a list item (Buchstabe or Ziffer). -/
structure Article where
  ctx : String
  label : String
  subs : List String
  deriving DecidableEq, Repr

/-- One instrument of the Classified Compilation (SR/RS) in one
    language, in the consolidation in force on the build date.
    - `citeRefs`: article citations found in the running text that
      name no other instrument ("nach Artikel 12 Absatz 3"):
      (site, cited article label, position). The position is the
      cited article's place in `articles`.
    - `linkRefs`: hyperlinks the official text carries to other
      Fedlex objects, in the Classified Compilation (`cc/…`), the
      Official Compilation (`oc/…`) and the Federal Gazette
      (`fga/…`): (site, target, position). The position is the
      target's place in the ELI index.
    A target that is not in its list carries an out-of-range
    position. The generator assigns positions; the checks below
    prove each assignment right or wrong against the list itself.
    A site is `"ctx:label"` of the citing article, a container id,
    or `"frontmatter"` for the title and preamble. -/
structure Instr where
  sr : String
  eli : String
  lang : String
  title : String
  articles : List Article
  citeRefs : List (String × String × Nat)
  linkRefs : List (String × String × Nat)
  deriving Repr

/-- Position lookup, written out so the kernel reduces it directly. -/
def nth {α : Type} : List α → Nat → Option α
  | [], _ => none
  | a :: _, 0 => some a
  | _ :: as, n + 1 => nth as n

/-- The flat list of article labels of an instrument. -/
def labels (i : Instr) : List String :=
  i.articles.map fun a => a.label

/-- Article citations that name no article of this instrument: the
    position carried by the citation must hold exactly the label it
    cites. An empty list is a pass. Proved per instrument. -/
def citeFaults (i : Instr) : List (String × String) :=
  let ls := labels i
  i.citeRefs.filterMap fun r =>
    if nth ls r.2.2 == some r.2.1 then none else some (r.1, r.2.1)

/-- The ELI index is a tree four levels deep with 24 entries per
    node, so that finding one of its roughly 230,000 objects costs
    the kernel at most 96 list steps, not 230,000. -/
abbrev Index := List (List (List (List String)))

/-- The object at flat position `p` of the index. -/
def Index.at (idx : Index) (p : Nat) : Option String :=
  (nth idx (p / 13824)).bind fun a =>
  (nth a (p / 576 % 24)).bind fun b =>
  (nth b (p / 24 % 24)).bind fun c =>
  nth c (p % 24)

/-- Links that do not resolve against the ELI index: the position
    carried by the link must hold exactly the target it names.
    Proved per instrument. -/
def linkFaults (idx : Index) (i : Instr) : List (String × String) :=
  i.linkRefs.filterMap fun r =>
    if idx.at r.2.2 == some r.2.1 then none else some (r.1, r.2.1)

end ChLaw
