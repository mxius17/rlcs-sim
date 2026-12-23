#!/bin/bash
# usage: [N=160] dribbles.sh '<P_JSON inner>' label -> airdribble.js (every pop a dribble) in one line; a crash keeps its output
cd "$(dirname "$0")"; F=$(mktemp); P_JSON="{\"carryShare\":1${1:+,$1}}" timeout 100 node airdribble.js ${N:-160} > $F 2>&1
grep -q "^goals" $F && { echo "$2 | $(tail -1 $F | cut -c1-200)"; rm $F; } || echo "$2 | FAILED, see $F"
