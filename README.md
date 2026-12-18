# development.sc

The home page for Star Citizen development projects, and `mcp.development.sc`, the setup
instructions for sc-blackbox. One small web server on Fly.io (app `development-sc`, one machine
in `iad` that sleeps when nobody visits) serves both names.

## Where things are

| path | what it is |
| --- | --- |
| `site/home/` | the pages of `development.sc` |
| `site/mcp/` | the pages of `mcp.development.sc` |
| `site/shared/` | the look both share: `site.css`, the moving background (`drift/`), the typeface (`fonts/`) and the "page not found" page |
| `Caddyfile` | the web server's settings: which folder answers which name, headers, redirects |
| `Dockerfile` | builds the image that Fly runs |
| `fly.toml` | the Fly settings |
| `tests/` | the checks, and `tests/run.sh` that runs them all |
| `.github/` | what GitHub runs: checks, releases, the daily look at the live site |
| `tools/render-nebula.mjs` | draws the nebula's pictures again (only needed to change the nebula) |
| `tools/render-share-pictures.mjs` | draws the picture shown when a link is shared (`share.jpg`) and the icon files; run it again when a page's name, its first line or the look changes |
| `NOTES.md` | notes on the design: its settings, what was measured, how to add a project |

Pages name the shared files as `/assets/v-dev/...`. The build puts a fingerprint in place of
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
| `tests/pages.test.mjs` | what every page must hold: title, description, one main heading, the two notices word for word, nothing the security policy would block, no e-mail address, and a first visit under 200 kB |
| the W3C's HTML checker | the pages are valid HTML |
| `tests/server.test.mjs` | what the server answers under each name: pages, shared files and their kinds, the "page not found" page, headers, redirects, robots.txt, that AI assistants get the page |
| `tests/browser.test.mjs` | the pages in a real Chrome at 1440, 390 and 320 pixels: nothing fails to load, the browser complains about nothing, nothing is wider than the window, the stars twinkle, and a visitor who asked for less motion gets the still picture |

When a browser check fails, its screenshots are in `test-output/`.

The same server checks run against the live site with:

```sh
SITE_ORIGIN=live node --test tests/server.test.mjs
```

## Try it on this computer

```sh
docker build -t development-sc:local .
docker run --rm -p 127.0.0.1:8910:8080 development-sc:local
```

The server answers by host name, so ask it with the name:

```sh
curl -H 'Host: development.sc' http://127.0.0.1:8910/
curl -H 'Host: mcp.development.sc' http://127.0.0.1:8910/
```

To see it in Chrome, start Chrome with
`--host-resolver-rules="MAP development.sc 127.0.0.1,MAP mcp.development.sc 127.0.0.1"`
and open `http://development.sc:8910/`.

## Releases

GitHub does them (`.github/workflows/`):

* **Every pull request:** the checks above (`ci`, job `test`).
* **Every change of `main`:** the checks, then the release to Fly, then the server checks against
  the live site (`ci`, jobs `test` and `deploy`). A change that fails a check is not released.
* **Once a day:** the server checks against the live site (`live`). It also looks at the
  certificates. GitHub sends an e-mail when it fails.
* **Once a month:** Dependabot opens one pull request for the build steps and one for the web
  server's image, when there is something newer.

The release needs one secret in the repository, `FLY_API_TOKEN`: a key that can release this one
Fly app and nothing else. This command makes the key and stores it without showing it:

```sh
fly tokens create deploy -a development-sc | gh secret set FLY_API_TOKEN -R eugenebednik/development.sc
```

A release by hand, from this folder, is `fly deploy --ha=false`. After any release, open
https://development.sc and https://mcp.development.sc and look at both, on a phone too.

## For search engines and shared links

* Each name has a `robots.txt` that lets every robot in and names its `sitemap.xml`. A new page
  goes into its name's sitemap.
* Every page names its own address (`rel="canonical"`), and has a title and a description of its
  own. The home page also gives the site's name as data (`application/ld+json`).
* A link shared in a chat or on a social site shows the page's title, one line and `share.jpg`
  (1200 by 630). The words on the picture are in `tools/render-share-pictures.mjs`.
* The icons (`favicon.ico`, `favicon.svg`, `apple-touch-icon.png`) are in `site/shared/icons/`
  and are served at the top of both names.

## Rules of the site

* No person's name, no e-mail address, no game artwork or logo. The two notices in the footer
  stay on every page, in their wording.
* Whatever moves must stay light on the graphics card: see "The beat" in `NOTES.md` before
  changing the background.
* `mcp.development.sc` is read by AI agents. Its DNS record stays "DNS only" at Cloudflare, and
  nothing that blocks bots may stand in front of it.
* `www.development.sc` and the app's own `fly.dev` address only redirect to `development.sc`.
* Browsers are told to use https for `development.sc` and `mcp.development.sc` themselves, not
  for every name under them. An app on a home network may get a name under `development.sc`
  and have no https. Do not add `includeSubDomains` to the header.
