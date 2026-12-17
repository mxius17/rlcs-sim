#!/bin/bash
# shot outcomes by distance over 4 x N 3v3 games. usage: shotdist.sh '<P_JSON>' [N]
cd /home/user/rl-esports-sim/physics/validate
F=/tmp/claude-0/-home-user/07b63bc9-b291-5b0f-86dc-bd3a34d95a4b/scratchpad/shotlog_$$.jsonl
for sd in 301 302 303 304; do P_JSON="$1" SHOTLOG=1 node physgames.js 3 85 85 ${2:-6} $sd & done > $F; wait
python3 - $F <<'PY'
import json,sys
from collections import Counter
sh=[];G=0
for l in open(sys.argv[1]):
    if l.strip(): d=json.loads(l); sh+=d['shots']; G+=1
print('games',G,'shots',len(sh))
for lo,hi in [(0,1500),(1500,3000),(3000,5000),(5000,12000)]:
    b=[x for x in sh if lo<=x['d']<hi]; c=Counter(x.get('out','none') for x in b)
    print(f'  dist {lo}-{hi}: n {len(b)}', dict(c))
PY
rm -f $F
