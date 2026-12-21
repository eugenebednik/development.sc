# development.sc

The home page for Star Citizen development projects, and `blackbox.development.sc`, the setup
instructions for sc-blackbox. One small web server on Fly.io (app `development-sc`, one machine
in `iad` that sleeps when nobody visits) serves both names.

The pages of `blackbox.development.sc` are not made here: they are the built site of the repository
[sc-blackbox-mcp](https://github.com/eugenebednik/sc-blackbox-mcp), copied in with
`tools/sync-mcp-site.mjs` (see "The setup instructions" below). This repository serves them.

## Where things are

| path | what it is |
| --- | --- |
| `site/home/` | the pages of `development.sc`: the home page, and the legal page in `legal/` |
| `site/mcp/` | everything `blackbox.development.sc` serves: the built site of sc-blackbox-mcp, copied by `tools/sync-mcp-site.mjs`. Never changed by hand |
| `site/shared/` | the home page's look: `site.css`, the moving background (`drift/`), the typeface (`fonts/`) and the "page not found" page; the icons (`icons/`, and SC Blackbox's own in `icons/blackbox/`) and the "Made by the Community" logo (`community/`), which both names serve; and `share/blackbox.jpg`, the picture shown when a link to `blackbox.development.sc` is shared |
| `Caddyfile` | the web server's settings: which folder answers which name, headers, redirects |
| `Dockerfile` | builds the image that Fly runs |
| `fly.toml` | the Fly settings |
| `tests/` | the checks, and `tests/run.sh` that runs them all |
| `.github/` | what GitHub runs: checks, releases, the daily look at the live site |
| `tools/render-nebula.mjs` | draws the nebula's pictures again (only needed to change the nebula) |
| `tools/render-share-pictures.mjs` | draws the pictures shown when a link is shared (`site/home/share.jpg` and `site/shared/share/blackbox.jpg`) and the icon files; run it again when a name, a first line or the look changes |
| `tools/copy-community-logo.mjs` | makes the site's copies of the "Made by the Community" logo from Star Citizen's Fankit (only needed when CIG publishes a new Fankit) |
| `tools/sync-mcp-site.mjs` | copies the built site of sc-blackbox-mcp into `site/mcp/` |
| `tools/mcp-site-source.txt` | where `site/mcp/` comes from: the commit, the date, a fingerprint of the files. The tool writes it |
| `NOTES.md` | notes on the design: its settings, what was measured, how to add a project |

The home page names the shared files as `/assets/v-dev/...`. The build puts a fingerprint in place of
`dev`: of the shared files and of the `Caddyfile`. A change of either gives the files new
addresses, so they can be cached for good, and Cloudflare, which keeps a file together with its
headers, never goes on serving an old header. Never write a fingerprint by hand.

## Checks

```sh
sh tests/run.sh
```

It builds the site exactly as Fly does, starts it on this computer and checks it. It needs
Docker, Node 22 or newer, and Chrome. What it checks:

| file | what it checks |
| --- | --- |
| `tests/pages.test.mjs` | what the home page, the legal page and the "page not found" page must hold: title, description, one main heading, their own address, the Fankit's notice word for word with the logo beside it and the links in the footer, the tags of a shared link, the sitemap, nothing the security policy would block, and a first visit under 250 kB. The logo's three files and the two share pictures. For `site/mcp/`: that it is exactly what the tool copied, that every page says the project is unofficial and has nothing the security policy would block. No file of either holds an e-mail address |
| the W3C's HTML checker | the pages are valid HTML, those of `site/mcp/` too |
| `tests/server.test.mjs` | what the server answers under each name: pages, the legal page, shared files and their kinds, the "page not found" page, headers, redirects, robots.txt, that AI assistants get the page. Under `blackbox.development.sc`: the logo at `/look/community/`, the share picture at `/share.jpg`, the version file at `/latest.json`, and everything `site/serving.md` of sc-blackbox-mcp asks: the kind of each file, the headers, `no-cache` with an ETag and a 304, CORS on Markdown and text, 405, the redirects of folders, the same bytes for every reader |
| `tests/browser.test.mjs` | the pages in a real Chrome at 1440, 390 and 320 pixels: nothing fails to load, the browser complains about nothing, nothing is wider than the window, the notice is at least 14 px and the logo is whole, square, at least 96 px and neither faded nor filtered, the stars twinkle, and a visitor who asked for less motion gets the still picture. The front page of `blackbox.development.sc` at 1440 and 390: nothing fails to load, no complaint, and the copy button copies |

When a browser check fails, its screenshots are in `test-output/`.

The same server checks run against the live site with:

```sh
SITE_ORIGIN=live node --test tests/server.test.mjs
```

The checks of `blackbox.development.sc` that need the built site of sc-blackbox-mcp form the group
"after the release". Against a live site that does not have it yet, leave them out with
`BEFORE_RELEASE=1`.

## The setup instructions (blackbox.development.sc)

The repository sc-blackbox-mcp builds its site into its folder `site/dist/` and checks it
there; its `site/serving.md` says what the web server must do. This repository copies that
folder and serves it: the block of `blackbox.development.sc` in the `Caddyfile` follows
`serving.md`, and `tests/server.test.mjs` checks every rule of it.

To serve a new version of that site, on a new branch:

```sh
node tools/sync-mcp-site.mjs ../sc-blackbox-mcp
sh tests/run.sh
```

The tool gives `site/mcp/` exactly the files of `../sc-blackbox-mcp/site/dist/` and removes
those the built site no longer has. It writes the commit and the date into
`tools/mcp-site-source.txt`, and prints what it did, for example:

```text
site/mcp/ now holds the built site of /Users/me/Code/sc-blackbox-mcp.
  commit 0bc4a6b (committed 2026-12-18T18:23:49-08:00), site/dist as committed
  93 files: 0 added, 2 changed, 0 removed, 91 the same
    changed  index.html
    changed  install.md
  wrote tools/mcp-site-source.txt

Next: sh tests/run.sh, then commit site/mcp/ and tools/mcp-site-source.txt together.
```

Run twice with the same checkout, it changes nothing. It ends with an error and says so when:

* `site/dist` of that checkout has changes that are not committed: commit them there, sync again;
* the skill has a page of its own in a new folder (an `index.html` that is the skill's file,
  not a list the build wrote): the server must answer that folder with 404, so add the folder
  to `@own_pages` in the `Caddyfile`.

Then commit `site/mcp/` and `tools/mcp-site-source.txt` together and open a pull request. Never
change a file in `site/mcp/` by hand: the page checks compare the folder with the fingerprint
the tool wrote. A correction belongs in sc-blackbox-mcp, then sync again.

## Try it on this computer

```sh
docker build -t development-sc:local .
docker run --rm -p 127.0.0.1:8910:8080 development-sc:local
```

The server answers by host name, so ask it with the name:

```sh
curl -H 'Host: development.sc' http://127.0.0.1:8910/
curl -H 'Host: blackbox.development.sc' http://127.0.0.1:8910/
```

To see it in Chrome, start Chrome with
`--host-resolver-rules="MAP development.sc 127.0.0.1,MAP blackbox.development.sc 127.0.0.1"`
and open `http://development.sc:8910/`.

## Releases

GitHub does them (`.github/workflows/`):

* **Every pull request:** the checks above (`ci`, job `test`).
* **Every change of `main`:** the checks, then the release to Fly, then the server checks against
  the live site (`ci`, jobs `test` and `deploy`). A change that fails a check is not released.
* **Once a day:** the server checks against the live site (`live`). It also looks at the
  certificates. GitHub sends an e-mail when it fails.
* **Once a day:** `main` is released again (`ci`), so that the facts on the front page of
  blackbox.development.sc (`tools/fill-facts.mjs`) stay fresh.
* **Once an hour:** `refresh` asks GitHub and OpenSSF Best Practices whether SC Blackbox has a
  newer release, a new badge level or another number of stars than the live front page shows
  (`tools/facts-changed.mjs`). Only then does it start `ci`, which releases the site again. The
  programs learn of a new release from the live site, so it reaches them within the hour.
* **Once a month:** Dependabot opens one pull request for the build steps and one for the web
  server's image, when there is something newer.

The release needs one secret in the repository, `FLY_API_TOKEN`: a key that can release this one
Fly app and nothing else. This command makes the key and stores it without showing it:

```sh
fly tokens create deploy -a development-sc | gh secret set FLY_API_TOKEN -R eugenebednik/development.sc
```

A release by hand, from this folder, is `fly deploy --ha=false`. After any release, open
https://development.sc and https://blackbox.development.sc and look at both, on a phone too.

## For search engines and shared links

* Each name has a `robots.txt` that lets every robot in and names its `sitemap.xml`. A new page
  of the home page goes into its sitemap (the checks fail until it does). Those of
  `blackbox.development.sc` come with its built site.
* Every page names its own address (`rel="canonical"`), and has a title and a description of its
  own. The home page also gives the site's name as data (`application/ld+json`).
* A link to a page of the home page shared in a chat or on a social site shows the page's title,
  one line and `https://development.sc/share.jpg` (1200 by 630), with words for those who
  cannot see it (`og:image:alt` and `twitter:image:alt`). The pages of `blackbox.development.sc`
  name `https://blackbox.development.sc/share.jpg`, the server's picture for them
  (`site/shared/share/blackbox.jpg`). The words on both pictures are in
  `tools/render-share-pictures.mjs`. Each picture carries the "Made by the Community" logo in a
  corner and the trademark line of the Fankit's guidelines, as those guidelines ask of a fan
  project's pictures.
* The icons (`favicon.ico`, `favicon.svg`, `apple-touch-icon.png`) are in `site/shared/icons/`,
  served at the top of `development.sc`. `blackbox.development.sc` serves its own at the same
  addresses, from `site/shared/icons/blackbox/`: they are made from the logo of
  sc-blackbox-mcp (its `logo/README.md`). `favicon.svg` is its `logo/icon-small.svg` without
  the comments above the drawing; `favicon.ico` holds that drawing at 32 and 48 pixels; and
  `apple-touch-icon.png` is its `logo/icon.svg` at 180 pixels, all made with `rsvg-convert`.
  After a change to the logo, make them again.

## Rules of the site

* No person's name, no e-mail address, no game artwork. The one thing of CIG's on the site is the
  "Made by the Community" logo of the official Star Citizen Fankit (19 November 2025), which its
  Fankit Agreement lets a non-commercial fan site use. It is used as that agreement and its
  guidelines say: unchanged (never recoloured, faded, outlined, cropped or stretched: only made
  smaller, by `tools/copy-community-logo.mjs`), and never on a page that sells something.
* Every page of the home page carries, in its footer, the notice of section 2g of the Fankit
  Agreement word for word, at 14 px or more (the agreement asks for 10 pt), with the logo beside
  it and the links to the source code and to the legal page. The pages of
  `blackbox.development.sc`, made in sc-blackbox-mcp, carry the same notice, with the logo that
  this server serves for them at `/look/community/`, and say that the project is unofficial and
  independent.
* The legal page (`https://development.sc/legal/`) says what the site does with a visit. When the
  site changes what it sends, keeps or loads (a log, a cookie, a script, a new company in front
  of it), change that page in the same pull request, and its date.
* Visits are counted with Cloudflare Web Analytics, and only with it. Cloudflare adds its script
  to the pages of `development.sc` and `www` by itself (its "automatic setup"); the deploy adds
  the same script to the pages of `blackbox.development.sc` with `tools/add-analytics.mjs`, whose
  token is public: every page carries it. The security policy lets in that one script and its
  reports, and nothing else from another server.
* Whatever moves must stay light on the graphics card: see "The beat" in `NOTES.md` before
  changing the background.
* `blackbox.development.sc` is read by AI agents. Its DNS record stays "DNS only" at Cloudflare, and
  nothing that blocks bots may stand in front of it. Every reader gets the same bytes, and every
  file is sent with `Cache-Control: no-cache`, never `immutable`: a correction to the install
  steps must reach every agent at once.
* `www.development.sc` and the app's own `fly.dev` address only redirect to `development.sc`.
* `mcp.development.sc`, the setup site's first name, only redirects to the same address on
  `blackbox.development.sc`, for agents and people who still have the old one. Keep its DNS records.
* Browsers are told to use https for `development.sc` and `blackbox.development.sc` themselves, not
  for every name under them. An app on a home network may get a name under `development.sc`
  and have no https. Do not add `includeSubDomains` to the header.
* The Fankit Agreement (section 2k) asks for the address of the fan site, and of every name that
  redirects to it, to be given to CIG, and given again when one changes: `development.sc`,
  `www.development.sc`, `blackbox.development.sc` and `mcp.development.sc`. The agreement names
  where; only the owner sends it.
