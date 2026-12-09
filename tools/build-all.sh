#!/bin/sh
# Build the library (Basic, Index), then kernel-check every generated
# shard. A shard passes when `lake env lean <shard>` exits 0: every
# `by decide` theorem in it has been checked by the Lean kernel.
# Usage: sh tools/build-all.sh [jobs]   (default 1)
set -e
cd "$(dirname "$0")/.."
JOBS="${1:-1}"
lake build ChLaw
ls Gen/*.lean | xargs -P "$JOBS" -I{} sh -c 'lake env lean "{}" > "/tmp/chlaw-$(basename {}).out" 2>&1 && echo "PASS {}" || echo "FAIL {}"'
echo "BUILD-ALL DONE"
