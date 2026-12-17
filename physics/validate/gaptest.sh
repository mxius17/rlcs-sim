#!/bin/bash
# usage: gaptest.sh '<P_JSON>' NP RA RB gamesPerProc  -> win rate of A and goals over 4 parallel runs
cd /home/user/rl-esports-sim/physics/validate
for sd in 101 102 103 104; do P_JSON="$1" node physgames.js $2 $3 $4 $5 $sd & done | python3 -c "
import sys,json
g=[json.loads(l) for l in sys.stdin if l.strip()]
n=len(g); w=sum(x['ga']>x['gb'] for x in g); goals=sum(x['ga']+x['gb'] for x in g)/n
print('$1', '$2v$2 $3-$4', 'n',n,'winA',round(w/n,3),'goals',round(goals,2),'ot',round(sum(x['ot'] for x in g)/n,2))"
