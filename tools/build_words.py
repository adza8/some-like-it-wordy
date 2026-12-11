import json, math, re
from wordfreq import zipf_frequency as Z
c=json.load(open('corpus.json'))
def cz(st,w):
    n=c[st]['low'].get(w,0); return math.log10(n/c[st]['total']*1e9) if n else 0.0
def load(f): return set(l.strip() for l in open(f) if re.fullmatch(r'[a-z]+',l.strip()))
b60,b70,a70=load('brit60.txt'),load('brit70.txt'),load('amer70.txt')
block=set(open('block.txt').read().split())
arch=set(w for w in open('archaic.txt').read().split() if w.isalpha())
W={}
for w in b70|arch:
    if not 3<=len(w)<=7 or w in block: continue
    m,d,s=Z(w,'en'),cz('dickens',w),cz('shakespeare',w)
    W[w]=dict(m=round(m,2),d=round(d,2),s=round(s,2))
# learned-age ratings (Kuperman et al.): a word nearly everyone knows counts as everyday even if
# the common-word list missed it (gnash, align)
AO=json.load(open('aoa.json'))
def known(w):
    a=AO.get(w); return bool(a) and a['known']>=0.9 and a['aoa']<=13
def core(w,x):   return w not in arch and ((w in b60 and x['m']>=2.3) or (known(w) and x['m']>=1.8))
# period words: well used in the books and noticeably more than today (sidle, prate)
def lit(w,x):    return w not in arch and x['d']>=2.6 and x['m']>=1.5 and (not core(w,x) or x['d']-x['m']>=0.6)
def bard(w,x):   return (w in arch and x['s']>=3.6) or (w not in arch and x['s']>=3.4 and x['m']>=1.5 and (not core(w,x) or x['s']-x['m']>=0.8))
tiers={}
for w,x in W.items():
    t=[]
    if core(w,x): t.append('core')
    if lit(w,x): t.append('lit')
    if bard(w,x): t.append('bard')
    tiers[w]=t
json.dump(dict(W=W,tiers=tiers),open('words.json','w'))
import collections
cnt=collections.Counter(t for v in tiers.values() for t in v); print(cnt)
import random; random.seed(1)
for tag in ['lit','bard']:
    L=sorted([w for w,t in tiers.items() if t==[tag] or (tag in t and 'core' not in t)], key=lambda w:W[w]['d' if tag=='lit' else 's'])
    print(tag, 'lowest:', ' '.join(L[:60])); print(tag,'random:',' '.join(random.sample(L,60)))
# core border
L=sorted([w for w,t in tiers.items() if 'core' in t],key=lambda w:W[w]['m']); print('core lowest:',' '.join(L[:80]))
