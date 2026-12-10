#!/usr/bin/env python3
"""Write results/metadata.json from the Fedlex mirror: what the site and
the ontology need beyond the Lean shards. Run after `generate.py emit`.

For every in-force instrument: titles, short titles, abbreviations, type,
dates, enacting publication, place in the systematic plan. For every other
SR work that an in-force instrument links to: title and status. Plus the
used part of two Fedlex vocabularies (systematic plan, text types).
"""
import os, re, json, csv
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MIRROR = os.path.join(ROOT, 'src-data', 'fedlex')
LANG = {'DEU': 'de', 'FRA': 'fr', 'ITA': 'it'}
tail = lambda u: str(u).rstrip('/').rsplit('/', 1)[-1]

def first(v):
    if isinstance(v, dict):
        v = next(iter(v.values()), None)
    if isinstance(v, list):
        v = v[0] if v else None
    return v

def labels(attr):
    ls = (attr or {}).get('rdf:langString', {})
    return {l: re.sub(r'<[^>]+>', '', first(ls[l])) for l in ('de', 'fr', 'it', 'en') if ls.get(l)}

def main():
    S = os.path.join(ROOT, 'src-data')
    wanted = {}
    for l in ('de', 'fr', 'it'):
        for r in json.load(open(os.path.join(S, 'cache-%s.json' % l), encoding='utf-8')):
            if 'error' in r:
                continue
            wanted.setdefault(r['work'], {'sr': r['sr'], 'version': r['version']})
    linked = set()
    for l in ('de', 'fr', 'it'):
        for r in json.load(open(os.path.join(S, 'cache-%s.json' % l), encoding='utf-8')):
            for _, t in r.get('links', []):
                if t.startswith('cc/') and t not in wanted:
                    linked.add(t)
    works, others, used_tax, used_types = {}, {}, set(), set()
    for w in sorted(set(wanted) | linked):
        p = os.path.join(MIRROR, 'eli', w + '.json')
        if not os.path.exists(p):
            continue
        o = json.load(open(p, encoding='utf-8'))
        d = o['data']; a = d.get('attributes', {}); refs = d.get('references', {})
        titles, shorts, abbrs = {}, {}, {}
        for inc in o.get('included', []):
            if inc.get('type') != 'Expression':
                continue
            lg = LANG.get(str(inc.get('references', {}).get('language', ''))[-3:])
            if not lg:
                continue
            at = inc.get('attributes', {})
            for key, dst in (('title', titles), ('titleShort', shorts), ('titleAlternative', abbrs)):
                v = first(at.get(key))
                if v:
                    dst[lg] = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', v)).strip()
        if w in wanted:
            tax = tail(refs.get('classifiedByTaxonomyEntry', '')) if refs.get('classifiedByTaxonomyEntry') else ''
            typ = tail(first(a.get('typeDocument'))) if a.get('typeDocument') else ''
            used_tax.add(tax); used_types.add(typ)
            works[w] = {'sr': wanted[w]['sr'], 'version': wanted[w]['version'], 'titles': titles,
                        'shorts': shorts, 'abbrs': abbrs, 'type': typ, 'tax': tax,
                        'dateDocument': first(a.get('dateDocument')) or '',
                        'dateEntryInForce': first(a.get('dateEntryInForce')) or '',
                        'basicAct': re.sub(r'^.*?/eli/', '', str(first(a.get('basicAct')) or ''))}
        else:
            st = tail(refs.get('inForceStatus', '')) if refs.get('inForceStatus') else ''
            others[w] = {'titles': titles, 'status': st}
    # systematic plan: keep the title nodes above the used entries
    tx = json.load(open(os.path.join(MIRROR, 'vocabulary', 'legal-taxonomy.json'), encoding='utf-8'))
    by = {tail(c['uri']): c for c in tx['included']}
    def parent(k):
        b = by[k]['attributes'].get('broader')
        b = first(b)
        return tail(b) if b else ''
    tax = {}
    for w in works.values():
        k = parent(w['tax']) if w['tax'] in by else ''
        w['tax'] = k                      # the instrument's own entry is dropped, its title node kept
        while k and k not in tax and k in by:
            tax[k] = {'labels': labels(by[k]['attributes'].get('prefLabel')), 'parent': parent(k)}
            k = tax[k]['parent']
    ty = json.load(open(os.path.join(MIRROR, 'vocabulary', 'resource-type.json'), encoding='utf-8'))
    types = {tail(c['uri']): labels(c.get('attributes', {}).get('prefLabel')) for c in ty['included']
             if tail(c['uri']) in used_types}
    out = {'works': works, 'others': others, 'taxonomy': tax, 'types': types}
    json.dump(out, open(os.path.join(ROOT, 'results', 'metadata.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, separators=(',', ':'), sort_keys=True)
    print('works', len(works), 'others', len(others), 'taxonomy nodes', len(tax), 'types', len(types))

if __name__ == '__main__':
    main()
