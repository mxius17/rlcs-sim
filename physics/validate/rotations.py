import sys, json, collections
C = collections.Counter; R = [json.loads(l) for l in sys.stdin]; Q = C()
for r in R:
    if 'games' in r: Q.update(r)
R = [r for r in R if 'ball' in r and 'last' in r and 'thenR' in r]; G = Q['games']; n = Q['n']; med = lambda x: sorted(x)[len(x)//2] if x else 0
print(f"{Q['goals']/G:.1f} goals a game, {100*Q['goalsNone']/max(1,Q['goals']):.0f}% with nobody behind the ball in the 2 s before | nobody behind the ball {100*Q['none']/n:.1f}% of the time ({100*Q['noneOwn']/max(1,Q['own']):.1f}% with it in our half), {Q['breaks']/G:.1f} breaks a game | two at the ball {100*Q['dbl']/n:.1f}%, two up {100*Q['dblAir']/n:.1f}% | role changes {Q['swaps']/G:.0f}")
print('  the last man 2.5 s before a break:', C(r['last'] for r in R).most_common(), 'gap to the ball', med([r['gap'] for r in R]), 'how far up', med([r['y'] for r in R]), 'ours last', f"{100*sum(r['ours'] for r in R)/max(1,len(R)):.0f}%")
print('  doing:', C(r['last']+':'+str(r['m']).split('+')[0] for r in R).most_common(12))
print('  a second later:', C(r['thenR']+':'+str(r['thenM']).split('+')[0] for r in R).most_common(10))
