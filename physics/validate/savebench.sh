#!/bin/bash
# usage: savebench.sh '<P_JSON>' label [shots per process]
cd "$(dirname "$0")"; for i in 1 2 3 4; do SEED=$i P_JSON="${1:-{\}}" node savebench.js ${3:-32} & done | python3 -c "
import sys,re,collections
T=collections.OrderedDict(); ms=[]
for l in sys.stdin:
  ms+=[float(x) for x in re.findall(r'look ([\d.]+)',l)]
  for k,s,n,p,w in re.findall(r'([\w<>.]+): saved (\d+)% of (\d+), plan seen (\d+) worked (\d+)%',l):
    t=T.setdefault(k,[0,0,0,0]); n=int(n);p=int(p); t[0]+=n; t[1]+=int(s)*n/100; t[2]+=p; t[3]+=int(w)*p/100
print('$2:',' | '.join(f'{k} saved {100*t[1]/t[0]:.0f}% of {t[0]}, seen {t[2]} worked {100*t[3]/max(1,t[2]):.0f}%' for k,t in sorted(T.items())),'| ms',max(ms or [0]))"
