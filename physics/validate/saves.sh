#!/bin/bash
# saves.sh collect dir games | saves.sh run dir label json [label json ...]: every setting on the same shots (four files)
cd "$(dirname "$0")"; m=$1; d=$2; shift 2
if [ $m = collect ]; then for i in 1 2 3 4; do SEED=$i node saves.js collect $d/shots$i.json $1 & done; wait; exit; fi
while [ $# -gt 0 ]; do for i in 1 2 3 4; do P_JSON="$2" node saves.js run $d/shots$i.json > $d/out$i 2> $d/err$i & done; wait
[ $(cat $d/out? | grep -c '^{') = 4 ] || { echo "$1: CRASHED, not counted"; grep -h Error $d/err? | sort -u | head -3; shift 2; continue; }
cat $d/out? | grep '^{' | python3 -c "
import sys,json,collections; C=collections.defaultdict(lambda:[0,0])
for l in sys.stdin:
  for k,(n,s) in json.loads(l).items(): C[k][0]+=n; C[k][1]+=s
n=sum(v[0] for v in C.values()); s=sum(v[1] for v in C.values()); print('$1'.ljust(22),f'kept out {100*s/n:.1f}% of {n}  |','  '.join(f'{k} {100*C[k][1]/C[k][0]:.0f}% of {C[k][0]}' for k in ('<0.6s','0.6-1s','1-1.6s','>1.6s') if k in C))"; shift 2; done
