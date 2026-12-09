# Some Like It Wordy

A crossword with no clues. You get a wheel of letters and an empty grid, and you swipe words out of one until the other's full.

I made it for my family and friends, who wanted a word game without the ads, the accounts and the level 4,000 they'd never reach. So there are none of those. It's free, it keeps your progress on your own device, and it doesn't end.

**[Play it here.](https://adza8.github.io/some-like-it-wordy/)** On a phone, add it to your home screen and it'll work offline.

## What's in it

- **Three styles.** Hemingway is plain, modern English. Dickens is the Victorian novel, the Russians in translation included. Shakespeare lets in *thee*, *thou* and the rest of the family.
- **Three difficulties.** Easy is small grids. Hard is big ones with rarer words.
- **Puzzle numbers.** Every grid has one, like `D2-0417`. Send it, or a link ending `#D2-0417`, and a friend gets the same puzzle.
- **Meanings.** Tap any word you've found.
- **Extras.** Real words that aren't in the grid still count.
- **British spelling,** all the way through. Try the American one and you'll be pointed to the right one.
- **Hints.** Press the bulb, then tap the square you're stuck on.
- **A keyboard,** if you're on a laptop: type, Enter, Backspace, and Space to shuffle.

It's all chalk. If that's too much, Settings → Look tones it down. Settings → Feel swaps the line for a pencil that follows your finger, or circles the letters as you go.

## How the words are picked

Each word gets three scores for how common it is: in modern English ([wordfreq](https://github.com/rspeer/wordfreq)), in 46 Victorian novels, and in Shakespeare, the King James Bible and *Paradise Lost*.

A grid wants words that feel good to find, not just common ones. Longer words come first. Plurals, other inflections and dull little words (*get, yet, put, set*) go to the back. Only one word per family makes it in, so *use* and *users* don't both turn up. The weakest fifth of every batch is thrown away.

Dickens and Shakespeare grids also lose anything their books never used, and always carry a word or two of the period: *pallid, sallow* and *gaunt* for one, *hie, ere* and *sate* for the other.

Every puzzle is checked before it ships: no stray runs of letters, no clashes, everything connected, every word makeable from the wheel, and the full-length word always there.

## Running it yourself

It's plain HTML, CSS and JavaScript, with no build step. Browsers won't load the puzzle files from a page opened straight off your disk, so serve the folder instead: on Windows, double-click `Play on this computer.bat`; anywhere else, run `python serve.py` and open `http://localhost:8000`.

## What's where

| | |
|---|---|
| `index.html`, `style.css`, `app.js` | The game |
| `data/pool_<style><difficulty>.json` | The puzzles (`pool_D2.json` is Dickens, medium) |
| `data/valid.txt`, `archaic.txt` | Words accepted as extras; the archaic ones only count in Shakespeare |
| `data/defs.json`, `defs-extra.json` | Meanings for grid words and extras |
| `data/amer.json` | American spellings and their British twins |
| `data/forms.json` | Which grid words are longer forms of shorter ones (*nursed* of *nurse*), for the "longer form is hidden" hint |
| `tools/` | The Python that built all of the above |

To rebuild the data: `fetch.py` → `corpus.py` → `build_words.py` → `gen.py <H|D|S> <1|2|3>` for each pool → `defs.py` → `forms.py`. `build_words.py` wants word lists exported from [SCOWL](https://github.com/en-wl/wordlist).

## Credits

- [Geist Serif](https://vercel.com/font) by Vercel (SIL Open Font Licence) and TeX Gyre Heros by GUST (GUST Font Licence).
- Meanings from [WordNet](https://wordnet.princeton.edu/), spelled the British way.
- Word lists from [SCOWL](https://github.com/en-wl/wordlist), and frequencies from [wordfreq](https://github.com/rspeer/wordfreq).
- The old books from [Project Gutenberg](https://www.gutenberg.org/).
