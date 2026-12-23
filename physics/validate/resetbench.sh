#!/bin/bash
# usage: [FAR=1] resetbench.sh '<P_JSON>' label [tries per process]   (FAR: long dribbles from midfield)
cd "$(dirname "$0")"; for i in 1 2 3 4; do SEED=$i P_JSON="${1:-{\}}" node resetbench.js ${3:-25} & done | LABEL="$2" python3 resetbench.py
