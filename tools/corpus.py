import re, glob, json, math, collections
def clean(t):
    s=re.search(r'\*\*\*\s*START OF (THE|THIS) PROJECT GUTENBERG.*?\*\*\*',t,re.S|re.I)
    e=re.search(r'\*\*\*\s*END OF (THE|THIS) PROJECT GUTENBERG',t,re.I)
    if s: t=t[s.end():]
    if e: t=t[:e.start()] if not s else t[:e.start()-s.end()] if False else t
    e=re.search(r'\*\*\*\s*END OF (THE|THIS) PROJECT GUTENBERG|End of (the )?Project Gutenberg',t,re.I)
    if e: t=t[:e.start()]
    return t
out={}
for style in ['dickens','shakespeare']:
    low=collections.Counter(); cap=collections.Counter(); tot=0
    for f in glob.glob(f'books/{style}_*.txt'):
        t=clean(open(f,encoding='utf-8',errors='ignore').read())
        for w in re.findall(r"[A-Za-z]+",t):
            tot+=1
            if w.islower(): low[w]+=1
            else: cap[w.lower()]+=1
    print(style,'tokens',tot)
    out[style]={'total':tot,'low':dict(low),'cap':dict(cap)}
json.dump(out,open('corpus.json','w'))
