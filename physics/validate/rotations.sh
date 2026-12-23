#!/bin/bash
# usage: rotations.sh '<P_JSON>' [games per process] label   (SEEDS)
cd "$(dirname "$0")"; D=$(mktemp -d); for i in 1 2 3 4; do P_JSON="${1:-{\}}" SEED=$((i + ${SEEDS:-0})) node rotations.js ${2:-3} > $D/$i & done; wait
echo "== $3"; cat $D/* | tee ${RAW:-/dev/null} | python3 rotations.py; rm -r $D
