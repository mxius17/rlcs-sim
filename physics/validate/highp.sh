#!/bin/bash
# pooled high-ball climbs per minute (4 parallel runs). usage: highp.sh '<P_JSON>' [games each]
cd /home/user/rl-esports-sim/physics/validate
for sd in 1 2 3 4; do P_JSON="$1" SEED=$sd node highsim.js ${2:-2} & done | python3 -c "
import sys,json
r=[json.loads(l) for l in sys.stdin if l.strip()]
print('$1','climbs/min',round(sum(x['climbsPerMin'] for x in r)/len(r),2),'climbs',sum(x['climbs'] for x in r))"
