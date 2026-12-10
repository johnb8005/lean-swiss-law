# Reproduce this repo from the sources

Nothing generated here was typed by hand, except the conversion code.

## Sources

1. `github.com/droid-f/fedlex`: the JSON metadata of every Fedlex
   object (Classified Compilation, Official Compilation, Federal
   Gazette, treaties), crawled from `fedlex.data.admin.ch`.
2. `github.com/droid-f/fedlex-assets`: the HTML manifestations of
   the Classified Compilation, same crawler.

Both were cloned on Dec 8, 2026. They are mirrors, not the official
endpoint. This build could not reach `fedlex.data.admin.ch` directly,
so the mirror is what was formalized. Anyone with access to Fedlex
can swap in the official files: the layout is the ELI path.

## Steps

```sh
mkdir -p src-data
git clone --depth 1 https://github.com/droid-f/fedlex        src-data/fedlex         # about 5 GB on disk
git clone --depth 1 https://github.com/droid-f/fedlex-assets src-data/fedlex-assets  # about 8 GB on disk

python3 tools/generate.py parse   # about 90 seconds on 2 cores
python3 tools/generate.py emit    # ChLaw/Index.lean, Gen/*.lean, results/*
(cd tools && python3 textlayer.py)  # text/: article anchors, headings, opening words
python3 tools/metadata.py         # results/metadata.json: titles, types, systematic plan
python3 tools/readme.py          # README.md from results/counts.json (after the build)

sh tools/build-all.sh 2           # library, then every shard, 2 at a time
```

`CHLAW_ASOF=YYYYMMDD` sets the day whose consolidation is taken
(default 20261208). `src-data/` is not committed.

## Toolchain

Lean 4.23.0, core Lean only, no Mathlib. Python 3 standard library
only. On the build machine (2 cores, 8 GB) the index builds in about
two minutes and a shard checks in about 13 seconds.

## The site

Needs Bun 1.4.5. The data is made from the committed files, no mirror.

```sh
python3 tools/export_site.py site/public/data
cd site && bun install && bun run build      # writes site/dist
```
