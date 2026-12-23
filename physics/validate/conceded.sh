#!/bin/bash
# usage: conceded.sh '<P_JSON>' [games per process] label
cd "$(dirname "$0")"; D=$(mktemp -d); for i in 1 2 3 4; do P_JSON="${1:-{\}}" SEED=$((i + ${SEEDS:-0})) node conceded.js ${2:-2} > $D/$i & done; wait
echo "== $3"; cat $D/* | python3 -c "
import sys,json,collections
C=collections.Counter; R=[json.loads(l) for l in sys.stdin]; G=sum(r.get('games',0) for r in R); R=[r for r in R if 'out' in r]; med=lambda x:sorted(x)[len(x)//2] if x else 0
go=[r for r in R if r['out']=='goal']; sv=[r for r in R if r['out']=='saved']
print(f'{len(R)/G:.1f} balls on their way in a game: goals {len(go)/G:.1f}, saved {len(sv)/G:.1f}, went out {sum(r[\"out\"]==\"out\" for r in R)/G:.1f} | save rate {100*len(sv)/max(1,len(sv)+len(go)):.0f}%')
for n,a,b in (('under 0.5 s',0,.5),('0.5-1 s',.5,1),('1-1.6 s',1,1.6),('over 1.6 s',1.6,9)):
  x=[r for r in R if a<=r['tg']<b and r['out']!='out']; g=[r for r in x if r['out']=='goal']
  if x: print(f'   time to react {n:12s} {len(x)/G:4.1f} a game, saved {100*(1-len(g)/len(x)):3.0f}% | goals: nearest defender from the spot',med([r['D'][0]['d'] for r in g]),'his boost',med([r['D'][0]['b'] for r in g]),'closest he came',med([r['near'] for r in g]),'height',med([r['z'] for r in g]),'doing',C(r.get('nm') for r in g).most_common(5))"; rm -r $D
