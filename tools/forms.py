# Builds data/forms.json: for every grid word, the shorter words it's genuinely a form of
# (nursed <- nurse, healer <- heal, rapidly <- rapid), so "A longer form is hidden" only fires
# for real relatives, never for look-alikes like bar -> barked or gravel -> gravely.
# A pair counts when the spelling works as base + suffix (with the usual e-drop, doubling and
# y -> i changes) AND WordNet agrees they're related (inflection, derivation or adverb-of).
import json, glob, os
from nltk.corpus import wordnet as wn
HERE = os.path.dirname(os.path.abspath(__file__)); DATA = os.path.join(HERE, '..', 'data')
SUF = ['s', 'es', 'ed', 'd', 'er', 'ers', 'r', 'rs', 'est', 'st', 'ing', 'ings', 'ly', 'y', 'en', 'n', 'ness', 'ment', 'ful']
V = 'aeiou'
def spelt_as_form(g, w):
    if len(g) < 3 or len(w) <= len(g): return False
    n = len(g)
    for s in SUF:
        if w == g + s: return True
        vs = s[0] in V
        if vs and g.endswith('e') and w == g[:-1] + s: return True
        if vs and n >= 3 and g[-1] not in V + 'wxy' and g[-2] in V and g[-3] not in V and w == g + g[-1] + s: return True
        if g.endswith('y') and g[-2] not in V and s != 'ing' and w == g[:-1] + 'i' + ('es' if s == 's' else s): return True
    return False
def relatives(w):
    out = set()
    for pos in 'nvar':
        m = wn.morphy(w, pos)
        if m: out.add(m)
    for s in wn.synsets(w):
        for l in s.lemmas():
            if l.name().lower() != w: continue
            for r in l.derivationally_related_forms() + l.pertainyms(): out.add(r.name().lower())
            for r in l.pertainyms():
                for sub in r.derivationally_related_forms(): out.add(sub.name().lower())
    return out
valid = set(open(os.path.join(DATA, 'valid.txt')).read().split())
words = set()
for f in glob.glob(os.path.join(DATA, 'pool_*.json')):
    for p in json.load(open(f)): words.update(t[0] for t in p['w'])
forms = {}
for w in sorted(words):
    bases = sorted(g for g in relatives(w) if g in valid and g != w and spelt_as_form(g, w))
    if bases: forms[w] = bases
json.dump(forms, open(os.path.join(DATA, 'forms.json'), 'w'), separators=(',', ':'))
print(len(words), 'grid words,', len(forms), 'with shorter forms')
