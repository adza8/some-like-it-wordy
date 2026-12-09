"""Crossword puzzle generator for the letter-circle word game.

For each style (H = Hemingway, D = Dickens, S = Shakespeare) and difficulty (1-3)
it picks root words, finds every grid-worthy word inside them, lays out a
compact connected crossword and keeps the best layout. Output: one JSON pool
per style/difficulty.
"""
import json, random, sys, collections, zlib, multiprocessing as mp

D = json.load(open('words.json'))
W, T = D['W'], D['tiers']
STYLE_TAGS = {'H': {'core'}, 'D': {'core', 'lit'}, 'S': {'core', 'bard'}}
EXTRA = {'H': None, 'D': 'lit', 'S': 'bard'}

# difficulty: letters, word-count range, min modern freq for core words,
# max "flavour" (literary/archaic) words, max grid width/height
DIFF = {
    1: dict(L=5, n=(4, 6), core_m=3.3, extra=1, minlen=3, maxw=6, maxh=6, max3=3),
    2: dict(L=6, n=(6, 8), core_m=2.8, extra=3, minlen=3, maxw=8, maxh=8, max3=3),
    3: dict(L=7, n=(8, 11), core_m=2.3, extra=4, minlen=3, maxw=9, maxh=9, max3=2),
}

def counts(w):
    return collections.Counter(w)

def fits(w, rc):
    c = counts(w)
    return all(rc[k] >= v for k, v in c.items())

def kind(w, style):
    t = set(T[w])
    x = EXTRA[style]
    if x and x in t:
        return x            # period flavour wins, even for familiar words
    return 'core' if 'core' in t else None

def period_ok(w, style):
    # keep anachronisms (selfie, app) out of Victorian / Shakespearean grids
    if style == 'D': return W[w]['d'] >= 1.5
    if style == 'S': return W[w]['s'] > 0 or W[w]['d'] >= 2.5
    return True

import warnings; warnings.filterwarnings('ignore')
from nltk.corpus import wordnet as wn
# one word per family: use / uses / used / user / users all share the root "use"
_fam = {}
def family(w):
    if w in _fam: return _fam[w]
    cands = {w}
    for pos in (wn.NOUN, wn.VERB, wn.ADJ):
        b = wn.morphy(w, pos)
        if b: cands.add(b)
    base = min(cands, key=len)
    for suf in ('ers', 'er', 'est', 'ly', 'ness'):
        if base.endswith(suf) and len(base) - len(suf) >= 3:
            for stem in (base[:-len(suf)], base[:-len(suf)] + 'e'):
                if stem in W: base = stem; break
    _fam[w] = base
    return base
def inflected(w):
    return family(w) != w
def plural(w):
    return w.endswith('s') and inflected(w) and not w.endswith('ss')
SUFFIXES = ('s', 'es', 'd', 'ed', 'r', 'er', 'ly', 'y')
def double(a, b):
    return family(a) == family(b) or any(a == b + x or b == a + x for x in SUFFIXES)
# light, dull words nobody is pleased to find
DULL = set("""get gets got let lets put puts set sets yet use uses used has had was are its see sees saw say says
said did does done one ones two six ten man men out off own any all can may due via set get the and she her his him
our you who why how now new old day way too too may might must went goes gone come came tie ties per non pre""".split())

def eligible(w, style, cfg):
    if not period_ok(w, style): return False
    k = kind(w, style)
    if k == 'core':
        return W[w]['m'] >= cfg['core_m'] or (EXTRA[style] in T[w] if EXTRA[style] else False)
    return k is not None

# ---------------------------------------------------------------- layout
def try_layout(words, rng, maxw, maxh):
    """Greedy placement with randomness. Returns (placed list, grid) ."""
    order = [words[0]] + sorted(words[1:], key=lambda w: -len(w) + rng.random() * 2.5)
    grid = {}       # (x,y) -> letter
    dirs = {}       # (x,y) -> set of 'a'/'d'
    placed = []
    def put(w, x, y, d):
        for i, ch in enumerate(w):
            p = (x + i, y) if d == 'a' else (x, y + i)
            grid[p] = ch
            dirs.setdefault(p, set()).add(d)
        placed.append((w, x, y, d))
    put(order[0], 0, 0, 'a')
    def bbox(extra=()):
        xs = [p[0] for p in grid] + [p[0] for p in extra]
        ys = [p[1] for p in grid] + [p[1] for p in extra]
        return min(xs), min(ys), max(xs), max(ys)
    skipped = []
    for w in order[1:]:
        best = []
        for (px, py), ch in list(grid.items()):
            if len(dirs[(px, py)]) > 1:
                continue
            d = 'd' if 'a' in dirs[(px, py)] else 'a'
            for i, wc in enumerate(w):
                if wc != ch:
                    continue
                x, y = (px - i, py) if d == 'a' else (px, py - i)
                cells = [((x + k, y) if d == 'a' else (x, y + k)) for k in range(len(w))]
                before = (x - 1, y) if d == 'a' else (x, y - 1)
                after = cells[-1][0] + (1 if d == 'a' else 0), cells[-1][1] + (0 if d == 'a' else 1)
                if before in grid or after in grid:
                    continue
                ok, cross = True, 0
                for k, p in enumerate(cells):
                    if p in grid:
                        if grid[p] != w[k] or d in dirs[p]:
                            ok = False; break
                        cross += 1
                    else:
                        side = [(p[0], p[1] - 1), (p[0], p[1] + 1)] if d == 'a' else [(p[0] - 1, p[1]), (p[0] + 1, p[1])]
                        if any(s in grid for s in side):
                            ok = False; break
                if not ok or cross == 0:
                    continue
                x0, y0, x1, y1 = bbox(cells)
                wd, ht = x1 - x0 + 1, y1 - y0 + 1
                if wd > maxw or ht > maxh:
                    continue
                score = cross * 7 - (wd * ht) * 0.45 - abs(wd - ht) * 0.6 + rng.random() * 2
                best.append((score, x, y, d))
        if not best:
            skipped.append(w)
            continue
        best.sort(reverse=True)
        _, x, y, d = best[0] if rng.random() < 0.75 else best[min(len(best) - 1, rng.randrange(3))]
        put(w, x, y, d)
    return placed, grid, dirs, skipped

def score_layout(placed, grid, dirs, max3=3):
    xs = [p[0] for p in grid]; ys = [p[1] for p in grid]
    wd, ht = max(xs) - min(xs) + 1, max(ys) - min(ys) + 1
    crosses = sum(1 for v in dirs.values() if len(v) > 1)
    fill = len(grid) / (wd * ht)
    # more crossings per word and a denser, squarer box read better on a phone
    letters = sum(len(p[0]) for p in placed)
    short = sum(len(p[0]) == 3 for p in placed)
    return len(placed) * 4 + letters * 2 + crosses * 4 + crosses / len(placed) * 8 + fill * 45 - abs(wd - ht) * 1.0 - wd * ht * 0.12 - max(0, short - max3) * 9

# ---------------------------------------------------------------- puzzle
def make(root, style, diff, seed):
    cfg = DIFF[diff]
    rng = random.Random(seed)
    rc = counts(root)
    cands = [w for w in POOL[style] if len(w) >= cfg['minlen'] and len(w) <= cfg['L'] and w != root and fits(w, rc) and eligible(w, style, cfg)]
    if len(cands) < cfg['n'][0] - 1:
        return None
    # rank: common words first, flavour words interleaved
    # satisfaction: longer is better; everyday-but-not-dull frequency is best.
    # 'tar' (3.6) beats 'hit' (5.4); 'get', 'yet', 'put' go to the back of the queue.
    def base_pri(w):
        k = kind(w, style)
        m = W[w]['m']
        sat = -abs(m - 3.8) * 0.35 - max(0.0, m - 5.6) * 0.8 if k == 'core' else -0.2
        if w in DULL: sat -= 1.8
        if plural(w): sat -= 1.3
        elif inflected(w): sat -= 0.6
        return len(w) * 0.55 + sat
    def pri(w):
        return base_pri(w) + rng.random() * 0.5
    cands.sort(key=pri, reverse=True)
    best = None
    for attempt in range(120):
        n = rng.randint(*cfg['n'])
        chosen, extra = [root], 1 if kind(root, style) not in ('core',) else 0
        flav = [w for w in cands if kind(w, style) != 'core']
        # weighted toward words far more at home in the old books than today
        col = 'd' if style == 'D' else 's'
        flav.sort(key=lambda w: -(W[w][col] - W[w]['m'] + rng.random() * 1.2))
        want = {1: 1, 2: 2, 3: 3}[diff] if style != 'H' else 0
        for w in flav:
            if extra >= want: break
            if any(double(w, c) for c in chosen): continue
            chosen.append(w); extra += 1
        pool = cands[:]
        # light shuffle among near-equals
        for i in range(len(pool) - 1):
            if rng.random() < 0.35:
                pool[i], pool[i + 1] = pool[i + 1], pool[i]
        n3 = sum(len(c) == 3 for c in chosen)
        late = []
        for w in pool:
            if w in chosen: continue
            if len(chosen) >= n + 3:     # a few spares; layout may drop some
                break
            if len(w) == 3 and n3 >= cfg['max3']:
                late.append(w); continue
            k = kind(w, style)
            if k != 'core' and extra >= cfg['extra']:
                continue
            # avoid plural/singular and simple -s/-ed/-es doubles
            if any(double(w, c) for c in chosen):
                continue
            chosen.append(w)
            n3 += len(w) == 3
            if k != 'core':
                extra += 1
        for w in late:                   # short words only if we're still short
            if len(chosen) >= n + 2: break
            if not any(double(w, c) for c in chosen): chosen.append(w)
        placed, grid, dirs, skipped = try_layout(chosen, rng, cfg['maxw'], cfg['maxh'])
        # trim to n words by dropping lowest-priority leaves is complex; just accept count in range
        if not (cfg['n'][0] <= len(placed) <= cfg['n'][1] + 1):
            continue
        s = score_layout(placed, grid, dirs, cfg['max3'])
        if best is None or s > best[0]:
            best = (s, placed, grid)
    if not best:
        return None
    _, placed, grid = best
    xs = [p[0] for p in grid]; ys = [p[1] for p in grid]
    mx, my = min(xs), min(ys)
    words = [[w, x - mx, y - my, d] for w, x, y, d in placed]
    words.sort(key=lambda t: (t[2], t[1]))
    letters = sorted(root)
    q = sum(base_pri(w) for w, *_ in placed) / len(placed)
    return dict(l=''.join(letters), w=words, gw=max(xs) - mx + 1, gh=max(ys) - my + 1,
                f=[w for w, *_ in placed if kind(w, style) != 'core'], q=round(q, 3))

JUNK = set(open('gridjunk.txt').read().split())
DEFINED = set(json.load(open('defined.json')))
POOL = {s: [w for w, t in T.items() if set(t) & tags and w not in JUNK and w in DEFINED] for s, tags in STYLE_TAGS.items()}

def job(args):
    root, style, diff, seed = args
    try:
        return make(root, style, diff, seed)
    except Exception as e:
        return None

if __name__ == '__main__':
    style, diff = sys.argv[1], int(sys.argv[2])
    limit = int(sys.argv[3]) if len(sys.argv) > 3 else 10**9
    cfg = DIFF[diff]
    roots = [w for w in POOL[style] if len(w) == cfg['L'] and len(set(w)) >= cfg['L'] - 1]
    # roots: everyday words preferred, flavour roots allowed in D/S
    roots = [r for r in roots if period_ok(r, style) and r not in JUNK and not plural(r) and (kind(r, style) == 'core' and W[r]['m'] >= 3.0 or kind(r, style) not in ('core', None))]
    random.Random(7).shuffle(roots)
    roots = roots[:limit]
    with mp.Pool(2) as p:
        res = p.map(job, [(r, style, diff, zlib.crc32((r+style+str(diff)).encode())) for r in roots], chunksize=20)
    out, seen = [], set()
    need = {'H': 0, 'D': 1 if diff < 3 else 2, 'S': 1 if diff < 3 else 2}[style]
    for r in res:
        if r and len(r['f']) < need and need:
            continue
        if r and r['l'] not in seen:
            seen.add(r['l']); out.append(r)
    if len(out) > 50:
        cut = sorted(p['q'] for p in out)[len(out) // 5]
        out = [p for p in out if p['q'] >= cut]
    for p in out: p.pop('q', None)
    random.Random(11).shuffle(out)
    json.dump(out, open(f'pool_{style}{diff}.json', 'w'), separators=(',', ':'))
    print(style, diff, 'roots', len(roots), 'puzzles', len(out))
