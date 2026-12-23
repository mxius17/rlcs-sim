#!/bin/bash
# usage: commits.sh '<P_JSON>' [games per process] [label] -> commitments and own goals over 4 parallel runs, per 5-minute game
cd "$(dirname "$0")"; J="${1:-{\}}"; D=$(mktemp -d)
for sd in 1 2 3 4; do SEED=$sd P_JSON="$J" node commits.js ${2:-2} > $D/$sd.json 2> $D/$sd.err & done; wait
python3 - "$D" "${3:-$J}" <<'PY'
import json,sys,glob,os
D,lab=sys.argv[1:]; T={}; C={}; O={}; W={}
for f in sorted(glob.glob(D+'/*.json')):
    try: q=json.load(open(f))
    except Exception: print('FAILED', open(f[:-4]+'err').read()[:600]); continue
    for k,v in q.items():
        if isinstance(v,(int,float)): T[k]=T.get(k,0)+v
    for k,o in q['C'].items():
        c=C.setdefault(k,dict(n=0,hit=0,beaten=0,miss=0)); [c.__setitem__(x,c[x]+o[x]) for x in c]
    for k,v in q['backBy'].items(): W[k]=W.get(k,0)+v
    for k,v in q['ownBy'].items(): O[k]=O.get(k,0)+v
g=T['secs']/300; r=lambda x: round(x/g,2)
n=sum(c['n'] for c in C.values()); 
print(f"{lab}: {T['games']} games | goals {r(T['goals'])} own {r(T['own'])} (made {r(T['ownMade'])}) | shots {r(T['shots'])} | turned at own goal {r(T['back'])} | touches {round(T['touches']/g)} | commits {round(n/g)} hit {round(100*sum(c['hit'] for c in C.values())/n)}% clean miss {round(100*sum(c['miss'] for c in C.values())/n)}%")
for k,c in sorted(C.items(),key=lambda x:-x[1]['n']): print(f"    {k:18s} {round(c['n']/g,1):6} per game  hit {round(100*c['hit']/c['n']):3}%  beaten {round(100*c['beaten']/c['n']):3}%  miss {round(100*c['miss']/c['n']):3}%")
print('    turned at own goal by:',dict(sorted(W.items(),key=lambda x:-x[1])))
print('    own goals made by:',dict(sorted(O.items(),key=lambda x:-x[1])))
PY
rm -r "$D"
