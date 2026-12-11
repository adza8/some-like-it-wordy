import json, glob, re, warnings
warnings.filterwarnings('ignore')
from nltk.corpus import wordnet as wn
# --- American -> British map (for words up to 7 letters)
def load(f): return set(l.strip() for l in open(f) if re.fullmatch(r'[a-z]+',l.strip()))
b70,a70=load('brit70.txt'),load('amer70.txt')
def brit(w):
    cands=[]
    if re.search(r'or(s|ed|ing)?$',w): cands.append(re.sub(r'or((s|ed|ing)?)$',r'our\1',w))
    if re.search(r'er(s|ed)?$',w): cands.append(re.sub(r'er((s|ed)?)$',r're\1',w))
    cands += [w.replace('iz','is'), w.replace('yz','ys'), w.replace('og','ogue'), w.replace('gray','grey'),
              w.replace('plow','plough'), w.replace('mold','mould'), w.replace('molt','moult'), w.replace('cozy','cosy'),
              w.replace('ax','axe'), w.replace('tire','tyre'), w.replace('curb','kerb'), w.replace('l','ll',1), w.replace('ll','l',1),
              w.replace('ense','ence')]
    m={'fetal':'foetal','fetus':'foetus','anemia':'anaemia','ameba':'amoeba','edema':'oedema','esthete':'aesthete'}
    if w in m and m[w] in b70: return m[w]
    for c in cands:
        if c!=w and c in b70: return c
amer={}
for w in a70-b70:
    if 3<=len(w)<=8:
        b=brit(w)
        if b: amer[w]=b
print('amer map',len(amer), list(amer.items())[:15])
def britify(t):
    return re.sub(r'[a-z]+', lambda m: amer.get(m.group(0), m.group(0)), t)
ARCH = {
 'thee':'you (as the object of a verb or preposition)','thou':'you (as the subject of a verb)','thy':'your','thine':'yours; your (before a vowel)',
 'ye':'you (addressing more than one person)','hath':'has','doth':'does','dost':'do (with thou)','hast':'have (with thou)','wilt':'will (with thou)',
 'shalt':'shall (with thou)','canst':'can (with thou)','didst':'did (with thou)','hadst':'had (with thou)','wert':'were (with thou)','wast':'was (with thou)',
 'ere':'before','oft':'often','nay':'no','yea':'yes','aye':'yes','prithee':'please; I pray thee','anon':'soon; shortly','forsooth':'in truth; indeed',
 'hither':'to or towards this place','thither':'to or towards that place','whither':'to what place','whence':'from what place','hence':'from here; for this reason',
 'thence':'from that place','wherefore':'why; for what reason','methinks':'it seems to me','betwixt':'between','whilst':'while','unto':'to',
 'tis':'it is','twas':'it was','fie':'an exclamation of disgust or outrage','alack':'an exclamation of regret or dismay','alas':'an exclamation of grief or pity',
 'zounds':'a mild oath of surprise or anger','marry':'(as an exclamation) indeed; by Mary','troth':'faith or loyalty; a pledge','sirrah':'a contemptuous way of addressing a man or boy',
 'morrow':'the following day; the morning','thyself':'yourself','yonder':'over there','yon':'that, over there','eke':'also; or to make something last','quoth':'said',
 'spake':'spoke','bade':'ordered or asked (past of bid)','fain':'gladly; willingly','wot':'know','wist':'knew','ween':'think or suppose','hie':'go quickly; hasten',
 'sooth':'truth','thrice':'three times','swain':'a young country lover or suitor','kine':'cows','wroth':'angry','perchance':'by some chance; perhaps',
 'mayhap':'perhaps','belike':'probably; perhaps','certes':'certainly','albeit':'although','mayest':'may (with thou)','art':'are (with thou), or the expression of creative skill',
}
FN = {'and':'used to join words or clauses','for':'with the purpose of; on behalf of; because','the':'the definite article: denotes one already known',
 'her':'that woman or girl; belonging to her','hers':'belonging to her','herself':'she or her, used reflexively or for emphasis','him':'that man or boy',
 'himself':'he or him, used reflexively or for emphasis','his':'belonging to him','she':'that woman or girl','how':'in what way; by what means',
 'you':'the person or people being addressed','your':'belonging to you','yours':'the one or ones belonging to you','our':'belonging to us','ours':'the one or ones belonging to us',
 'ourself':'myself, as used by a monarch or writer','oneself':'a person\'s own self','itself':'it, used reflexively or for emphasis','they':'those people or things',
 'them':'those people or things (as an object)','their':'belonging to them','theirs':'the one or ones belonging to them','these':'the ones here','those':'the ones there',
 'this':'the one here or just mentioned','that':'the one there or already mentioned','than':'used in comparisons','what':'which thing; that which',
 'when':'at what time','where':'in or to what place','whom':'which person (as an object)','whose':'belonging to which person','whoever':'whatever person',
 'whoso':'whoever','with':'accompanied by; using','without':'not having; in the absence of','from':'starting at; out of','into':'to the inside of',
 'onto':'to a position on','upon':'on','toward':'in the direction of','towards':'in the direction of','until':'up to the time that','unless':'except if',
 'since':'from a past time until now; because','during':'throughout the time of','nor':'and not; neither','because':'for the reason that','against':'in opposition to; touching',
 'amid':'in the middle of','amongst':'among','beside':'next to','cannot':'can not','could':'was able to; might','should':'ought to','would':'used for the conditional or to express wishes',
 'shall':'will (expressing the future or a duty)','ought':'should; be obliged to','else':'other; instead','anybody':'any person','anyone':'any person',
 'anytime':'at whatever time','others':'other people or things','circa':'about; approximately (of dates)','versus':'against','whereas':'while on the contrary',
 'whereby':'by which','wherein':'in which','whereof':'of what or which','whereon':'on which','afore':'before','begone':'go away at once','daresay':'suppose; venture to say',
 'saith':'says','twixt':'between','couldst':'could (with thou)','wouldst':'would (with thou)','mayst':'may (with thou)','lorn':'lonely; forsaken','vail':'to lower or doff (a hat, as a sign of respect)',
 'curated':'selected and organised','sweaty':'damp with sweat','texting':'sending text messages','fest':'a gathering devoted to a particular activity',
 'cosplay':'dressing up as a character from a film, book or game','hoodie':'a hooded sweatshirt','selfie':'a photograph taken of oneself','rehab':'rehabilitation',
 'malware':'software designed to damage a computer','offline':'not connected to the internet','onboard':'on a ship, plane or vehicle','manga':'Japanese comics'}
def clean(t):
    parts=[p.strip() for p in t.split(';')]
    parts=[p for p in parts if re.search(r'[a-z]',p) and not p.startswith('-') and not p.startswith('"')]
    return '; '.join(parts).strip(' ;')
def define(w):
    if w in FN: return dict(d=[FN[w]])
    if w in ARCH: return dict(d=[ARCH[w]])
    lem=wn.morphy(w) or w
    # skip senses where the word is a proper name (Hart the playwright, Mason the town),
    # so hart is a male deer and mason someone who works with stone
    def proper(s):
        ls=[l.name() for l in s.lemmas() if l.name().lower() in (w,lem)]
        return bool(ls) and all(n[0].isupper() for n in ls)
    every=wn.synsets(w)
    ss=[s for s in every if not proper(s)]
    # words that only exist capitalised (cognac, druid, pharaoh) keep those senses,
    # but never a specific person or place
    if not ss: ss=[s for s in every if not s.instance_hypernyms()]
    if not ss: return None
    if lem!=w and len(lem)<3: return None
    def cnt(s): return sum(l.count() for l in s.lemmas() if l.name().lower() in (w,lem))
    ranked=sorted(enumerate(ss), key=lambda t:(-cnt(t[1]), bool(re.match(r'^\(', t[1].definition())), t[0]))
    out=[]
    for _,s in ranked:
        d=britify(clean(s.definition()))
        if d not in out: out.append(d)
        if len(out)==2: break
    r=dict(d=out)
    forms=set(l.name().lower() for s in ss for l in s.lemmas())
    if lem!=w and w not in forms: r['f']=lem
    return r
words=set()
for f in glob.glob('pool_*.json'):
    for p in json.load(open(f)):
        for t in p['w']: words.add(t[0])
D={}; miss=[]
for w in sorted(words):
    r=define(w)
    if r: D[w]=r
    else: miss.append(w)
print('grid words',len(words),'defined',len(D),'missing',len(miss)); print(' '.join(miss[:200]))
json.dump(D,open('defs.json','w'),separators=(',',':'))
json.dump(amer,open('amer.json','w'),separators=(',',':'))
# definitions for words found as extras (loaded only when someone taps one)
valid = [l.strip() for l in open('site/data/valid.txt')] + [l.strip() for l in open('site/data/archaic.txt')]
X = {}
for w in valid:
    if w in D: continue
    r = define(w)
    if r: X[w] = r
json.dump(X, open('defs-extra.json', 'w'), separators=(',', ':'))
print('extra defs', len(X), 'of', len(valid))
