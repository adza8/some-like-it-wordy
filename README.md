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

A grid wants words that feel good to find, not just common ones. Longer words come first. Plurals, other inflections and dull little words (*get, yet, put, set*) go to the back. Only one word per family makes it in, so *use* and *users* don't both turn up, and near-twins and rhymes are kept to a minimum: *sing, sling* and *slang* won't crowd one grid, nor will *hail* and *snail*. Each puzzle is the best of 240 tries, judged on its words first and its fit second, and a stronger word gets swapped into any slot it fits. What makes a word rewarding is mostly *when you learnt it*. Each word is scored against age-of-acquisition ratings for about 50,000 English words ([Kuperman et al.](https://doi.org/10.3758/s13428-012-0210-4)): the sweet spot is roughly 7 to 11 years old, *grief, forge, foreign, fringe*. Toddler words (*frog, gone*) count against a grid, and so do words most people barely know (*tepid, ire*), except in Shakespeare. Plurals and short *-ing* and *-ed* forms are left out when the plain word would do; long ones (*seated, lashing*) can stay. When two words echo, the more vivid one keeps its place: *nail* over *snail*, judged by the [Lancaster Sensorimotor Norms](https://doi.org/10.3758/s13428-019-01316-z). Grids also favour a spread of lengths and syllables, and avoid stacking words that start the same way.

Crossword filler (*tee, lea, eta, dun*) never makes a grid, though it still counts as an extra, and neither do number words unless nothing else fits. The weakest fifth of every batch is thrown away.

Dickens and Shakespeare grids also lose anything their books never used (old words the novels just happen to skip, like *align* and *snag*, are let through), and lean towards words of the period: *pallid, gaunt* and *gnash* for one, *hie, ere* and *prate* for the other. Truly old words (*mien, erst, nigh*) are Shakespeare's alone.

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
| `tools/` | The Python that built all of the above, plus `crosswordese.txt` (filler kept out of grids), `oldwords_s_only.txt` (old words kept to Shakespeare), `old_unrecorded.txt` (old words the novels never use, allowed in Dickens), `aoa.json` (learned-age ratings), `sensory.json` (sensory ratings) and `defined.json` (words with meanings) |

To check which version is running, look at the bottom of Settings, or the window that `Play on this computer.bat` opens.

To rebuild the data: `fetch.py` → `corpus.py` → `build_words.py` → `gen.py <H|D|S> <1|2|3>` for each pool → `defs.py` → `forms.py`. `build_words.py` wants word lists exported from [SCOWL](https://github.com/en-wl/wordlist).

## Credits

- [Geist Serif](https://vercel.com/font) by Vercel (SIL Open Font Licence) and TeX Gyre Heros by GUST (GUST Font Licence).
- Meanings from [WordNet](https://wordnet.princeton.edu/), spelled the British way.
- Word lists from [SCOWL](https://github.com/en-wl/wordlist), and frequencies from [wordfreq](https://github.com/rspeer/wordfreq).
- Age-of-acquisition ratings from Kuperman, Stadthagen-Gonzalez & Brysbaert (2012), and sensory ratings from the Lancaster Sensorimotor Norms (Lynott et al., 2020).
- The old books from [Project Gutenberg](https://www.gutenberg.org/).
