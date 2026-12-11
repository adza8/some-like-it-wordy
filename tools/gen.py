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
    1: dict(L=5, n=(5, 7), core_m=3.3, extra=1, minlen=3, maxw=7, maxh=7, max3=3),
    2: dict(L=6, n=(7, 10), core_m=2.8, extra=3, minlen=3, maxw=9, maxh=9, max3=3),
    3: dict(L=7, n=(9, 13), core_m=2.3, extra=4, minlen=3, maxw=10, maxh=10, max3=2),
}

def counts(w):
    return collections.Counter(w)

def fits(w, rc):
    c = counts(w)
    return all(rc[k] >= v for k, v in c.items())

def kind(w, style):
    if w in BOOK.get(style, ()): return EXTRA[style]   # gnash, sidle, prate: bookish words with no tag
    t = set(T[w])
    x = EXTRA[style]
    if x and x in t:
        return x            # period flavour wins, even for familiar words
    return 'core' if 'core' in t else None

OLD_OK = {w for l in open('old_unrecorded.txt') if not l.startswith('#') for w in l.split()}
# obscure old words (mien, erst, nigh) belong to Shakespeare alone
OLD_S = {w for l in open('oldwords_s_only.txt') if not l.startswith('#') for w in l.split()}
def period_ok(w, style):
    if style != 'S' and (w in OLD_S or (w.endswith('s') and w[:-1] in OLD_S)): return False
    # keep anachronisms (selfie, app) out of Victorian / Shakespearean grids. A word passes for
    # Dickens if the novels use it, if they use its base form (hails -> hail), or if it's on the
    # hand-picked list of old words the novels just never happen to use (align, snag)
    if style == 'D':
        if W[w]['d'] >= 1.5 or w in OLD_OK: return True
        # an inflection of a word the novels use (hails, aligned) is fine; a newer derivation
        # (gamer, timer from game, time) is not
        if w.endswith(('s', 'ed', 'ing')):
            f = wn.morphy(w)
            return bool(f) and f != w and f in W and (W[f]['d'] >= 1.5 or f in OLD_OK)
        return False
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
    if not w.endswith('s') or w.endswith('ss') or w in ('news',): return False
    # backstop for plurals the dictionary files as words of their own (acres)
    return inflected(w) or (len(w) > 3 and w[:-1] in W)
SUFFIXES = ('s', 'es', 'd', 'ed', 'r', 'er', 'ly', 'y')
def double(a, b):
    return family(a) == family(b) or any(a == b + x or b == a + x for x in SUFFIXES)
# one letter off (sing/sling, sling/slang) or the same letters (snail/slain): fine once,
# but a grid full of them feels samey
def lev1(a, b):
    if a == b or abs(len(a) - len(b)) > 1: return False
    if len(a) > len(b): a, b = b, a
    i = j = e = 0
    while i < len(a) and j < len(b):
        if a[i] == b[j]: i += 1; j += 1; continue
        e += 1
        if e > 1: return False
        if len(a) == len(b): i += 1
        j += 1
    return e + (len(a) - i) + (len(b) - j) <= 1
# rhymes count too: hail/snail, sang/slang, ash/gash. Grammatical endings don't make a rhyme,
# or every -ing word would clash with every other one.
NOT_RHYME = ('ing', 'ers', 'est', 'ies', 'ied', 'ion')
def rhyme(a, b):
    if a == b or min(len(a), len(b)) < 3 or a[-3:] != b[-3:]: return False
    return not (a[-3:] in NOT_RHYME or a[-2:] in ('ed', 'er', 'es', 'ly'))
# one word sitting whole at the start of another (hat/hate, rat/rather, pin/pine) reads as an echo too;
# anagrams don't (earth/heart, snail/slain look and sound nothing alike)
def hidden(a, b):
    s, l = (a, b) if len(a) < len(b) else (b, a)
    return len(s) >= 3 and l.startswith(s)
def near(a, b):
    return (min(len(a), len(b)) >= 4 and lev1(a, b)) or rhyme(a, b) or hidden(a, b)
def near_pairs(ws):
    return sum(near(a, b) for i, a in enumerate(ws) for b in ws[i + 1:])
# light, dull words nobody is pleased to find
DULL = set("""get gets got let lets put puts set sets yet use uses used has had was are its see sees saw say says
said did does done one ones two six ten man men out off own any all can may due via set get the and she her his him
our you who why how now new old day way too too may might must went goes gone come came tie ties per non pre
one two three four five six seven eight nine ten eleven twelve twenty thirty forty fifty hundred thousand""".split())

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
    cands = [w for w in POOL[style] if len(w) >= cfg['minlen'] and len(w) <= len(root) and w != root and fits(w, rc) and eligible(w, style, cfg)]
    # forms: no plurals or -s verb forms (gains, hangs) when the base would do, and no short
    # -ing / -ed forms (taking, hated); long ones (lashing, wandered) can stay and earn their place
    def weak_form(w):
        if plural(w): return True
        return inflected(w) and len(w) < 6 and (w.endswith('ing') or w.endswith('ed'))
    cands = [w for w in cands if not weak_form(w)]
    if len(cands) < cfg['n'][0] - 1:
        return None
    # rank: common words first, flavour words interleaved
    # satisfaction: longer is better; everyday-but-not-dull frequency is best.
    # 'tar' (3.6) beats 'hit' (5.4); 'get', 'yet', 'put' go to the back of the queue.
    def base_pri(w):
        k = kind(w, style)
        m = W[w]['m']
        # frequency matters less now that the learned-age rating does the heavy lifting;
        # period words get a small preference in Dickens and Shakespeare grids
        sat = -abs(m - 3.8) * 0.2 - max(0.0, m - 5.6) * 0.8 if k == 'core' else 0.25
        sat += reward(w, style)
        if w in DULL: sat -= 1.8
        if plural(w): sat -= 1.3
        elif inflected(w): sat -= 0.6
        return len(w) * 0.55 + sat
    def pri(w):
        return base_pri(w) + rng.random() * 0.5
    cands.sort(key=pri, reverse=True)
    best = None
    for attempt in range(240):
        n = rng.randint(*cfg['n'])
        chosen, extra = [root], 1 if kind(root, style) not in ('core',) else 0
        flav = [w for w in cands if kind(w, style) != 'core']
        # weighted toward words far more at home in the old books than today
        col = 'd' if style == 'D' else 's'
        # (base forms ahead of plurals and -ing / -ed forms)
        flav.sort(key=lambda w: -(W[w][col] - W[w]['m'] + rng.random() * 1.2 - (1.5 if plural(w) else 0.8 if inflected(w) else 0)))
        want = 0     # period words are a preference (scored higher), never a quota
        for w in flav:
            if extra >= want: break
            if any(double(w, c) for c in chosen): continue
            if any(near(w, c) for c in chosen): continue      # nigh after sigh: try the next period word
            chosen.append(w); extra += 1
        pool = cands[:]
        # light shuffle among near-equals
        for i in range(len(pool) - 1):
            if rng.random() < 0.35:
                pool[i], pool[i + 1] = pool[i + 1], pool[i]
        n3 = sum(len(c) == 3 for c in chosen)
        late, displaced = [], set()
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
            # one near-duplicate pair per grid is fine; a word close to two others waits
            # near-twins and rhymes wait at the back: used only if the grid is still short
            # an echo of a word already in: if this one is clearly more vivid (hail over snail),
            # it takes that word's place for good; otherwise it waits at the back
            clash = [c for c in chosen[1:] if near(w, c)]
            if len(clash) == 1 and not near(w, root) and sens_of(w) > sens_of(clash[0]) + 0.3:
                i = chosen.index(clash[0]); displaced.add(chosen[i]); chosen[i] = w
                n3 += (len(w) == 3) - (len(clash[0]) == 3)
                continue
            if clash or near(w, root):
                late.append(w); continue
            chosen.append(w)
            n3 += len(w) == 3
            if k != 'core':
                extra += 1
        # back of the queue: spare short words first; an echo of a word already in only if the
        # grid would otherwise fall below its minimum, and a word that lost its pair never comes back
        for echo_ok in (False, True):
            for w in late:
                if len(chosen) >= (n + 2 if not echo_ok else cfg['n'][0] + 1): break
                if w in chosen or w in displaced or any(double(w, c) for c in chosen): continue
                if not echo_ok and any(near(w, c) for c in chosen): continue
                if len(w) == 3 and n3 >= cfg['max3'] + 1: continue
                chosen.append(w); n3 += len(w) == 3
        placed, grid, dirs, skipped = try_layout(chosen, rng, cfg['maxw'], cfg['maxh'])
        # trim to n words by dropping lowest-priority leaves is complex; just accept count in range
        if not (cfg['n'][0] <= len(placed) <= cfg['n'][1] + 1):
            continue
        # the winner is picked on its words as much as its layout: good words count for
        # more than a neat fit, and near-duplicates (sing, sling, slang) count against it
        ws = [p[0] for p in placed]
        # variety: words that start the same way (sign, sigh, sing) blur together; a spread of
        # word lengths and syllable counts makes a grid feel varied
        same_start = sum(a[:2] == b[:2] for i, a in enumerate(ws) for b in ws[i + 1:] if min(len(a), len(b)) >= 4)
        sylls = {((aoa_of(w) or {}).get('syl') or 0) for w in ws} - {0}
        s = (score_layout(placed, grid, dirs, cfg['max3']) + 6 * sum(base_pri(w) - 2.0 for w in ws) - 15 * near_pairs(ws)
             - 12 * sum(len(w) == 3 for w in ws) - 3 * same_start + 2 * len({len(w) for w in ws}) + 2 * len(sylls))
        if best is None or s > best[0]:
            best = (s, placed, grid)
    if not best:
        return None
    _, placed, grid = best
    # last touch: if a stronger word fits a placed word's exact slot (same squares, same
    # letters where it crosses), swap it in. Only ever an upgrade, never a downgrade.
    cells = collections.Counter()
    for w, x, y, d in placed:
        for k in range(len(w)): cells[(x + k, y) if d == 'a' else (x, y + k)] += 1
    placed = [list(p) for p in placed]
    for i, (w, x, y, d) in enumerate(placed):
        if w == root: continue
        others = [p[0] for j, p in enumerate(placed) if j != i]
        sq = [(x + k, y) if d == 'a' else (x, y + k) for k in range(len(w))]
        fixed = {k: w[k] for k, q in enumerate(sq) if cells[q] > 1}
        bestw, bestp = w, base_pri(w) - 1.0 * sum(near(w, o) for o in others)
        for c in cands:
            if len(c) != len(w) or c in others or kind(c, style) != kind(w, style): continue
            if any(c[k] != v for k, v in fixed.items()): continue
            if any(double(c, o) for o in others): continue
            sc = base_pri(c) - 1.0 * sum(near(c, o) for o in others)
            if sc > bestp + 0.25: bestw, bestp = c, sc
        placed[i][0] = bestw
    grid = {}
    for w, x, y, d in placed:
        for k, ch in enumerate(w): grid[(x + k, y) if d == 'a' else (x, y + k)] = ch
    xs = [p[0] for p in grid]; ys = [p[1] for p in grid]
    mx, my = min(xs), min(ys)
    words = [[w, x - mx, y - my, d] for w, x, y, d in placed]
    words.sort(key=lambda t: (t[2], t[1]))
    letters = sorted(root)
    q = sum(base_pri(w) for w, *_ in placed) / len(placed)
    return dict(l=''.join(letters), w=words, gw=max(xs) - mx + 1, gh=max(ys) - my + 1,
                f=[w for w, *_ in placed if kind(w, style) != 'core'], q=round(q, 3))

JUNK = set(open('gridjunk.txt').read().split())
# when people learn a word (Kuperman et al., age-of-acquisition ratings for ~50,000 words).
# The sweet spot for a rewarding find is a word learned around 7 to 11: grief, forge, foreign,
# fringe. Learned as a toddler (frog, cat, gone) feels too simple; barely known (tepid, ire) feels
# obscure. Unrated words borrow their base form's rating, or stay neutral.
AOA = json.load(open('aoa.json'))
def aoa_of(w):
    return AOA.get(w) or AOA.get(family(w))
def reward(w, style):
    a = aoa_of(w)
    if not a: return 0.0
    x = a['aoa']
    v = 0.6
    if x < 7: v -= (7 - x) * 0.4                          # frog (4.3) -0.5, ignore (6.7) +0.5
    elif x > 11 and style != 'S': v -= (x - 11) * 0.5     # Shakespeare may be old and rare
    if a['known'] < 0.85 and style != 'S': v -= 0.5
    return max(-0.8, min(0.6, v))
# how vividly a word hits the senses (Lancaster Sensorimotor Norms). Used only to settle echoes:
# of hail and snail, the more vivid hail keeps its place.
SENS = json.load(open('sensory.json'))
def sens_of(w):
    r = SENS.get(w)
    return r if r is not None else SENS.get(family(w), 3.8)
# crossword filler (tee, lea, eta, dun): real, but nobody is pleased to find them
_cw = {w for l in open('crosswordese.txt') if not l.startswith('#') for w in l.split()}
JUNK |= _cw | {w + 's' for w in _cw} | {w + 'es' for w in _cw}
DEFINED = set(json.load(open('defined.json')))
# words the old books use a fair bit that never got a tag (gnash, rotund, sidle, prate):
# period flavour for Dickens and Shakespeare grids
BOOK = {s: {w for w, t in T.items() if not t and W[w][c] >= 2.6 and w in DEFINED and w not in JUNK and 3 <= len(w) <= 7}
        for s, c in (('D', 'd'), ('S', 's'))}
POOL = {s: [w for w, t in T.items() if (set(t) & tags or w in BOOK.get(s, ())) and w not in JUNK and w in DEFINED] for s, tags in STYLE_TAGS.items()}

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
    if diff == 1:   # Easy can also use 6-letter wheels, as long as the root is an everyday word
        roots += [w for w in POOL[style] if len(w) == 6 and len(set(w)) >= 5 and kind(w, style) == 'core' and W[w]['m'] >= 3.8]
    # roots: everyday words preferred, flavour roots allowed in D/S
    roots = [r for r in roots if period_ok(r, style) and r not in JUNK and not plural(r) and (kind(r, style) == 'core' and W[r]['m'] >= 3.0 or kind(r, style) not in ('core', None))]
    random.Random(7).shuffle(roots)
    roots = roots[:limit]
    with mp.Pool(2) as p:
        res = p.map(job, [(r, style, diff, zlib.crc32((r+style+str(diff)).encode())) for r in roots], chunksize=20)
    out, seen = [], set()
    need = 0     # no period-word quota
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
