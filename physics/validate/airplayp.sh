#!/bin/bash
cd /home/user/rl-esports-sim/physics/validate
for sd in 1 2 3 4; do P_JSON="$1" SEED=$sd node airplaysim.js ${2:-2} & done | python3 -c "
import sys,json
r=[json.loads(l) for l in sys.stdin if l.strip()]
print('$1',{k:round(sum(x[k] for x in r)/len(r),2) for k in r[0]})"
