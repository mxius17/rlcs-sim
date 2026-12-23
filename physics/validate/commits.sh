#!/bin/bash
# usage: commits.sh '<P_JSON>' [games per process] [label] -> commitments and own goals over 4 parallel runs, per 5-minute game
cd "$(dirname "$0")"; J="${1:-{\}}"; D=$(mktemp -d)
for sd in 1 2 3 4; do SEED=$((sd + ${SEEDS:-0})) P_JSON="$J" node commits.js ${2:-2} > $D/$sd.json 2> $D/$sd.err & done; wait
python3 - "$D" "${3:-$J}" <<'PY'
import json,sys,glob,os
D,lab=sys.argv[1:]; T={}; C={}; O={}; W={}; E={}; Z={}
for f in sorted(glob.glob(D+'/*.json')):
    try: q=json.load(open(f))
    except Exception: e=open(f[:-4]+'err').read(); open('/tmp/commits-crash.txt','w').write(e); print('FAILED', e[-600:]); continue
    for k,v in q.items():
        if isinstance(v,(int,float)): T[k]=T.get(k,0)+v
    for k,o in q['C'].items():
        c=C.setdefault(k,dict(n=0,hit=0,beaten=0,miss=0)); [c.__setitem__(x,c[x]+o[x]) for x in c]
    for k,v in q['zone'].items(): z=Z.setdefault(k,[0,0]); z[0]+=v[0]; z[1]+=v[1]
    for k,v in q['carryEnd'].items(): E[k]=E.get(k,0)+v
    for k,v in q['backBy'].items(): W[k]=W.get(k,0)+v
    for k,v in q['ownBy'].items(): O[k]=O.get(k,0)+v
g=T['secs']/300; r=lambda x: round(x/g,2)
n=sum(c['n'] for c in C.values()); 
print(f"{lab}: {T['games']} games | goals {r(T['goals'])} own {r(T['own'])} (made {r(T['ownMade'])}) | shots {r(T['shots'])} | turned at own goal {r(T['back'])} | touches {round(T['touches']/g)} | commits {round(n/g)} hit {round(100*sum(c['hit'] for c in C.values())/n)}% clean miss {round(100*sum(c['miss'] for c in C.values())/n)}%")
print(f"    AIR: aerials {round(C.get('aerial',dict(n=0))['n']/g,1)} connecting {round(C.get('aerial',dict(hit=0))['hit']/g,1)} | air touches {round(T['airTouch']/g)} | air dribbles 2+ {r(T['drib2'])}  3+ {r(T['drib3'])}  5+ {r(T['drib5'])} | cars flying {round(T['airSecs']/g)}s | ball high {round(T['highSecs']/g)}s")
p=lambda a,b: f"{round(100*T[a]/max(1,T[b]))}%"
print(f"    EFFECT: air dribbles -> shot {p('drShot','dr')} goal {p('drGoal','dr')} kept {round(100*T['drKept']/max(1,T['drKept']+T['drLost']))}% gain {round(T['drGain']/max(1,T['drKept']+T['drLost']))}uu | first air touches on target {p('aerShot','aerHit')} | goals from air play {r(T['airGoals'])} | first man dry under a high ball {p('noBoostHigh','high1')} | carries end: {dict(sorted(E.items(),key=lambda x:-x[1]))}")
for k,c in sorted(C.items(),key=lambda x:-x[1]['n']): print(f"    {k:18s} {round(c['n']/g,1):6} per game  hit {round(100*c['hit']/c['n']):3}%  beaten {round(100*c['beaten']/c['n']):3}%  miss {round(100*c['miss']/c['n']):3}%")
print('    air touches by distance to their goal (per game, on target):', {k:f'{round(v[0]/g,1)} {round(100*v[1]/v[0])}%' for k,v in Z.items()})
print('    turned at own goal by:',dict(sorted(W.items(),key=lambda x:-x[1])))
print('    own goals made by:',dict(sorted(O.items(),key=lambda x:-x[1])))
PY
rm -r "$D"
