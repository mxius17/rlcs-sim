#!/bin/bash
# usage: shots.sh '<P_JSON>' label -> aershot.js (40 centres) over three seeds
cd "$(dirname "$0")"; for sd in 11 23 37; do SEED=$sd P_JSON="$1" timeout 55 node aershot.js 40 | tail -1; done | tr -d '|' | awk -v n="$2" '{split($3,a,"/"); s+=a[1]; split($6,b,"/"); t+=b[1]; split($8,c,"/"); g+=c[1]; split($10,d,"/"); f+=d[1]; m+=d[2]} END {printf "%-10s met %d on target %d goals %d of 120 | nose-first %d/%d\n",n,s,t,g,f,m}'
