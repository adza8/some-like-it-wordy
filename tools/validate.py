"""Independent check of every puzzle: rebuild the grid from the word list and confirm
that every run of 2+ letters, across and down, is exactly one listed word, the grid is
connected, every word fits the letters, and the root (all letters) is in the grid."""
import json, sys, glob, collections
bad = collections.Counter(); total = 0
for f in sorted(glob.glob('pool_*.json')):
    for i, p in enumerate(json.load(open(f))):
        total += 1
        g = {}
        ok = True
        for w, x, y, d in p['w']:
            for k, c in enumerate(w):
                q = (x + k, y) if d == 'a' else (x, y + k)
                if g.get(q, c) != c: ok = False; bad['clash'] += 1
                g[q] = c
        listed = {(w, x, y, d) for w, x, y, d in p['w']}
        runs = set()
        for d, (dx, dy) in (('a', (1, 0)), ('d', (0, 1))):
            for (x, y) in g:
                if (x - dx, y - dy) in g: continue
                s = ''; cx, cy = x, y
                while (cx, cy) in g: s += g[(cx, cy)]; cx += dx; cy += dy
                if len(s) > 1: runs.add((s, x, y, d))
        if runs != listed: bad['stray-run'] += 1; ok = False
        # connectivity
        start = next(iter(g)); seen = {start}; st = [start]
        while st:
            x, y = st.pop()
            for n in ((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
                if n in g and n not in seen: seen.add(n); st.append(n)
        if len(seen) != len(g): bad['disconnected'] += 1
        lc = collections.Counter(p['l'])
        for w, *_ in p['w']:
            if any(collections.Counter(w)[c] > lc[c] for c in w): bad['letters'] += 1
        if not any(sorted(w) == sorted(p['l']) for w, *_ in p['w']): bad['no-root'] += 1
        ws = [w for w, *_ in p['w']]
        if len(ws) != len(set(ws)): bad['dupe'] += 1
        xs = [q[0] for q in g]; ys = [q[1] for q in g]
        if min(xs) != 0 or min(ys) != 0 or max(xs) + 1 != p['gw'] or max(ys) + 1 != p['gh']: bad['bbox'] += 1
print('puzzles', total, 'problems', dict(bad) or 'none')
