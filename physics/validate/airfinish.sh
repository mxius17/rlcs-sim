#!/bin/bash
# usage: airfinish.sh '<P_JSON>' [games per process] label   (SEEDS)
cd "$(dirname "$0")"; D=$(mktemp -d); for i in 1 2 3 4; do P_JSON="${1:-{\}}" SEED=$((i + ${SEEDS:-0})) node airfinish.js ${2:-3} > $D/$i & done; wait
echo "== $3"; cat $D/* | tee ${RAW:-/dev/null} | python3 -c "
import sys,json,collections
C=collections.Counter; R=[json.loads(l) for l in sys.stdin]; G=sum(r.get('games',0) for r in R); R=[r for r in R if 'm' in r]; med=lambda x:sorted(x)[len(x)//2] if x else 0
def row(n,x):
  k=max(1,len(x)); on=[r for r in x if r['res']=='on']
  print(f'{n:22s}{len(x)/G:5.1f} a game | on target {100*len(on)/k:3.0f}% wide {100*sum(r[\"res\"]==\"wide\" for r in x)/k:3.0f}% over {100*sum(r[\"res\"]==\"over\" for r in x)/k:3.0f}% short {100*sum(r[\"res\"]==\"short\" for r in x)/k:3.0f}% away {100*sum(r[\"res\"]==\"away\" for r in x)/k:3.0f}% | goals {sum(r[\"how\"]==\"goal\" for r in x)/G:.2f} a game ({100*sum(r[\"how\"]==\"goal\" for r in on)/max(1,len(on)):.0f}% of those on target) | speed after',med([r['sp'] for r in x]),'opp near',f'{100*sum(r[\"opp\"]<500 for r in x)/k:.0f}%')
row('all',R)
for a,b in ((0,1500),(1500,3000),(3000,4500)): row(f'  {a}-{b}',[r for r in R if a<=r['gd']<b])
for m,_ in C(r['m'] for r in R).most_common(9): row('  '+m,[r for r in R if r['m']==m])
print('   then:',C(r['how'] for r in R).most_common())"; rm -r $D
