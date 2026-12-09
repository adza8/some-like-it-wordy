# Some Like It Wordy

A crossword with no clues. Swipe the letters in the circle, fill the grid. No ads, no accounts, no levels.

- **Styles:** Hemingway (plain modern English), Dickens (Victorian novels and the Garnett/Maude Russians), Shakespeare (archaic, *thee* and *thou* allowed).
- **Difficulty:** scored on grid size, number of words, word rarity and wheel size (see `tools/rebucket.py`). Easy is small grids, Hard is big grids with rarer words.
- **Puzzle numbers:** every puzzle has an ID like `D2-0417`. Type it in Settings, or share a link ending `#D2-0417`.
- Extras (real words not in the grid) are counted. American spellings are pointed to, or filled in as, the British ones.
- Tap any solved word for its meaning. Hints: press the bulb, every empty square turns into a bulb, tap the one you want.
- Settings → Look has the chalkboard background, chalky edges and chalk-filled squares (all on by default). Settings → Feel has two options: a pencil line that follows your finger exactly (and rubs out when you go back), and letters circled in pencil.
- Keyboard works on a laptop: type, Enter, Backspace, Space to shuffle.

## Playing it on your laptop

Double-clicking `index.html` won't work: browsers block a page opened straight from a file from loading the puzzle files next to it. You need a tiny local web server instead:

- **Easiest:** double-click **`Play on this computer.bat`**. It starts a server with Python and opens the game at `http://localhost:8000`. Close the black window to stop it.
- **Or by hand:** open a terminal in this folder and run `python serve.py`, then go to `http://localhost:8000`. (`serve.py` is a plain Python server that tells the browser not to keep old copies, so you always see your latest changes.)
- **Or in VS Code:** install the *Live Server* extension, open this folder, right-click `index.html` → *Open with Live Server*.

Once it's on GitHub Pages none of this matters: just open the link.

## Putting it on GitHub Pages

1. Make a new repository (e.g. `some-like-it-wordy`) and upload everything in this folder, keeping the folder structure.
2. In the repo: **Settings → Pages → Build and deployment → Source: Deploy from a branch**, branch `main`, folder `/ (root)`. Save.
3. After a minute it's live at `https://adza8.github.io/some-like-it-wordy/`.
4. On a phone, open it in Chrome and use **Add to Home screen**: it then opens full screen and works offline.

**Updating:** whenever you change a file, bump `VERSION` at the top of `sw.js` (e.g. `wordy-29` → `wordy-30`), or phones will keep showing the old version from their cache.

## Files

| Path | What it is |
|---|---|
| `index.html`, `style.css`, `app.js` | The whole game. Plain JS, no build step. |
| `data/pool_<style><difficulty>.json` | Pre-generated puzzles (e.g. `pool_D2.json` = Dickens, medium). |
| `data/valid.txt` | Every word accepted as an extra (British spelling, 3–7 letters). |
| `data/archaic.txt` | Archaic words, accepted only in Shakespeare mode. |
| `data/defs.json` | Definitions for every grid word (WordNet, British spelling). Grids only use words that have one. |
| `data/defs-extra.json` | Definitions for extra words; loaded only when someone taps one. |
| `data/amer.json` | American → British spellings. |
| `fonts/` | Geist Serif (SIL OFL, see `GEIST-LICENSE.txt`) and TeX Gyre Heros, a free Helvetica clone (GUST Font License). |
| `tools/` | The Python scripts that built the data. Not needed by the site. |
| `serve.py`, `Play on this computer.bat` | For playing locally. Not needed by the site. |
| `chalkboard.jpg`, `icons/` | The board texture and the home-screen icons. |

## How the words were chosen

Each word gets three scores (Zipf scale, log of uses per billion words):

- **modern**: `wordfreq` (web, news, subtitles)
- **Victorian**: counted from 46 public-domain novels (Dickens, Eliot, Hardy, the Brontës, Austen, Gaskell, Thackeray, Collins, Stoker, Shelley, Wilde, and Garnett/Maude translations of Dostoevsky and Tolstoy)
- **Shakespearean**: the complete works, the King James Bible and *Paradise Lost*

Tiers (in `tools/build_words.py`):

- **core**: in the vetted British dictionary (SCOWL size 60) and modern ≥ 3.4
- **Victorian flavour**: Victorian ≥ 3.1 and modern ≥ 1.8, not already core (*chafe, trite, pallid, gaunt, sallow*)
- **Shakespearean flavour**: Shakespearean ≥ 3.9 (or on the archaic list with ≥ 4.0), not already core (*hie, ere, rout, sate*)

Which words go in a grid is scored for satisfaction, not raw frequency: longer words first; plurals and other inflections, and a short list of dull words (*get, yet, put, set, use*), pushed to the back; only one word per family (*use, uses, user, users* count as one); no plural root words; and the weakest fifth of puzzles in each pool thrown away. Hard grids allow at most two 3-letter words, Easy and Medium three, unless there's nothing better. Extras are accepted only if they're in the vetted dictionary (SCOWL 60) and have a definition.

Dickens and Shakespeare grids also drop anachronisms (a word must appear in the old books), and always include at least one or two flavour words. Hand-kept lists: `block.txt` (never accepted), `gridjunk.txt` (accepted as an extra but never in a grid: abbreviations, names, slang), `archaic.txt`.

Every puzzle is checked by `tools/validate.py`: no stray letter runs, no clashes, connected, all words fit the letters, and the full-length word is always there.

To rebuild: `fetch.py` (books, from the GITenberg mirror) → `corpus.py` → `build_words.py` → `gen.py <H|D|S> <1|2|3>` for each pool → `defs.py`. `build_words.py` expects `brit50/60/70.txt` and `amer70.txt`, exported from SCOWL (`github.com/en-wl/wordlist`: `make`, then `./scowl word-list 70 B 1 --deaccent --wo-poses=abbr --categories=`).
