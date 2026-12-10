# Ontology

`schema.json` is the source: the classes and relations of the data in
this repository, written by hand. `chlaw.ttl` is the same vocabulary as
OWL in Turtle, written by `tools/export_site.py`.

Namespace: `https://johnb8005.github.io/lean-swiss-law/ontology#`
(prefix `chlaw`). Terms carry `rdfs:seeAlso` pointers to the matching
terms of ELI (`eli:`) and of JOLux (`jolux:`), the ontology Fedlex uses.

Instances are not committed as RDF. CI writes the instrument-level
graph as N-Triples (`chlaw.nt`) and publishes it with the site.
Instruments, publications, plan entries and types are identified by
their official Fedlex URIs (`https://fedlex.data.admin.ch/eli/…`,
`…/vocabulary/legal-taxonomy/…`), so the triples join with Fedlex's
own linked data.

Browse it on the site, under Ontology.
