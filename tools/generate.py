#!/usr/bin/env python3
"""Generator for lean-swiss-law.

  python3 tools/generate.py parse   # read the Fedlex mirror, write src-data/cache-*.json
  python3 tools/generate.py emit    # write ChLaw/Index.lean, Gen/*.lean, results/*

Sources (see REPRODUCE.md): droid-f/fedlex (JSON metadata of every
Fedlex object) and droid-f/fedlex-assets (the HTML manifestations of
the Classified Compilation), both mirrors of fedlex.data.admin.ch.
Python standard library only.
"""
import sys, os, re, json, csv, collections, multiprocessing
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
META = os.path.join(ROOT, 'src-data', 'fedlex', 'eli')
HTML = os.path.join(ROOT, 'src-data', 'fedlex-assets', 'eli', 'cc')
LANGS = ['de', 'fr', 'it']
TODAY = os.environ.get('CHLAW_ASOF', '20261208')   # consolidation in force on this day
PREVIEW = 260    # characters of each article kept in the text layer
LANGURI = {'DEU': 'de', 'FRA': 'fr', 'ITA': 'it'}

# ---------------------------------------------------------------- metadata

def load_works():
    """Every ConsolidationAbstract in eli/cc: status and titles."""
    works = {}
    for y in sorted(os.listdir(os.path.join(META, 'cc'))):
        d = os.path.join(META, 'cc', y)
        if not os.path.isdir(d):
            continue
        for f in sorted(os.listdir(d)):
            if not f.endswith('.json'):
                continue
            try:
                o = json.load(open(os.path.join(d, f), encoding='utf-8'))
            except Exception:
                continue
            t = o['data'].get('type')
            if not (isinstance(t, list) and 'ConsolidationAbstract' in t):
                continue
            st = str(o['data'].get('references', {}).get('inForceStatus', ''))
            st = st.rsplit('/', 1)[-1] if st else ''
            titles, shorts = {}, {}
            for inc in o.get('included', []):
                if inc.get('type') == 'Expression':
                    lg = LANGURI.get(str(inc.get('references', {}).get('language', ''))[-3:])
                    a = inc.get('attributes', {})
                    if lg:
                        v = a.get('title', {}).get('xsd:string')
                        if v: titles[lg] = v if isinstance(v, str) else v[0]
                        for k in ('titleShort', 'titleAlternative'):
                            v = a.get(k, {}).get('xsd:string')
                            if v:
                                shorts.setdefault(lg, [])
                                shorts[lg] += [v] if isinstance(v, str) else list(v)
            works['cc/%s/%s' % (y, f[:-5])] = {'status': st, 'titles': titles, 'shorts': shorts}
    return works

def load_index():
    """The ELI index: every object the mirror holds in cc, oc and fga,
    as 'coll/year/id'. Returned as ordered buckets of at most 400."""
    buckets = []
    for coll in ('cc', 'oc', 'fga'):
        base = os.path.join(META, coll)
        for y in sorted(os.listdir(base)):
            d = os.path.join(base, y)
            if not os.path.isdir(d):
                continue
            ids = sorted(f[:-5] for f in os.listdir(d) if f.endswith('.json'))
            ids = ['%s/%s/%s' % (coll, y, i) for i in ids]
            for k in range(0, len(ids), 400):
                buckets.append(ids[k:k + 400])
    return buckets

# ---------------------------------------------------------------- html

ORD = ('bis|ter|quater|quinquies|sexies|septies|octies|novies|nonies|decies|undecies|duodecies|'
       'terdecies|quaterdecies|quinquiesdecies|sexiesdecies|septiesdecies|octiesdecies')
NUM = r'(\d+(?:er|°|º)?[a-z]?(?:%s)?(?![a-zäöüéèà0-9])(?!\.\d)|[IVXLC]+(?![A-Za-zäöü0-9.]))' % ORD
HEAD = {
    'de': r'(?<![A-Za-zäöü])(?i:art\.|artikel[ns]?)\s*',
    'fr': r"(?<![A-Za-zéèà])(?i:art\.|articles?)\s*",
    'it': r"(?<![A-Za-zàèé])(?i:artt?\.|articol[oi])\s*",
}
CONN = {
    'de': r'\s*(?:,|und|oder|sowie|bis|–|−|‒|‑|-|/)\s*',
    'fr': r'\s*(?:,|et|ou|à|–|−|‒|‑|-|/)\s*',
    'it': r'\s*(?:,|e|ed|o|a|–|−|‒|‑|-|/|nonché)\s*',
}
QUAL = {
    'de': r'Abs\.|Absatz|Absätzen?|Paragraf(?:en)?|Paragraph(?:en)?|Unterabs(?:\.|atz)|Punkt|§|Bst\.|Buchstaben?|Ziff\.|Ziffern?|Satz|Sätzen?|Nr\.|Nummern?|Halbsatz|Einleitungssatz|erster|zweiter|dritter|vierter|letzter',
    'fr': r'al\.|alinéas?|par\.|paragraphes?|§|point|let\.|lettres?|ch\.|chiffres?|phrases?|phr\.|n[o°]s?|première|premier|deuxième|troisième|dernière',
    'it': r'cpv\.|capovers[oi]|par\.|paragraf[oi]|comma|§|punto|lett\.|letter[ae]|n\.|numer[oi]|periodo|per\.|frase|primo|secondo|terzo|ultimo',
}
INTERNAL = {
    'de': r'[\s‡]*,?\s*(?:dieses|dieser|des vorliegenden|der vorliegenden|hiervor|hiernach|oben|unten)\b',
    'fr': r"[\s‡]*,?\s*(?:de la présente|du présent|des présentes|ci-dessus|ci-dessous|ci-après)",
    'it': r"[\s‡]*,?\s*(?:della presente|del presente|delle presenti|qui sopra|qui sotto|sopra|sotto)\b",
}
EXTERNAL = {
    'de': r'[\s‡]*,?\s*\(?(?:des|der|vom|von|im|in der|zum|zur|jenes|jener|desselben|derselben|eines|einer|beider)\b',
    'fr': r"[\s‡]*,?\s*\(?(?:(?:de la|du|des|dudit|de ladite|desdits|de cette|de ce|de ces)(?![a-zé])|de l['’]|d['’])",
    'it': r"[\s‡]*,?\s*\(?(?:(?:della|del|dello|dei|degli|delle|di detta|di detto|di tale|di questa|di questo)(?![a-zà])|dell['’]|sull['’])",
}
PRE_EXT = {
    'de': r'(?:dessen|deren|dortigen|bisherigen?|alten?|früheren?|ehemaligen?|aArt\.?|neuen?)\s*$',
    'fr': r"(?:ancien(?:s|ne|nes)?|nouvel|nouveaux?|anc\.)\s*$",
    'it': r"(?:vecchi[oa]?|precedente|nuov[oi])\s*$",
}
LEVELS = {   # qualifier words by depth: paragraph, letter, number
    'de': [r'Abs\.|Absatz|Absätzen?|Paragraf(?:en)?|Paragraph(?:en)?|§', r'Bst\.|Buchstaben?', r'Ziff\.|Ziffern?|Nr\.|Nummern?'],
    'fr': [r'al\.|alinéas?|par\.|paragraphes?|§', r'let\.|lettres?', r'ch\.|chiffres?|n[o°]s?'],
    'it': [r'cpv\.|capovers[oi]|par\.|paragraf[oi]|comma|§', r'lett\.|letter[ae]', r'n\.|numer[oi]'],
}
NAMED = {   # a following word that names an instrument
    'de': r'(?i:.*(?:gesetz(?:es|buch|buches)?|verordnung|reglement(?:s)?|übereinkommens?|abkommens?|vertrag(?:s|es)?|protokolls?|konvention|statuts?|beschluss(?:es)?|verfassung|ordnung|charta|pakt(?:s|es)?))$',
    'fr': r'$^', 'it': r'$^',
}
CONNW = {'de': r'und|oder|sowie|bis|bzw\.|beziehungsweise', 'fr': r'et|ou|à', 'it': r'e|ed|o|a|nonché'}
LINKW = {
    'de': r'in Verbindung mit|i\.\s?V\.\s?m\.|mit Ausnahme von|ausgenommen|ff\.|f\.|(?:erster?|zweiter?|dritter?|vierter?|letzter?)',
    'fr': r"en relation avec|en lien avec|à l['’]exception de|ainsi que|ss\.?(?![a-z])|et suivants|\d+e(?![a-z])|l['’]|les|aux|l’",
    'it': r"in combinato disposto con|in relazione con|ad eccezione di|segg?\.|seg\.|e seguenti|l['’]|gli|agli",
}
STOP = {'de': {'Abs', 'Bst', 'Ziff', 'Art', 'Nr', 'Die', 'Der', 'Das', 'Für', 'Bei', 'Wer', 'Ist', 'Sind', 'Wird', 'Werden', 'Im', 'In'},
        'fr': {'Le', 'La', 'Les', 'Il', 'Si', 'En', 'Un', 'Une'}, 'it': {'Il', 'La', 'Le', 'Se', 'In', 'Un', 'Una', 'Gli'}}

def compile_lang(lang):
    q = QUAL[lang]
    item = (r"(?:\d+[a-z]*(?:%s)?(?![0-9A-Za-zäöüéèà])|[a-z](?:%s)?(?![a-zäöüéèà'’])|[ivx]+(?![a-z'’]))\)?" % (ORD, ORD))
    par = r'(?:\s?\([a-z0-9]{1,4}\))*'
    qchain = r'%s(?:[\s‡]*,?\s*(?:(?:und|oder|sowie|et|ou|e|o|ed)\s+)?(?:%s)\s*%s%s(?:%s%s%s(?!\s*(?:%s)))*)*' % (
        par, q, item, par, CONN[lang], item, par, q)
    return {
        'head': re.compile(HEAD[lang] + NUM),
        'conn': re.compile(CONN[lang] + NUM),
        'isqual': re.compile(r'\s*,?\s*(?:%s)' % q),
        'qchain': re.compile(qchain),
        'skip': re.compile(r"(?:[\s,‡()]|–|−|‑|-|/|\d+[a-z]*(?:%s)?(?![0-9A-Za-zäöüéèà])|(?:%s)|%s|(?:%s)(?=\s*(?:\d|(?i:art)|%s|l['’]))|%s|[a-z](?:%s)?(?![a-zäöüéèà'’]))*"
                           % (ORD, q, HEAD[lang].replace(r'\s*', '').split(')', 1)[1], CONNW[lang], q, LINKW[lang], ORD)),
        'prelist': re.compile(r'[A-ZÄÖÜ][A-Za-zäöü]*[A-Z][A-Za-z]*\s*‡?\s*:\s*$'),
        'internal': re.compile(INTERNAL[lang]),
        'external': re.compile(EXTERNAL[lang]),
        'pre': re.compile(PRE_EXT[lang]),
        'named': re.compile(NAMED[lang]),
        'qlev': [re.compile(r'\s*,?\s*(?:%s)' % x) for x in LEVELS[lang]],
        'tok': re.compile(r'[\s‡]*,?\s*\(?([A-Za-zÄÖÜäöüéèàç][A-Za-zÄÖÜäöüéèàç\-]{0,24}\.?)'),
    }

def norm_num(s):
    s = re.sub(r'(?<=\d)(?:er|°|º)', '', s)
    return s if re.fullmatch(r'[IVXLC]+', s) else s.lower()

def find_citations(text, lang, rx, shorts):
    """Bare article citations in running text: ('12a', offset) pairs.
    A citation followed by the name or abbreviation of another
    instrument is not bare and is skipped."""
    out = []
    for m in rx['head'].finditer(text):
        nums = [m.group(1)]
        p = m.end()
        while True:
            if rx['isqual'].match(text, p):
                break
            c = rx['conn'].match(text, p)
            if not c:
                break
            nums.append(c.group(1)); p = c.end()
        q0 = p
        p = rx['qchain'].match(text, p).end()
        # "Artikeln 12 Absatz 2 und 13 Absatz 1": a number that is itself
        # followed by a qualifier no deeper than the first one is an article.
        lev0 = next((k for k, r in enumerate(rx['qlev']) if r.match(text, q0)), None)
        while lev0 is not None:
            c = rx['conn'].match(text, p)
            if not c:
                break
            lev = next((k for k, r in enumerate(rx['qlev']) if r.match(text, c.end())), None)
            if lev is None or lev > lev0:
                break
            nums.append(c.group(1)); p = rx['qchain'].match(text, c.end()).end()
        p = rx['skip'].match(text, p).end()
        tail = text[p:p + 60]
        before = text[max(0, m.start() - 24):m.start()]
        if rx['pre'].search(before) or rx['prelist'].search(before):
            continue
        if not rx['internal'].match(tail):
            if rx['external'].match(tail):
                continue
            t = rx['tok'].match(tail)
            if t:
                w = t.group(1)
                if (w in shorts or w.rstrip('.') in shorts or sum(ch.isupper() for ch in w) >= 2
                        or (w[0].isupper() and rx['named'].match(w))) \
                        and w.rstrip('.') not in STOP[lang]:
                    continue
        for n in nums:
            out.append((norm_num(n), m.start()))
    return out

LINK = re.compile(r'^https?://(?:fedlex\.data\.admin\.ch|www\.fedlex\.admin\.ch)/eli/(cc|oc|fga)/([^#?"\s]+)')
BLOCK = {'p', 'div', 'dd', 'dt', 'dl', 'td', 'tr', 'table', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'br', 'section', 'article'}
VOID = {'br', 'img', 'meta', 'hr', 'col', 'input', 'link'}

def art_label(aid):
    """'art_10_a' -> ('body', ['10a']); 'disp_u1/art_12' -> ('disp_u1', ['12']);
    'art_105_107' -> ('body', ['105', '106', '107']) (one heading for a run)."""
    ctx, _, last = aid.rpartition('/')
    ctx = ctx or 'body'
    parts = last.split('_')[1:] if last.startswith('art_') else [last]
    if len(parts) == 2 and parts[0].isdigit() and parts[1].isdigit() and 0 < int(parts[1]) - int(parts[0]) <= 400:
        return ctx, [str(k) for k in range(int(parts[0]), int(parts[1]) + 1)]
    # 'art_77_a_77_c' is one heading for Art. 77a-77c; 'art_5_bis_5_quater' likewise
    ords = ORD.split('|')
    if len(parts) == 4 and parts[0] == parts[2] and parts[0].isdigit():
        x, y = parts[1], parts[3]
        if len(x) == 1 and len(y) == 1 and x < y:
            return ctx, [parts[0] + chr(k) for k in range(ord(x), ord(y) + 1)]
        if x in ords and y in ords and ords.index(x) < ords.index(y):
            return ctx, [parts[0] + o for o in ords[ords.index(x):ords.index(y) + 1] if o != 'nonies']
    if len(parts) == 3 and parts[0].isdigit() and parts[2].isdigit() and len(parts[1]) == 1 \
            and 0 < int(parts[2]) - int(parts[0]) <= 400:
        return ctx, [parts[0] + parts[1]] + [str(k) for k in range(int(parts[0]) + 1, int(parts[2]) + 1)]
    lab = ''.join(parts)
    lab = lab if re.fullmatch(r'[IVXLC]+', lab) else lab.lower()
    return ctx, [lab]

class Law(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []            # (tag, kind)
        self.fn = 0; self.head = 0; self.skip = 0
        self.art = None            # current article site
        self.top = 'frontmatter'
        self.arts = []             # [ctx, label, subs, raw id]
        self.heads = {}            # raw id -> heading text
        self.links = []            # (site, target)
        self.texts = collections.OrderedDict()
        self.sr = ''; self.in_sr = False
        self.p_fresh = False; self.in_sup = False; self.in_dt = False; self.dt = ''

    def site(self):
        return self.art or self.top

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        kind = ''
        if tag == 'main':
            self.top = 'body'
        if tag == 'section' and a.get('id'):
            seg = a['id'].split('/')[0]
            if re.match(r'(annex|disp|decl|scope|signature|proto|app)', seg):
                self.top = seg
            elif self.top != 'frontmatter' and '/' not in a['id'] and not self.art:
                self.top = 'body'
        if tag == 'article' and a.get('id'):
            ctx, labs = art_label(a['id'])
            for lb in labs:
                self.arts.append([ctx, lb, [], a['id']])
            self.art = '%s:%s' % (ctx, labs[0]); kind = 'art'
        if tag == 'div' and 'footnotes' in (a.get('class') or ''):
            self.fn += 1; kind = 'fn'
        if tag in ('h1', 'h2', 'h3', 'h4', 'h5', 'h6'):
            self.head += 1; kind = 'head'
        if tag == 'p':
            self.p_fresh = True
            if 'srnummer' in (a.get('class') or '').split():
                self.in_sr = True
        if tag == 'sup':
            self.in_sup = True
        if tag == 'dt':
            self.in_dt = True; self.dt = ''
        if tag == 'a':
            h = a.get('href') or ''
            if h.startswith('#fn'):
                self.skip += 1; kind = 'skip'
                if not self.fn and not self.head:
                    self.texts.setdefault(self.site(), []).append('‡')
            else:
                # An "SR 101" reference links to the systematic plan and names
                # the instrument itself in data-rs-uri: that is the target.
                m = LINK.match(a.get('data-rs-uri') or '') or LINK.match(h)
                if m:
                    t = re.sub(r'/(?:de|fr|it|en|rm)(?:/[a-z\-]+)*/?$', '', m.group(2).rstrip('/'))
                    if m.group(1) == 'cc':       # a link to one dated consolidation names the instrument
                        t = re.sub(r'/\d{8}$', '', t)
                    self.links.append((self.site(), m.group(1) + '/' + t))
        if tag in BLOCK and not self.fn and not self.head:
            self.texts.setdefault(self.site(), []).append('\n')
        if tag not in VOID:
            self.stack.append((tag, kind))

    def handle_endtag(self, tag):
        while self.stack:
            t, kind = self.stack.pop()
            if kind == 'fn': self.fn -= 1
            elif kind == 'head': self.head -= 1
            elif kind == 'skip': self.skip -= 1
            elif kind == 'art': self.art = None
            if t == tag:
                break
        if tag == 'sup': self.in_sup = False
        if tag == 'p': self.in_sr = False
        if tag == 'dt':
            self.in_dt = False
            if self.art and not self.fn and self.arts:
                d = re.sub(r'\s+', '', self.dt).rstrip('.')
                if d and len(d) <= 12 and d[0].isalnum():
                    self.arts[-1][2].append('lit:' + d)
        if tag in BLOCK and not self.fn and not self.head:
            self.texts.setdefault(self.site(), []).append('\n')

    def handle_data(self, data):
        if self.in_sr:
            self.sr += data.strip()
        if self.head and self.art and self.arts and not self.skip and not self.fn:
            self.heads[self.arts[-1][3]] = self.heads.get(self.arts[-1][3], '') + data
        if self.skip or self.fn or self.head:
            return
        if self.in_dt:
            self.dt += data
        if self.art and self.in_sup and self.p_fresh and self.arts:
            d = data.strip()
            if d and len(d) <= 8:
                self.arts[-1][2].append('abs:' + d)
        if data.strip():
            self.p_fresh = False
        self.texts.setdefault(self.site(), []).append(data)

def pick_file(work, lang):
    """Latest consolidation applicable on TODAY that has HTML in lang."""
    d = os.path.join(HTML, work[3:])
    if not os.path.isdir(d):
        return None
    for v in sorted((x for x in os.listdir(d) if re.fullmatch(r'\d{8}', x) and x <= TODAY), reverse=True):
        h = os.path.join(d, v, lang, 'html')
        if os.path.isdir(h):
            fs = [f for f in os.listdir(h) if f.endswith('.html')]
            if fs:
                def suffix(f):
                    m = re.search(r'-html-(\d+)\.html$', f)
                    return int(m.group(1)) if m else 0
                return v, os.path.join(h, max(fs, key=suffix))
    return None

def parse_one(job):
    work, lang, shorts = job
    pf = pick_file(work, lang)
    if not pf:
        return None
    version, path = pf
    p = Law()
    try:
        p.feed(open(path, encoding='utf-8', errors='replace').read()); p.close()
    except Exception as e:
        return {'work': work, 'lang': lang, 'error': str(e)}
    rx = compile_lang(lang)
    has_roman = any(re.fullmatch(r'[IVXLC]+', a[1]) for a in p.arts)
    cites = []
    outside = 0
    for site, chunks in p.texts.items():
        text = re.sub(r'[ \t  ]+', ' ', ''.join(chunks))
        for line in text.split('\n'):
            for num, off in find_citations(line, lang, rx, shorts):
                if re.fullmatch(r'[IVXLC]+', num) and not has_roman:
                    continue
                if not line[:off].strip():   # a line that opens with "Art. N" is a heading
                    continue
                if ':' not in site:          # title, preamble, annex text outside any article
                    outside += 1
                    continue
                cites.append((site, num, line[max(0, off - 60):off + 90].strip()))
    # text layer (not part of the Lean data): raw id, heading, opening words
    artx, seen = [], {}
    for a in p.arts:
        if a[3] not in seen:
            body = re.sub(r'\s+', ' ', ''.join(p.texts.get('%s:%s' % (a[0], a[1]), [])).replace('‡', '')).strip()
            head = re.sub(r'\s+', ' ', p.heads.get(a[3], '')).strip()
            seen[a[3]] = [a[3], head[:200], body[:PREVIEW] + ('…' if len(body) > PREVIEW else '')]
        artx.append(seen[a[3]])
    return {'work': work, 'lang': lang, 'version': version, 'sr': p.sr, 'artx': artx,
            'arts': [a[:3] for a in p.arts], 'links': p.links, 'cites': cites, 'citesOutside': outside,
            'file': os.path.relpath(path, HTML)}

def cmd_parse():
    works = load_works()
    json.dump(works, open(os.path.join(ROOT, 'src-data', 'cache-works.json'), 'w'), ensure_ascii=False)
    json.dump(load_index(), open(os.path.join(ROOT, 'src-data', 'cache-index.json'), 'w'))
    for lang in LANGS:
        shorts = set()
        for w in works.values():
            for s in w['shorts'].get(lang, []):
                s = s.strip()
                if 2 <= len(s) <= 25 and ' ' not in s:
                    shorts.add(s); shorts.add(s.rstrip('.'))
        jobs = [(w, lang, shorts) for w, v in sorted(works.items()) if v['status'] == '0']
        with multiprocessing.Pool(int(os.environ.get('JOBS', '2'))) as pool:
            res = [r for r in pool.imap(parse_one, jobs, chunksize=20) if r]
        json.dump(res, open(os.path.join(ROOT, 'src-data', 'cache-%s.json' % lang), 'w'), ensure_ascii=False)
        print(lang, 'instruments', len(res), 'errors', sum(1 for r in res if 'error' in r), flush=True)

if __name__ == '__main__':
    if sys.argv[1:] == ['parse']:
        cmd_parse()
    elif sys.argv[1:] == ['emit']:
        from emit import cmd_emit
        cmd_emit()
    else:
        sys.exit(__doc__)
