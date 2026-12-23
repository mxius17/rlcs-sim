#!/bin/bash
# usage: whiffs.sh '<P_JSON>' [games per process] label   (SEEDS=n: other games)
cd "$(dirname "$0")"; D=$(mktemp -d); for i in 1 2 3 4; do P_JSON="${1:-{\}}" SEED=$((i + ${SEEDS:-0})) node whiffs.js ${2:-2} > $D/$i & done; wait
echo "== $3"; cat $D/* | python3 -c "
import sys,json,collections
C=collections.Counter; R=[json.loads(l) for l in sys.stdin]; G=sum(r.get('games',0) for r in R); T=sum(r.get('touches',0) for r in R); R=[r for r in R if 'gap' in r]
own=[r for r in R if not r['other']]; f=lambda c:{str(k):round(v/G,1) for k,v in c.most_common(14)}
att=[r for r in own if r['role'] in('attack','save') or r['mode'] in('aerial','jumpshot','dodge','carry')]
print(f'{T/G:.0f} touches a game | goes past the ball {len(R)/G:.1f}: nobody else touched it {len(own)/G:.1f} (its own job {len(att)/G:.1f}), an opponent just had {sum(r[\"other\"]==\"opp\" for r in R)/G:.1f}, a mate just had {sum(r[\"other\"]==\"mate\" for r in R)/G:.1f}')
print('   own-job misses by what it was doing',f(C(r['mode'] for r in att)))
print('   on the ground:',f(C(('ball over it' if r['bz']-r['cz']>190 else 'beside it' if abs(r['l'][1])>110 else 'short/behind') for r in att if r['gnd'])),' in the air:',f(C(('under it' if r['l'][2]>125 else 'over it' if r['l'][2]<-100 else 'beside it' if abs(r['l'][1])>110 else 'ahead/behind') for r in att if not r['gnd'])))
if '${RAW}': json.dump(att,open('${RAW}','w'))"
rm -r $D
