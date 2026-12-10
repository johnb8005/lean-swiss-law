#!/usr/bin/env python3
"""Write text/<lang>-NNN.jsonl.gz from the parse cache: for every article
its Fedlex anchor id, its heading and its opening words. The Lean data
holds structure only; this layer lets the site show what an article says
and link to it. One JSON line per instrument, aligned with `articles`.
"""
import os, json, gzip, glob
from emit import sr_key
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def main():
    out = os.path.join(ROOT, 'text'); os.makedirs(out, exist_ok=True)
    for f in glob.glob(os.path.join(out, '*.jsonl.gz')):
        os.remove(f)
    for lang in ('de', 'fr', 'it'):
        data = [r for r in json.load(open(os.path.join(ROOT, 'src-data', 'cache-%s.json' % lang), encoding='utf-8')) if 'error' not in r]
        data.sort(key=lambda r: (sr_key(r['sr']), r['work']))
        n = 0
        for k in range(0, len(data), 250):
            path = os.path.join(out, '%s-%03d.jsonl.gz' % (lang, k // 250))
            with gzip.GzipFile(path, 'wb', mtime=0) as g:
                for r in data[k:k + 250]:
                    ids, heads, pre = zip(*r['artx']) if r['artx'] else ((), (), ())
                    g.write((json.dumps({'eli': r['work'], 'ids': ids, 'heads': heads, 'previews': pre},
                                        ensure_ascii=False, separators=(',', ':')) + '\n').encode())
            n += 1
        print(lang, n, 'files')
if __name__ == '__main__':
    import sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    main()
