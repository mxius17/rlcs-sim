#!/bin/bash
# pooled aerial aim accuracy: 4 parallel runs. usage: airaimp.sh '<P_JSON>' [games each]
cd /home/user/rl-esports-sim/physics/validate
for sd in 1 2 3 4; do P_JSON="$1" SEED=$sd node airaim.js ${2:-2} & done | python3 -c "
import sys,re
t=0;h=[];w=0
for l in sys.stdin:
  m=re.search(r'aerial touches (\d+) .* 25/50/75/90 ([\d,]+) deg \| within 15deg ([\d.]+)',l)
  if m: n=int(m.group(1)); t+=n; h.append((n,int(m.group(2).split(',')[1]))); w+=n*float(m.group(3))
print('$1','aerial touches',t,'median err ~',round(sum(n*x for n,x in h)/max(1,t)),'within15',round(w/max(1,t),2))"
