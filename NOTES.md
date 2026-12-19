# drift: notes on this design

One of three designs for development.sc. Everything it needs is in this folder; nothing is
loaded from another server.

## Where things are now (since the site went live on 2026-12-18)

These notes were written while the design was chosen, when its files lay in one folder. The
live site keeps the same files in other places:

| in these notes | in the site |
| --- | --- |
| `index.html` | `site/home/index.html` |
| `site.css` | `site/shared/site.css` |
| `drift/` | `site/shared/drift/` |
| `fonts/` | `site/shared/fonts/` |
| `tools/render-nebula.mjs` | the same, and it writes into `site/shared/drift/` |

In a page, the shared files are named
`/assets/v-dev/site.css`, `/assets/v-dev/drift/drift.css` and `/assets/v-dev/drift/drift.js`
(see `README.md`).

**sc-blackbox is released:** the home page has its button to the setup instructions again,
and the first line of its footer links the source code of sc-blackbox-mcp on GitHub.
blackbox.development.sc no longer uses this design: it serves the built site of sc-blackbox-mcp,
with its own look, copied into `site/mcp/` by `tools/sync-mcp-site.mjs` (`README.md`, "The
setup instructions").

**The Fankit's notice and logo, and the legal page** (2026-12-18, for the release): every page
of the home page (the home page, `legal/index.html` and the "page not found" page) ends with the
same footer: the links to the source code and to the legal page, the "Made by the Community"
logo of Star Citizen's Fankit and the notice of section 2g of its Fankit Agreement, word for
word. It replaces the two notices of before, which said the same in other words. On wide
windows the logo stands left of the axis, where the names stand; on narrow ones it stands
above the notice. The legal page is a roll of pairs like the home page: the name of each part
left of the axis, its text right of it.

## What the design is

**The idea in one sentence:** a quiet title card over a vast, slow nebula. A bank of pale gas
with a dark cloud of dust in front of it fills the upper right; the name and the few lines of
text stand low on the left, set like the credits at the end of a film: names to the left of an
invisible axis, what they are to the right of it.

**Layout.** The text is anchored to the bottom of the window and grows upward, so the sky above
it stays empty. On wide windows each entry is a pair: its name right-aligned left of the axis,
its text right of it. On narrow windows the name stands above its text. There is one thing to
click: the outlined link to the setup instructions.

**Colours** (all in `site.css`, `:root`):

| name | value | used for |
| --- | --- | --- |
| `--void` | `#05070a` | the ground: page background, the black the picture fades to |
| `--slate` | `#18202a` | shadowed gas, the deep field |
| `--steel` | `#5f6f80` | mid gas, the hairline above the footer |
| `--ash` | `#aab3bd` | quiet text: "In the works", the footer, the notices |
| `--silver` | `#e9ecef` | title, text, the link, the brightest gas |

The picture has three blues of its own, which the page's text does not use: `#0f1e38` in the
glow far behind, `#466a9a` in thin gas and `#96b2d6` in denser gas. Thin gas and the glow are
tinted towards them, a little everywhere and more in wide patches; the densest gas stays near
white. They are set in `tools/render-nebula.mjs` (`DEEP_BLUE`, `BLUE`, `PALE_BLUE`, and `BLUES`
for how much): `everywhere: 0, patches: 0` gives the grey picture back.

**Type.** One family, Jost, a geometric sans-serif with plain round letters. Three weights:
300 for the title (capitals, letter spacing 0.36 em), 400 for text, 500 for the label of the
link. Sizes: title 20 to 38 px with the window, project name 22 px, text 17 px, the notice
14 px without extra letter spacing (the Fankit Agreement asks for at least 10 pt; at 14 px the
notice takes four lines on a wide window). The logo beside it is 96 px, on wide windows 112 px.
A title of several words may wrap ("Legal and privacy" does at 320 px); the lines are balanced.

**All colours, sizes and measures** are custom properties in the one `:root` block at the top
of `site.css`. Change a value there and the page follows.

## The moving background on another page

The background is one piece: the folder `drift/`. To use it on another page, copy the folder
and add three lines:

```html
<link rel="stylesheet" href="drift/drift.css">      <!-- in <head> -->
<script src="drift/drift.js" defer></script>        <!-- in <head> -->

<div class="drift" aria-hidden="true"></div>        <!-- first thing in <body> -->
```

What is in the folder (108.7 kB together):

| file | size | what it is |
| --- | --- | --- |
| `drift.css` | 4.5 kB | the still picture, the grain, where the picture sits |
| `drift.js` | 7.6 kB | the motion, the stars that twinkle and the rest; without it the picture stands still |
| `deep.webp` | 2.9 kB | the dim glow far behind |
| `stars.webp` | 22.9 kB | a tile of small stars that stand still |
| `gas-a.avif`, `gas-b.avif` | 25.7 and 22.2 kB | the lit gas in two states |
| `dust.avif` | 22.9 kB | the dark dust in front |

Honest note on "one element, one file": it is one element and one folder with two small code
files. The stylesheet alone gives the still picture (so the page works without scripts); the
script adds the motion. Both find the pictures next to themselves, so the folder can sit
anywhere.

**What the page must do:**

* Put the page's ground colour on `html` and leave `body` without a background. The piece is
  fixed behind the page (`z-index: -1`); a background on `body` would cover it.
* Keep text readable. The piece does not know where the text is. This page lays a dark shade
  under its text with `.ground::before` (the `--shade-*` values in `site.css`). A page with a
  lot of text can instead set `--drift-veil` to a gradient, for example
  `--drift-veil: linear-gradient(transparent, #05070a 70%)`, which darkens the whole picture
  from the given height down.

**What the page can set** (on `:root`; every one has a value of its own if left out):

| property | here | meaning |
| --- | --- | --- |
| `--drift-ground` | `var(--void)` | colour under the pictures |
| `--drift-core-x`, `--drift-core-y` | `72vw`, `30vh` wide; `68vw`, `12vh` narrow | where the bright core appears in the window. The picture never moves so far that one of its edges could show. |
| `--drift-zoom` | `1`, in portrait `1.2` | 1 covers the window with a little to spare; more shows a closer view |
| `--drift-veil` | none | an optional shade over the picture |
| `--drift-beat` | `250` | milliseconds between two changes (not below 100) |
| `--drift-reach` | `1` | how far the layers travel; 0 = they only fade (not above 1.15) |
| `--drift-pace` | `1` | how fast; 2 = twice as fast |
| `--drift-stars` | `1` | how many stars twinkle; 0.5 = half as many, 0 = none (not above 2) |

**What a visitor gets in each case:**

* Scripts on, motion allowed: the layers drift and fade, and single stars come out and twinkle.
* Reduced motion asked for, or scripts off: the still picture, with all content.
* An old browser that cannot read AVIF pictures (roughly: Safari before 16, Edge before 121,
  Chrome before 85, Firefox before 93): the dim glow, the stars and the grain, without the
  gas. The text stays readable.

## The beat

One timer ticks every **250 ms: 4 visible changes a second**. In each tick the script sets the
position and the opacity of all three layers and the brightness of the stars at once; nothing changes between two ticks, and
nothing is animated smoothly. No layer is scaled.

* The two gas layers are two states of the same gas. They travel together (at most 1.3 % of the
  picture's width, there and back in about 3 minutes) while one turns into the other and back
  in 64 seconds.
* The dust travels the other way, in front of them (at most 2.2 %, about 3 minutes).
* A single step is a fraction of a pixel and about 1 % of opacity, so the motion looks even.
* The stars that twinkle are single points the script adds: one for every 11,000 square pixels
  of the window, 140 at most (about 118 in a 1440 x 900 window, about 30 on a phone). As in a
  real sky there are many faint ones and few bright ones; most are white, some blue-white, a
  few warm. Each wavers at two slow rhythms of its own (3.6 to 9.4 and 1.1 to 2.4 seconds), so
  no two keep time, and a bright star wavers more visibly than a faint one. They change in
  the same tick as the layers, lie in front of the gas and behind the dust, and come out one
  after the other in the first six seconds of motion. Each is a layer of its own, so a change
  of its brightness repaints nothing; a star whose brightness has not changed by a fiftieth
  is left alone. The sky is the same on every visit.

**Rest.** The timer runs only while the tab is visible **and** the window has the focus
(`visibilitychange`, `focus`, `blur`, `document.hasFocus()`). Otherwise there is no timer at
all and the picture stands. When motion resumes it continues where it stopped. Reduced motion
never starts it. `?motion=always` in the address keeps it moving without the focus, for
measuring only; a hidden tab still rests, and nothing else depends on it.

**Measured** (headless Chrome 159 on this Mac, graphics compositing on, 1440 x 900 at two
device pixels per pixel, 12 seconds each; processor time in ms per second, with tracing on,
which adds some):

| state | frames drawn a second | graphics process | page process |
| --- | --- | --- | --- |
| still (no focus from the start) | 0 | 0.8 | 2.5 |
| moving, as built | 4.0 | 5.0 | 10.1 |
| at rest after moving | 0 | 0.4 | 1.8 |
| for comparison: same layers, CSS `steps()` 4 a second | 4.0 | 18.7 | 21.4 |
| for comparison: same layers, smooth CSS animation | 60 | 38.4 | 26.3 |

Moving costs about 1.5 ms of script and style work a second on the page's main thread, with no
layout. At rest the page draws nothing, like a still page.

**Measured again with the stars** (2026-12-18, a visible Chrome window of 1440 x 900 on this
Mac that did not have the focus, `?motion=always`, 20 seconds each, twice; graphics time is
`accumulatedGPUTime` from `ioreg`, per second):

| state | Chrome's graphics time | window server | processor, all of Chrome's processes |
| --- | --- | --- | --- |
| an empty dark page | 0 ms | 20 to 30 ms | 0.1 to 1.6 % of one core |
| moving, without the stars | 0 ms | 32 to 33 ms | 4.1 to 5.4 % |
| moving, with the stars | 10 to 11 ms | 27 to 36 ms | 5.8 to 6.1 % |
| at rest | 0 ms | 23 ms | 3.6 % (1.9 % in an earlier run) |

The stars add about 10 ms of graphics time a second and under 1 % of a core. The window
server's share is the same as for an empty page, within what the Mac's other work adds. The
budget is 60 ms of graphics time a second and 8 % of a core while moving.

These are not the owner's "graphics time" numbers: that measure needs the real screen (120 Hz)
and could not be taken without opening a window. What can be said: the page draws 4 frames a
second, half as many as the stepped case the owner measured at 52 ms, and 15 times fewer than
a smooth animation. It should be measured once on the real screen.

## Fonts and licences

* **Jost** (variable font, weights 100 to 900), Copyright 2020 The Jost Project Authors
  (https://github.com/indestructible-type), under the **SIL Open Font License 1.1**.
  The file is `fonts/jost-latin.woff2` (26.6 kB): the Latin part as Google Fonts serves it,
  unchanged. The licence text is `fonts/OFL.txt` and must stay next to the font.
* If the font does not load, the page falls back to fonts already on the device:
  Futura, Avenir Next, Century Gothic, then the system's sans-serif.
* The favicon (a dot in a ring) and the nebula are drawn by code in this folder. No picture,
  typeface or mark of the game, its maker or any film is used, with one exception: the "Made by
  the Community" logo in the footer, from the official Star Citizen Fankit, which its Fankit
  Agreement lets a non-commercial fan site use unchanged. `site/shared/community/` holds it at
  288 by 288 pixels, only made smaller (`tools/copy-community-logo.mjs`): AVIF 14.7 kB, which
  today's browsers load, WebP 23.2 kB and PNG 34.7 kB, both lossless.

## Changing the texts and adding a project

All text of the home page is in `index.html`; that of the legal page is in `legal/index.html`.

* **Name and first line:** the `<h1 class="title">` and the `<p class="lead">`. Each sentence
  of the lead is a `<span class="lead__line">`; on wide windows each stands on its own line.
  Change the `<title>` and the description in `<head>` to match.
* **A project** is one block:

  ```html
  <section class="pair" aria-labelledby="my-app">
    <h2 class="pair__name" id="my-app">my-app</h2>
    <div class="pair__text">
      <p>What it does, in one or two sentences.</p>
      <p class="go-line"><a class="go" href="https://example.development.sc">Open my-app <span class="go__where">at example.development.sc</span></a></p>
    </div>
  </section>
  ```

  Copy it below the sc-blackbox block and change the `id` (and the `aria-labelledby` that
  points to it), the name, the text and the link. Each project has one link, and its text says
  what it does and where it goes.
* **"In the works"** is the same block with `pair--quiet` and no link. Remove the whole
  section when there is nothing to announce.
* **Room to grow:** the text grows upward from the bottom. With two or three projects it is
  taller than the window and the page scrolls; the nebula stays in place behind it, the shade
  under the text moves with the text. Nothing has to be redrawn.
* **The footer** holds the links to the source code and to the legal page, the "Made by the
  Community" logo and the notice of the Fankit Agreement. The notice is required word for word
  and the logo must stay as it is (`README.md`, "Rules of the site"). It is the same on every
  page: a change goes into all three.

## Changing the nebula

The pictures are made by `tools/render-nebula.mjs` (plain Node, no packages; it needs `cwebp`
and `avifenc` on the PATH to compress them). The page does not load this script.

```
node tools/render-nebula.mjs --preview some/folder
```

It takes about 35 seconds, writes the five pictures into `drift/`, prints their sizes and
writes two previews (at rest, and half a minute later). The settings are at the top of the
file: the seed, where the core sits, where the bank of gas runs, how puffy or thread-like the
gas is, how much of the picture the dust covers. If the core is moved, change the two numbers
`0.72` and `0.3` in `drift.css` too.

## What was checked

* No request leaves the page: 12 requests (2026-12-18, with the logo), all to the page's own
  server, plus inline `data:` pictures (grain). No cookies, no storage, nothing in the console.
  Since the site counts visits (README.md), Cloudflare Web Analytics adds two: its script, and
  one report to Cloudflare.
* Page weight: 146.6 kB as files with the stars and the blues (138.7 kB before them; the compressed weight was not measured again).
  With the logo and the longer notice, 170.2 kB as a browser loads it (AVIF); the checks count
  the largest of the logo's three files, 190.2 kB.
* Without scripts: the still nebula and all content (screenshots at 1440 x 900 and 390 x 844).
* Reduced motion: no layers, two pictures three seconds apart are identical; switching the
  setting while the page is open starts and stops the motion.
* Hidden tab: rests, also with `?motion=always`. Window without the focus: rests, two pictures
  three seconds apart are identical; resumes when the focus returns.
* Keyboard: Tab reaches the links in order (on the home page three: the setup instructions,
  the source code, the legal page); each shows a 2 px silver ring 4 px outside it.
* One `h1`, then `h2` per entry; `main`, `header`, `footer`; `lang="en"`; the background is
  hidden from assistive technology.
* Text contrast against the brightest state the background can take behind it (both gas layers
  at full strength, dust taken away, layers at the ends of their paths, every scroll position):
  lowest 6.87 to 1 (the title at 1024 x 768); required 4.5. Measured at eight window sizes
  from 320 x 568 to 2560 x 1080.
* No sideways scrolling from 320 to 3440 px wide. With the footer of the release (2026-12-18)
  the home page fits without scrolling at 1280 x 800, 1440 x 900 and larger
  (`--roll-height: 42rem`); at 1024 x 768 the last 13 px of the footer are below the window
  (15 px before the footer changed), and at 768 x 1024 and on phones the footer is reached by
  scrolling.
* Opened straight from the disk (`index.html`, no server) it works too. There the browser
  refuses the early loading of the font (a rule for files on disk) and loads it a moment later.

## Open points

* The owner's graphics-time measure has to be taken on the real screen (see "The beat").
* Losing the focus cannot be produced in a headless browser (its windows always report the
  focus). It was tested by making `document.hasFocus()` answer "no" and sending the `blur`
  event. A hidden tab was tested for real.
* Three layers the size of the window are kept on the graphics card while the page is open.
  That costs graphics memory (not measured), not time.
* On very wide screens (3440 px) the gas is enlarged almost twice and is soft. It still reads
  as a cloud; a larger render would add about 60 kB.
