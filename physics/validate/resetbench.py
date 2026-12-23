import sys, json, collections, os
Q = collections.Counter()
for l in sys.stdin: Q.update(json.loads(l))
n = Q['n']
print(os.environ.get('LABEL', '') + ':', n, 'dribbles | goals', f"{100*Q['goal']/n:.0f}% | {Q['tch']/n:.1f} touches, carried {Q['ct']/n:.2f} s for {Q['gain']/n:.0f}, ball at {Q['vm']/n:.0f} at the end", '| went for a reset', Q['tried'], ', got it', Q['reset'], '| flip shots', Q['flip'], ', scored', Q['goalFlip'], '| goals with a reset in it', Q['goalReset'])
