#!/bin/bash
# pooled wall-play stats. usage: wallp.sh '<P_JSON>' [games each] ['<RLU_CFG>']
cd /home/user/rl-esports-sim/physics/validate
CFG="${3:-}"; [ -z "$CFG" ] && CFG='{}'
for sd in 1 2 3 4; do P_JSON="$1" RLU_CFG="$CFG" SEED=$sd node wallsim.js ${2:-2} & done | python3 -c "
import sys,json
r=[json.loads(l) for l in sys.stdin if l.strip()]
print('$1 $CFG',{k:round(sum(x[k] for x in r)/len(r),3) for k in r[0]})"
