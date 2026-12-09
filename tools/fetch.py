import subprocess, sys, os, concurrent.futures as cf
books = {
 'dickens': [("Great-Expectations",1400),("Oliver-Twist",730),("David-Copperfield",766),("Bleak-House",1023),("A-Tale-of-Two-Cities",98),("Little-Dorrit",963),("Our-Mutual-Friend",883),("Hard-Times",786),("Dombey-and-Son",821),("Nicholas-Nickleby",967),("The-Pickwick-Papers",580),("A-Christmas-Carol",46),("Martin-Chuzzlewit",968),("The-Old-Curiosity-Shop",700),
   ("Middlemarch",145),("The-Mill-on-the-Floss",6688),("Silas-Marner",550),("Tess-of-the-d-Urbervilles",110),("Far-from-the-Madding-Crowd",107),("Jude-the-Obscure",153),("The-Return-of-the-Native",122),("The-Mayor-of-Casterbridge",143),
   ("Jane-Eyre",1260),("Wuthering-Heights",768),("Villette",9182),("Pride-and-Prejudice",1342),("Emma",158),("Sense-and-Sensibility",161),("Persuasion",105),("North-and-South",4276),("Cranford",394),("Vanity-Fair",599),("The-Woman-in-White",583),("The-Moonstone",155),
   ("Crime-and-Punishment",2554),("The-Brothers-Karamazov",28054),("The-Idiot",2638),("Notes-from-the-Underground",600),("The-Possessed",8117),("Anna-Karenina",1399),("War-and-Peace",2600),("Resurrection",1938),
   ("The-Strange-Case-of-Dr-Jekyll-and-Mr-Hyde",43),("The-Picture-of-Dorian-Gray",174),("Dracula",345),("Frankenstein",84)],
 'shakespeare': [("The-Complete-Works-of-William-Shakespeare",100),("The-Tragical-History-of-Doctor-Faustus",779),("Volpone-Or-The-Fox",4039),("The-Bible-King-James-Version-Complete",30),("Paradise-Lost",20),("The-Canterbury-Tales-and-Other-Poems",22120)],
}
def get(style, name, i):
    out=f"books/{style}_{i}.txt"
    if os.path.exists(out) and os.path.getsize(out)>10000: return (name,'cached')
    for f in [f"{i}.txt", f"{i}-0.txt", f"{i}-8.txt"]:
        url=f"https://raw.githubusercontent.com/GITenberg/{name}_{i}/master/{f}"
        r=subprocess.run(["curl","-s","-f","-m","60","-o",out,url])
        if r.returncode==0 and os.path.getsize(out)>10000: return (name,f)
    if os.path.exists(out): os.remove(out)
    return (name,'MISS')
with cf.ThreadPoolExecutor(12) as ex:
    futs=[ex.submit(get,s,n,i) for s,l in books.items() for n,i in l]
    for f in futs: print(*f.result())
