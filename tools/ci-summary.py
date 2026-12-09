#!/usr/bin/env python3
"""Summarise a build-all.sh log as Markdown; with --check, exit 1
unless every shard under Gen/ passed.

  python3 tools/ci-summary.py <build-log> [--check]
"""
import sys, os, json, glob, shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
log = open(sys.argv[1], encoding='utf-8', errors='replace').read() if os.path.exists(sys.argv[1]) else ''
shards = sorted(os.path.basename(p) for p in glob.glob(os.path.join(ROOT, 'Gen', '*.lean')))
passed = {os.path.basename(l.split()[1]) for l in log.splitlines() if l.startswith('PASS ')}
failed = sorted({os.path.basename(l.split()[1]) for l in log.splitlines() if l.startswith('FAIL ')})
missing = sorted(set(shards) - passed - set(failed))
ok = bool(shards) and not failed and not missing and 'BUILD-ALL DONE' in log

if '--check' in sys.argv:
    if not ok:
        print('failed: %d, not checked: %d, of %d shards' % (len(failed), len(missing), len(shards)))
        sys.exit(1)
    print('all %d shards passed' % len(shards))
    sys.exit(0)

# keep the compiler output of failing shards for the artifact
out = os.path.join(ROOT, 'ci-shard-output')
os.makedirs(out, exist_ok=True)
for s in failed:
    src = '/tmp/chlaw-%s.out' % s
    if os.path.exists(src):
        shutil.copy(src, os.path.join(out, s + '.txt'))

n = lambda x: f'{x:,}'
c = json.load(open(os.path.join(ROOT, 'results', 'counts.json')))
t = c['totals']
print('## Lean verification: %s\n' % ('PASS' if ok else 'FAIL'))
print('| | |\n|---|---:|')
print('| Shards passed | %d of %d |' % (len(passed), len(shards)))
print('| Shards failed | %d |' % len(failed))
print('| Shards not checked | %d |' % len(missing))
print('| Theorems (two per instrument) | %s |' % n(t['instruments'] * 2))
print('| References checked | %s |' % n(t['cites'] + t['links']))
print('\n### What the theorems state\n')
print('| | German | French | Italian | Total |\n|---|---:|---:|---:|---:|')
for label, k in [('Instruments', 'instruments'), ('Articles', 'articles'),
                 ('Article citations checked', 'cites'), ('Links checked', 'links'),
                 ('Links that resolve to nothing', 'linkFaults'),
                 ('Citations of a missing article', 'citeFaults'),
                 ('of which domestic, within range', 'citeFaults_domestic-withinRange')]:
    print('| %s | %s | %s | %s | %s |' % (label, n(c['de'].get(k, 0)), n(c['fr'].get(k, 0)), n(c['it'].get(k, 0)), n(t.get(k, 0))))
print('\nA pass means the kernel recomputed every fault list and it matched the committed one. '
      'Fault lists: `results/faults-links.csv`, `results/faults-cites.csv` (in the run artifact and the repo).')
for title, items in (('Failed shards', failed), ('Shards not checked', missing)):
    if items:
        print('\n### %s\n' % title)
        for s in items[:50]:
            print('- `Gen/%s`' % s)
            p = '/tmp/chlaw-%s.out' % s
            if title == 'Failed shards' and os.path.exists(p):
                print('\n```\n%s\n```' % open(p, errors='replace').read()[:1500])
