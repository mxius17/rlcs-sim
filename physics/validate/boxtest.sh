#!/bin/bash
# usage: boxtest.sh '<P_JSON>' [games per proc] -> goals, shots, saves per team over 4 parallel 3v3 85-85 runs
cd /home/user/rl-esports-sim/physics/validate
for sd in 201 202 203 204; do P_JSON="$1" node physgames.js 3 85 85 ${2:-6} $sd & done | python3 -c "
import sys,json
g=[json.loads(l) for l in sys.stdin if l.strip()]; n=len(g); gl=sum(x['ga']+x['gb'] for x in g)/n; sh=sum(sum(x['sh']) for x in g)/n/2; sv=sum(sum(x['sv']) for x in g)/n/2
print('$1','n',n,'goals',round(gl,2),'shots/team',round(sh,2),'saves/team',round(sv,2),'shooting%',round(100*gl/2/sh),'ot',round(sum(x['ot'] for x in g)/n,2))"
