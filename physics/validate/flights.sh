#!/bin/bash
# usage: flights.sh '<P_JSON>' label -> aerflight.js over two seeds, one line
cd "$(dirname "$0")"; for sd in 1 2; do SEED=$sd P_JSON="$1" timeout 55 node aerflight.js 100; done | awk -v n="$2" '{split($2,a,"/"); w+=a[1]; h+=$4; split($9,d,"/"); dh+=d[1]; dn+=d[2]; split($12,e,"/"); sh+=e[1]; sn+=e[2]} END {printf "%-14s went %d hit %d (%d%%) dribble %d/%d strike %d/%d\n",n,w,h,100*h/w,dh,dn,sh,sn}'
