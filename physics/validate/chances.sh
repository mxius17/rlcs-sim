#!/bin/bash
# usage: chances.sh '<P_JSON>' [games per process] label -> what becomes of the chances in front of goal
cd "$(dirname "$0")"; D=$(mktemp -d); for i in 1 2 3 4; do P_JSON="$1" SEED=$i node chances.js ${2:-2} > $D/$i & done; wait
echo "== $3"; cat $D/* | python3 -c "
import sys,json,collections
R=[json.loads(l) for l in sys.stdin]; g=4*${2:-2}; med=lambda x: sorted(x)[len(x)//2] if x else 0
print(f'{len(R)/g:.1f} chances a game:',{k:f'{v/g:.1f}' for k,v in collections.Counter(r['how'] for r in R).most_common()})
m=[min([a for a in r['att'] if not a['last']],key=lambda a:a['d']) for r in R]
print('   nearest teammate',med([x['d'] for x in m]),'boost',med([x['b'] for x in m]),'| within 1800:',f\"{100*sum(x['d']<1800 for x in m)//len(m)}%\",'| doing',collections.Counter(x.get('mode') for x in m).most_common(6))"
rm -r $D
