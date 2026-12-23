#!/bin/bash
# usage: [OLD=file] versus.sh '<params new>' '<params other>' [games per process] label   (SEEDS=n: other games)
cd "$(dirname "$0")"; D=$(mktemp -d); for i in 1 2 3 4; do A_JSON="${1:-{\}}" B_JSON="${2:-{\}}" SEED=$((i + ${SEEDS:-0})) node versus.js ${3:-3} > $D/$i & done; wait
cat $D/* | python3 -c "
import sys,json; R=[json.loads(l) for l in sys.stdin]; G=sum(r['games'] for r in R); s=lambda k,i:sum(r[k][i] for r in R)
print('$4: ' + f\"{G} games | won {s('wins',0)} lost {s('wins',1)} | goals {s('goals',0)/G:.2f} : {s('goals',1)/G:.2f} a game | shots {s('shots',0)/G:.1f} : {s('shots',1)/G:.1f} | touches {s('touches',0)/G:.0f} : {s('touches',1)/G:.0f} | ball in their half {100*sum(r['half'] for r in R)/sum(r['n'] for r in R):.0f}%\")"; rm -r $D
