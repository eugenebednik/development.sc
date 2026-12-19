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

## The beat: the finale (live since 2026-12-18)

The owner chose the design "finale" from three, then it was made light. What it does, its
knobs, its pictures and how it was measured:

### The idea

Like the end credits of a film: the page opens on a dark star field, the nebula slowly glows up
out of the dark, swells, fills with rich blue light at its core and silver at its edges, and at
its height blue flashes ripple through the gas from one place to the next; then it all recedes
into the dark and rests, and the cycle begins again.

### What moves and how

Everything changes on one timer, the beat (250 ms, 4 a second). Nothing changes between two
beats, and only opacity and transform change, so the graphics card only puts the same pictures
together again: no layout, no paint, no new raster while it moves (checked with Chrome traces,
see below). It rests while the tab is hidden or the window is not the one in use. People who ask
for less motion get a still picture. `?motion=always` keeps it moving without the focus, and
`?at=38` starts the clock at that second of the cycle (38 to 55 is the height), to look at a
moment without waiting.

Every layer the browser keeps apart costs work on every beat, so there are few of them.

Back to front:

| layer | what it does |
| --- | --- |
| `deep.webp` + `stars.webp` twice | stand still. The star tile is laid a second time, smaller and shifted, so the field is twice as dense and finer without a second picture. This is the dense field of stars. |
| `.drift__gas` (a box) | carries the gas at rest, the whole height and the flashes. It swings on a slow path (1% across in 184 s, 0.7% down in 232 s) and grows from the core: 4.5% larger at the height. Its pictures are not rasterized again when it grows (an `<img>` layer is drawn from the picture itself and only scaled). |
| `gas-a.avif` | the gas at rest: dim, grey and silver. Opacity 1 at rest; it fades out as 1 − g⁴ while gas-b fades in (g is the glow, 0 at rest, 1 at the height), and is 0 at the height, when the browser does not draw it. |
| `gas-b.avif` | the whole height in one picture: the blue light behind the gas, the gas at rest, and over it the gas at its height, drawn wider (16% more reach), brighter, with sharper threads, rich blue at the core, silver at the edges. Opacity g: 0 at rest (not drawn), 1 at the height. |
| `.drift__flash` x 10 | one cell each of `flashes.avif`, laid exactly over the gas it lights. |
| `.drift__stars` | a few dozen single stars that twinkle on the beat (one per 16,000 px² of the window, at most 100: 81 at 1440 x 900, 21 at 390 x 844) and come out one after the other at the start. |
| `dust.avif` | the dark dust in front, drifting the other way (2.2% across in 168 s). |

So at most five pictures as large as the window are drawn (the deep field with its stars, the
two pictures of gas, the dust, the grain); four at rest and at the height.

**The cycle** (96 s at pace 1, from `--drift-cycle`): 40% glowing up (38 s), 18% at the height
(17 s), 34% receding (33 s), 8% at rest in the dark (8 s). Glowing up and receding are eased
(smoothstep). The opacities change by at most about 1% a beat and the size by at most 0.05% a
beat (half a pixel at the far edge of a wide window), so the slow motion reads as smooth. It
starts at rest: the stars come out first, then the nebula glows up, like a film's opening.

Why 1 − g⁴: gas-b already holds gas-a, so gas-a must go as gas-b comes. Of the curves tried
against the first version's three separate layers (1 − g, 1 − g^1.5, 1 − g², 1 − g³, 1 − g⁴,
1 − g⁶), 1 − g⁴ comes closest through the whole rise: 0.2 to 0.3 of a level on average, at most
1.2% of the pixels off by more than 4 levels (of 255).

**The flashes.** Each cycle has its own, the same on every visit (seeded by the cycle's number):
one or two faint ones while the nebula glows up (lightning far off), three ripples at the height,
each running along the bank from one place to its neighbours, 2 or 4 beats apart, getting
fainter as they go, and one faint one as it recedes. A flash lasts 15 beats (3.75 s): it lights
over two beats, flickers once, and fades. Every flash starts on a beat. A flash is not a lamp: it
is the gas's own threads at that place drawn in bright blue and near-white, so it looks like
light inside the cloud.

**Less motion:** the still picture shows the height (dust, gas-b, the stars, the deep field),
without flashes or twinkling stars. Without the script the still picture is the rest.

### The knobs in site.css (`:root`)

| property | default | what it does |
| --- | --- | --- |
| `--drift-beat` | 250 | milliseconds between two changes |
| `--drift-reach` | 1 | how far the gas and dust swing (up to 1.15) |
| `--drift-pace` | 1 | how fast the nebula's time runs; 2 doubles it (flashes keep their own speed) |
| `--drift-cycle` | 96 | seconds from the dark to the height and back to the dark (at least 24) |
| `--drift-swell` | 1 | how much the gas and its light grow at the height; 0 keeps their size |
| `--drift-flashes` | 1 | how bright the flashes are; 0 leaves them out (and does not load `flashes.avif`) |
| `--drift-stars` | 1 | how many stars twinkle; 0 leaves them out. Each is a layer: more cost more on every beat |
| `--drift-core-x`, `--drift-core-y`, `--drift-zoom` | as before | where the core appears and how close the view is |

The shape of the cycle (shares for rising, height and receding, the growth, the fade of gas-a,
the flash's flicker, the ripple's step) is in the constants at the top of each section of
`drift.js`.

### The pictures

All by `tools/render-nebula.mjs` (a changed copy of the site's script; plain Node, needs `cwebp`
and `avifenc`, runs in about 10 s): `node tools/render-nebula.mjs` writes into
`site/shared/drift/`, `--preview DIR` also writes PNG previews (rest, half, height, every flash
at once, one flash, the flash atlas, and grey maps of the lit gas and its billows), `--half`
renders a quick half-size preview only.

| picture | size | what it is |
| --- | --- | --- |
| `deep.webp` | 2.4 kB | the same glow far behind, at 62% of the first design's brightness: the rest is darker |
| `stars.webp` | 36.6 kB | 2,300 stars instead of 1,100, finer |
| `gas-a.avif` | 20.9 kB | the gas at rest (`REST`) |
| `gas-b.avif` | 37.9 kB | the whole height: the blue light (`BLOOM`, drawn 7% larger than the gas, as the first version grew it), gas-a, and the gas at its height (`PEAK`) over them. Encoded at quality 62 instead of 68, which keeps all the pictures under 140 kB and loses 0.19 of a level on average (0.17 at 68) |
| `flashes.avif` | 16.7 kB | 10 cells of 256 px, the lit threads at 10 places, stretched along the bank |
| `dust.avif` | 22.9 kB | unchanged |
| **all** | **137.4 kB** | the first version had 138.1 kB (with `bloom.avif`, now gone); the first visit is about 241 kB with the font, page, styles, script and the logo (the checks allow 250 kB); with less motion 163 kB |

Both gas states come from one shape of the gas, so one turns into the other without a seam. The
flash places are chosen by the script (lit threads, not already the brightest gas, a few in the
strip a phone shows) and printed; they are copied into `SITES` in `drift.js`. If the gas is drawn
again, copy them again. Only `gas-b.avif` changed when it was made light: the other five pictures
are byte for byte the same.

### Made light (2026-12-18)

#### Why it was heavy

Measured in headless Chrome (the same Chrome, on the M1 Pro's own graphics chip through Metal),
against the first design ("current"):

1. **The blue light was rasterized again on every beat at common window sizes.** `bloom.avif`
   was a layer with a scale of its own (it grew 7% more than the gas) that changed on every beat
   while the nebula rose or receded, 74 s of each 96 s. At 1512 x 982 and 1728 x 1117 at ratio 2
   (the MacBook Pro's usual windows) and on a 390 x 844 phone at ratio 3, Chrome drew that
   window-sized layer again each time: about 40 raster tasks a second on the desktop sizes,
   45 to 75 on the phone (2,245 in 30 s while rising), done in the GPU process. At 1440 x 900 and
   2560 x 1440 it did not, which is why the first checks (at 1440 x 900) missed it. The pictures
   that only share the box's scale (gas-a, gas-b, dust) were never rasterized again. This is the
   likeliest cause of what the owner saw: the GPU process busy all the time.
2. **Twice the layers.** 222 composited layers at 1440 x 900 against 129 (199 twinkling stars
   against 118, ten flashes, the light), 74 against 41 on the phone. The browser's work on every
   beat grows with the number of layers: without twinkling stars the first version's renderer
   used 8.0 ms of thread time a second and its GPU process 6.3; with its 199 stars 19.1 and 10.4;
   with 80 stars 9.0 and 6.8 (at the height, 1440 x 900, ratio 2).
3. **Six window-sized pictures drawn** while the blue light showed, against five.

What it was not: frames were drawn only on the beat (4 a second) in every design and every
moment; nothing was painted again while it moved; no picture is larger than the window needs
(the gas pictures are 2,000 px wide and drawn 3,168 px wide at 1440 x 900 at ratio 2, and 4,458
on the phone, so they are enlarged, never shrunk); and the growth of the box does not make Chrome
rasterize its pictures again (traced: one raster task in 10 s while it grew, a flash lit for the
first time).

#### What changed

* The blue light is drawn into gas-b, and gas-b holds the whole height (light, gas at rest, gas
  at its height). No layer has a scale of its own any more, so nothing is rasterized again.
  gas-a fades out as gas-b fades in, so one picture of gas is drawn at rest and at the height
  (four window-sized pictures then, five while rising or receding; current always draws five).
* 81 twinkling stars instead of 199 at 1440 x 900, 21 instead of 51 on the phone (one per
  16,000 px² instead of 6,500, at most 100 instead of 240). The dense field that stands still is
  unchanged.
* The still picture for less motion needs two pictures fewer (gas-b holds the height).
* `bloom.avif` is gone; gas-b is 37.9 kB. Everything else is as it was.

#### Measured

Headless Chrome, a fresh profile for each run, `?motion=always` from the start (the rise) or with
`?at=38` (the height and the start of the fall), 30 s each, two rounds interleaved for the
processor figures (their mean), one more run for layers, raster and memory. "Thread ms/s" is the
processor time the process's threads used per second, from the trace (steadier than `ps` while
the Mac is in use); `ps` gives the whole process, in per cent of one core. The GPU memory is
Chrome's own count in the GPU process (textures and caches; it moves with Chrome's caches).

| window, moment | design | frames/s | GPU process % (ps) | renderer % (ps) | GPU process thread ms/s | renderer thread ms/s | layers | window-sized pictures drawn | raster tasks in 30 s | GPU memory MB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1440 x 900 @2, rise | first finale | 4.0 | 2.2 | 3.3 | 13.4 | 24.1 | 222 | 6 | 109 | 168 |
| | **light** | 4.0 | 1.6 | 2.0 | 9.8 | 12.7 | 103 | 5 | 40 | 157 |
| | current | 4.0 | 1.5 | 1.9 | 8.8 | 12.0 | 129 | 5 | 24 | 151 |
| 1440 x 900 @2, height | first finale | 4.0 | 1.8 | 2.4 | 10.8 | 17.0 | 222 | 6 | 112 | 157 |
| | **light** | 4.0 | 1.6 | 2.0 | 9.7 | 12.6 | 103 | 4–5 | 62 | 197 |
| | current | 4.0 | 1.3 | 1.8 | 7.5 | 11.1 | 129 | 5 | 24 | 150 |
| 390 x 844 @3, rise | first finale | 4.0 | 3.0 | 2.3 | 16.6 | 13.1 | 74 | 6 | 2,245 | 302 |
| | **light** | 4.0 | 1.3 | 1.8 | 7.9 | 9.8 | 43 | 5 | 15 | 130 |
| | current | 4.0 | 1.3 | 1.9 | 8.2 | 9.8 | 41 | 5 | 21 | 235 |
| 390 x 844 @3, height | first finale | 4.0 | 2.3 | 1.8 | 13.0 | 10.8 | 74 | 6 | 1,338 | 249 |
| | **light** | 4.0 | 1.0 | 1.5 | 5.9 | 7.7 | 43 | 4–5 | 23 | 128 |
| | current | 4.0 | 1.0 | 1.5 | 6.7 | 7.6 | 41 | 5 | 21 | 235 |

At 1728 x 1117 at ratio 2 (a MacBook Pro 16" window, where the first version rasterized the blue
light again on every beat), from the start, 30 s, one round:

| design | frames/s | GPU process % (ps) | renderer % (ps) | GPU process thread ms/s | renderer thread ms/s | twinkling stars |
| --- | --- | --- | --- | --- | --- | --- |
| first finale | 4.0 | 2.7 | 2.5 | 14.9 | 15.2 | 240 |
| **light** | 4.0 | 1.0 | 1.1 | 5.3 | 6.0 | 100 |
| current | 4.0 | 1.1 | 1.5 | 6.6 | 9.3 | 140 |

The raster tasks of the light version and of current are almost all one-offs: a star rasterized
once when it first comes out, a flash when it is first lit. No paint and at most two image
decodes in any run. No console message and no failed request in any run (current's preview
folder lacks the favicons, which is not the design). The rounds differed by up to 50% (the Mac
was in use), so differences of a millisecond or two between the light version and current are
within the noise; the first version's raster storm and layer count are not.

#### What of the look changed

* At the height, at rest and in between it is the same picture: shot at the same moments as the
  first version, the height differs by 0.23 of a level on average (0.02% of the pixels by more
  than 4, which are the twinkling stars), the rest by 0.01.
* The blue light no longer lags the gas by 3.4 s or grows on its own, so while rising and
  receding the core is a little bluer early and a little less blue late: 0.6 of a level on
  average at 20 s and 70 s. Side by side the two cannot be told apart by eye.
* Fewer stars twinkle (81 instead of 199 on a desktop, 21 instead of 51 on a phone); the dense
  field that stands still is the same. On the phone a few fewer bright points show in the dark
  below the cloud.
* The still picture for less motion draws the light 7% larger, as the moving height does (the
  first version's still picture drew it at its first size): 0.4 of a level on average.

#### Not measured, and what is left

* The graphics card's own time in a visible window on the owner's Mac, and Chrome's processor
  use there: the headless figures are an indication. The owner's 50% (GPU process) and 35%
  (renderer) were not reproduced in headless at 1440 x 900; the raster storm at 1512 x 982 and
  1728 x 1117 is the measured candidate for it, and it is gone.
* Left: at some window sizes (2560 x 1440 here) a lit flash is rasterized again while the box
  grows, about 12 small raster tasks over the few seconds a faint flash shows while rising, as in
  the first version. A `will-change: transform` hint on the flashes did not change it.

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

It writes the six pictures into `site/shared/drift/`, prints their sizes and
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
