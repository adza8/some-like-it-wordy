"""Difficulty is more than wheel size. Every puzzle gets a score from how many words
it has, how big the grid is, how rare its words are and how many letters it uses;
Easy, Medium and Hard are then cut from that score. Easy is all the 5-letter puzzles
plus the gentlest 6-letter ones; Medium is the rest of the 6s plus the gentlest 7s;
Hard is the remaining 7s: big grids, more words, rarer ones."""
import json, random, statistics as st
W = json.load(open('words.json'))['W']
def score(p):
    ws = [w[0] for w in p['w']]
    rar = sum(max(0.0, 4.2 - W.get(w, {'m': 3})['m']) for w in ws) / len(ws)
    return len(ws) + p['gw'] * p['gh'] * 0.06 + rar * 2.5 + (len(p['l']) - 5) * 2
for s in 'HDS':
    L5, L6, L7 = (sorted(json.load(open(f'raw/pool_{s}{d}.json')), key=score) for d in (1, 2, 3))
    c6, c7 = len(L6) // 4, len(L7) // 4
    pools = {1: L5 + L6[:c6], 2: L6[c6:] + L7[:c7], 3: L7[c7:]}
    for d, P in pools.items():
        random.Random(31 + d).shuffle(P)
        json.dump(P, open(f'pool_{s}{d}.json', 'w'), separators=(',', ':'))
        print(s, d, len(P), 'avg score', round(st.mean(map(score, P)), 1), 'avg words', round(st.mean(len(p['w']) for p in P), 1), 'avg grid', round(st.mean(p['gw'] * p['gh'] for p in P), 1))
