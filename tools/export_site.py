#!/usr/bin/env python3
"""Build the site's data from what is committed: the Lean shards (the
values that were proved), the text layer, the metadata and the result
files. Runs in CI after the Lean verification; needs no mirror.

  python3 tools/export_site.py <out-dir> [--build-log FILE] [--commit SHA]

Writes <out-dir>/*.json, <out-dir>/i/*.json, the ontology as Turtle and
the instrument graph as N-Triples.
"""
import sys, os, re, json, csv, gzip, glob, collections, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LANGS = ('de', 'fr', 'it')
STR = re.compile(r'"(?:[^"\\]|\\.)*"')
NAME = re.compile(r'instr_\d+_[a-z]+_\d+(?:\s*\+\+\s*instr_\d+_[a-z]+_\d+)*')
FIELD = re.compile(r'\b(sr|eli|lang|title|articles|citeRefs|linkRefs) :=')
TR = str.maketrans({'⟨': '[', '⟩': ']', '(': '[', ')': ']'})

def lean_to_json(expr):
    """A generated Lean term (lists, tuples, anonymous constructors, string
    and number literals, `++` of named chunks) as a Python value."""
    out, last = [], 0
    for m in STR.finditer(expr):
        seg = expr[last:m.start()]
        seg = NAME.sub(lambda n: '{"$cat":[%s]}' % ','.join('"%s"' % x.strip() for x in n.group(0).split('++')), seg)
        out.append(FIELD.sub(r'"\1":', seg).translate(TR)); out.append(m.group(0)); last = m.end()
    seg = expr[last:]
    seg = NAME.sub(lambda n: '{"$cat":[%s]}' % ','.join('"%s"' % x.strip() for x in n.group(0).split('++')), seg)
    out.append(FIELD.sub(r'"\1":', seg).translate(TR))
    return json.loads(''.join(out))

def read_shards():
    """Yield (shard, name, instr dict, cite faults, link faults)."""
    for path in sorted(glob.glob(os.path.join(ROOT, 'Gen', '*.lean'))):
        shard = os.path.basename(path)[:-5]
        chunks, cur = {}, None
        for line in open(path, encoding='utf-8'):
            if line.startswith('def '):
                head, _, body = line.partition(' := ')
                name = head.split()[1]
                val = lean_to_json(body.strip())
                if isinstance(val, dict):
                    for k in ('articles', 'citeRefs', 'linkRefs'):
                        if isinstance(val[k], dict):
                            val[k] = [x for c in val[k]['$cat'] for x in chunks[c]]
                    cur = [shard, name, val, [], []]
                else:
                    chunks[name] = val
            elif line.startswith('theorem ') and cur:
                rhs = line[line.index(' = ') + 3:line.rindex(' := by')]
                if '_cites :' in line:
                    cur[3] = lean_to_json(rhs)
                else:
                    cur[4] = lean_to_json(rhs)
                    yield tuple(cur); cur = None; chunks = {}

def main():
    args = sys.argv[1:]
    out = args[0]
    opt = dict(zip(args[1::2], args[2::2]))
    os.makedirs(os.path.join(out, 'i'), exist_ok=True)
    dump = lambda name, obj: json.dump(obj, open(os.path.join(out, name), 'w', encoding='utf-8'),
                                       ensure_ascii=False, separators=(',', ':'))
    meta = json.load(open(os.path.join(ROOT, 'results', 'metadata.json'), encoding='utf-8'))
    counts = json.load(open(os.path.join(ROOT, 'results', 'counts.json'), encoding='utf-8'))
    works, others = meta['works'], meta['others']
    slug = lambda eli: eli.replace('/', '-')

    # text layer
    text = {}
    for path in glob.glob(os.path.join(ROOT, 'text', '*.jsonl.gz')):
        lang = os.path.basename(path)[:2]
        for line in gzip.open(path, 'rt', encoding='utf-8'):
            r = json.loads(line); text[(lang, r['eli'])] = r

    # context and class of each citation fault, from the result file
    ctxq = collections.defaultdict(list)
    for r in csv.DictReader(open(os.path.join(ROOT, 'results', 'faults-cites.csv'), encoding='utf-8')):
        ctxq[(r['lang'], r['eli'], r['site'], r['cited_article'])].append((r['class'], r['context']))
    diverg = collections.defaultdict(list)
    for r in csv.DictReader(open(os.path.join(ROOT, 'results', 'divergences.csv'), encoding='utf-8')):
        diverg[r['eli']].append([r['kind'], r['detail']])

    per = collections.defaultdict(dict)       # eli -> lang -> summary
    out_links = collections.defaultdict(lambda: collections.Counter())   # eli -> target cc -> max count
    pubs = collections.defaultdict(set)       # eli -> oc/fga targets
    faults, n_theorems, shards = [], 0, set()
    for shard, name, v, cfaults, lfaults in read_shards():
        eli, lang = v['eli'], v['lang']
        shards.add(shard); n_theorems += 2
        tx = text.get((lang, eli), {'ids': [], 'heads': [], 'previews': []})
        arts = v['articles']
        idx = {}
        for k, a in enumerate(arts):
            idx.setdefault('%s:%s' % (a[0], a[1]), k)
        A = []
        for k, a in enumerate(arts):
            nabs = sum(1 for s in a[2] if s.startswith('abs:'))
            have = k < len(tx['ids'])
            A.append([a[0], a[1], tx['ids'][k] if have else '', tx['heads'][k] if have else '',
                      tx['previews'][k] if have else '', nabs, len(a[2]) - nabs])
        cites = []
        for site, target, pos in v['citeRefs']:
            cites.append([idx.get(site, -1), pos if pos < len(arts) else -1, target])
        links = [[idx.get(site, -1), site, target] for site, target, _ in v['linkRefs']]
        cf = []
        for site, target in cfaults:
            q = ctxq.get((lang, eli, site, target))
            cls, ctx = q.pop(0) if q else ('', '')
            cf.append([site, target, cls, ctx])
            faults.append({'k': 'cite', 'l': lang, 'e': eli, 's': site, 't': target, 'c': cls, 'x': ctx})
        for site, target in lfaults:
            faults.append({'k': 'link', 'l': lang, 'e': eli, 's': site, 't': target, 'c': target.split('/')[0], 'x': ''})
        dump('i/%s.%s.json' % (slug(eli), lang),
             {'eli': eli, 'lang': lang, 'title': v['title'], 'arts': A, 'cites': cites, 'links': links,
              'citeFaults': cf, 'linkFaults': lfaults, 'shard': shard, 'def': name})
        cc = collections.Counter(t for _, _, t in links if t.startswith('cc/') and t != eli)
        for t, n in cc.items():
            out_links[eli][t] = max(out_links[eli][t], n)
        pubs[eli].update(t for _, _, t in links if not t.startswith('cc/'))
        per[eli][lang] = {'arts': len(arts), 'cites': len(cites), 'links': len(links),
                          'cf': len(cf), 'lf': len(lfaults), 'shard': shard, 'def': name}

    # instrument graph
    elis = sorted(per, key=lambda e: ([(0, int(p)) if p.isdigit() else (1, p) for p in re.split(r'[.\s]+', works[e]['sr']) if p], e))
    pos = {e: k for k, e in enumerate(elis)}
    incoming = collections.defaultdict(list)
    for e in elis:
        for t, n in out_links[e].items():
            if t in pos:
                incoming[t].append([e, n])
    edges = [[pos[e], pos[t], n] for e in elis for t, n in sorted(out_links[e].items()) if t in pos]

    # systematic plan with counts
    tax = {k: {'l': v['labels'], 'p': v['parent'], 'n': 0, 'sr': ''} for k, v in meta['taxonomy'].items()}
    for e in elis:
        k = works[e]['tax']
        while k in tax:
            tax[k]['n'] += 1
            if not tax[k]['sr']:
                tax[k]['sr'] = works[e]['sr']      # lowest SR number below this heading
            k = tax[k]['p']

    rows = []
    for e in elis:
        w, p = works[e], per[e]
        rows.append({'e': e, 's': w['sr'], 'y': w['type'], 'x': w['tax'], 'd': w['dateDocument'],
                     'f': w['dateEntryInForce'], 't': w['titles'],
                     'a': {l: w['shorts'].get(l) or w['abbrs'].get(l) or '' for l in LANGS},
                     'n': [p.get(l, {}).get('arts', 0) for l in LANGS],
                     'c': max(p.get(l, {}).get('cites', 0) for l in LANGS),
                     'o': len(out_links[e]), 'i': len(incoming[e]),
                     'q': sum(p.get(l, {}).get('cf', 0) + p.get(l, {}).get('lf', 0) for l in LANGS)})
        ext = {t: {'t': others[t]['titles'], 'st': others[t]['status']} for t in out_links[e] if t not in pos and t in others}
        dump('i/%s.json' % slug(e),
             {'eli': e, 'sr': w['sr'], 'version': w['version'], 'basicAct': w['basicAct'],
              'out': sorted(out_links[e].items(), key=lambda x: -x[1]),
              'in': sorted(incoming[e], key=lambda x: -x[1]), 'ext': ext,
              'pubs': sorted(pubs[e]), 'divergences': diverg.get(e, []), 'langs': p})
    dump('instruments.json', rows)
    dump('graph.json', edges)
    dump('taxonomy.json', tax)
    dump('faults.json', faults)

    # verification status
    log = open(opt['--build-log'], encoding='utf-8', errors='replace').read() if opt.get('--build-log') else ''
    npass = len({l.split()[1] for l in log.splitlines() if l.startswith('PASS ')})
    nfail = len({l.split()[1] for l in log.splitlines() if l.startswith('FAIL ')})
    dump('meta.json', {'generatedAt': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
                       'commit': opt.get('--commit', ''), 'run': opt.get('--run', ''),
                       'fromCi': bool(opt.get('--build-log')),
                       'verification': {'pass': npass, 'fail': nfail, 'shards': len(shards), 'theorems': n_theorems,
                                        'ok': nfail == 0 and npass == len(shards)},
                       'counts': counts, 'types': meta['types']})

    # ontology: schema with instance counts, Turtle, N-Triples
    S = json.load(open(os.path.join(ROOT, 'ontology', 'schema.json'), encoding='utf-8'))
    t = counts['totals']
    oc = {x for s in pubs.values() for x in s if x.startswith('oc/')}
    fga = {x for s in pubs.values() for x in s if x.startswith('fga/')}
    n = {'Instrument': len(elis), 'Expression': t['instruments'], 'Article': t['articles'],
         'Subdivision': t['subdivisions'], 'TaxonomyEntry': len(tax), 'InstrumentType': len(meta['types']),
         'Publication': len(oc) + len(fga), 'OfficialCompilationEntry': len(oc), 'FederalGazetteEntry': len(fga),
         'Reference': t['cites'] + t['links'], 'ArticleCitation': t['cites'], 'Link': t['links'],
         'Fault': t['citeFaults'] + t['linkFaults'], 'MissingArticleFault': t['citeFaults'],
         'DeadLinkFault': t['linkFaults'], 'Theorem': n_theorems, 'Shard': len(shards)}
    pn = {'hasExpression': t['instruments'], 'hasArticle': t['articles'], 'hasSubdivision': t['subdivisions'],
          'citesArticle': t['cites'] - t['citeFaults'], 'cites': len(edges), 'linksTo': t['links'],
          'amendmentSource': sum(len(s) for s in pubs.values()), 'enactedBy': len(elis), 'classifiedBy': len(elis),
          'instrumentType': len(elis), 'srNumber': len(elis), 'hasFault': t['citeFaults'] + t['linkFaults'],
          'provedBy': n_theorems, 'broader': sum(1 for v in tax.values() if v['p'])}
    for c in S['classes']:
        c['count'] = n.get(c['id'])
    for p in S['properties']:
        p['count'] = pn.get(p['id'])
    dump('ontology.json', S)

    NS = S['namespace']
    esc = lambda s: s.replace('\\', '\\\\').replace('"', '\\"')
    ttl = ['@prefix chlaw: <%s> .' % NS, '@prefix owl: <http://www.w3.org/2002/07/owl#> .',
           '@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .']
    ttl += ['@prefix %s: <%s> .' % kv for kv in S['prefixes'].items()]
    ttl += ['', '<%s> a owl:Ontology ;' % NS.rstrip('#'), '    rdfs:label "%s"@en ;' % esc(S['title']),
            '    rdfs:comment "%s"@en .' % esc(S['description']), '']
    for c in S['classes']:
        ttl.append('chlaw:%s a owl:Class ;' % c['id'])
        if c.get('subClassOf'):
            ttl.append('    rdfs:subClassOf chlaw:%s ;' % c['subClassOf'])
        for s in c.get('sameAs', []):
            ttl.append('    rdfs:seeAlso %s ;' % s)
        ttl += ['    rdfs:label "%s"@en ;' % esc(c['label']), '    rdfs:comment "%s"@en .' % esc(c['comment']), '']
    for p in S['properties']:
        datatype = p['range'].startswith('xsd:')
        ttl.append('chlaw:%s a owl:%s ;' % (p['id'], 'DatatypeProperty' if datatype else 'ObjectProperty'))
        ttl.append('    rdfs:domain chlaw:%s ;' % p['domain'])
        if datatype:
            ttl.append('    rdfs:range %s ;' % p['range'])
        elif ' or ' not in p['range']:
            ttl.append('    rdfs:range chlaw:%s ;' % p['range'])
        for s in p.get('sameAs', []):
            ttl.append('    rdfs:seeAlso %s ;' % s)
        if p.get('comment'):
            ttl.append('    rdfs:comment "%s"@en ;' % esc(p['comment']))
        ttl += ['    rdfs:label "%s"@en .' % esc(p['label']), '']
    turtle = '\n'.join(ttl)
    open(os.path.join(out, 'chlaw.ttl'), 'w', encoding='utf-8').write(turtle)
    open(os.path.join(ROOT, 'ontology', 'chlaw.ttl'), 'w', encoding='utf-8').write(turtle)

    F = 'https://fedlex.data.admin.ch/'
    RDF = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type'
    XSD = 'http://www.w3.org/2001/XMLSchema#'
    with open(os.path.join(out, 'chlaw.nt'), 'w', encoding='utf-8') as f:
        tr = lambda s, p, o: f.write('<%s> <%s> %s .\n' % (s, p, o))
        iri = lambda u: '<%s>' % u
        lit = lambda s, tag='': '"%s"%s' % (esc(s).replace('\n', ' '), tag)
        for k, v in tax.items():
            u = F + 'vocabulary/legal-taxonomy/' + k
            tr(u, RDF, iri(NS + 'TaxonomyEntry'))
            for l, s in v['l'].items():
                tr(u, 'http://www.w3.org/2004/02/skos/core#prefLabel', lit(s, '@' + l))
            if v['p']:
                tr(u, NS + 'broader', iri(F + 'vocabulary/legal-taxonomy/' + v['p']))
        for e in elis:
            w, u = works[e], F + 'eli/' + e
            tr(u, RDF, iri(NS + 'Instrument'))
            tr(u, NS + 'srNumber', lit(w['sr']))
            for l, s in w['titles'].items():
                tr(u, 'http://purl.org/dc/terms/title', lit(s, '@' + l))
            if w['type']:
                tr(u, NS + 'instrumentType', iri(F + 'vocabulary/resource-type/' + w['type']))
            if w['tax']:
                tr(u, NS + 'classifiedBy', iri(F + 'vocabulary/legal-taxonomy/' + w['tax']))
            if w['basicAct']:
                tr(u, NS + 'enactedBy', iri(F + 'eli/' + w['basicAct']))
            for key, prop in (('dateDocument', 'dateDocument'), ('dateEntryInForce', 'dateEntryInForce')):
                if w[key]:
                    tr(u, NS + prop, lit(w[key], '^^<%sdate>' % XSD))
            tr(u, NS + 'articleCount', lit(str(max(per[e].get(l, {}).get('arts', 0) for l in LANGS)), '^^<%sinteger>' % XSD))
            tr(u, NS + 'missingArticleCitations', lit(str(sum(per[e].get(l, {}).get('cf', 0) for l in LANGS)), '^^<%sinteger>' % XSD))
            tr(u, NS + 'deadLinks', lit(str(sum(per[e].get(l, {}).get('lf', 0) for l in LANGS)), '^^<%sinteger>' % XSD))
            for tgt in sorted(out_links[e]):
                tr(u, NS + 'cites', iri(F + 'eli/' + tgt))
            for tgt in sorted(pubs[e]):
                tr(u, NS + 'amendmentSource', iri(F + 'eli/' + tgt))
    print('instruments', len(elis), 'edges', len(edges), 'faults', len(faults), 'theorems', n_theorems,
          'shards', len(shards), 'pass', npass, 'fail', nfail)

if __name__ == '__main__':
    main()
