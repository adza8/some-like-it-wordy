import json,sys
P=json.load(open(sys.argv[1]))
for p in P[:int(sys.argv[2])]:
    g=[['·']*p['gw'] for _ in range(p['gh'])]
    for w,x,y,d in p['w']:
        for i,c in enumerate(w):
            if d=='a': g[y][x+i]=c
            else: g[y+i][x]=c
    print(p['l'], [w[0] for w in p['w']], 'flav:',p['f'])
    print('\n'.join(' '.join(r) for r in g)); print()
