#!/bin/sh
# Builds the site exactly as Fly does, starts it on this computer and runs every check on it.
# The build machine runs this same file. It needs Docker, Node 22 or newer, and Chrome.
#
#   sh tests/run.sh
set -eu
cd "$(dirname "$0")/.."

IMAGE=development-sc:test
NAME=development-sc-test
PORT="${PORT:-8910}"
# The W3C's HTML checker, at a fixed release so that a check never changes by itself.
CHECKER=ghcr.io/validator/validator@sha256:337fe2ca0a192bc888ab8c06da6780c70b8cc0fa759d8c41e8601b7de67e3cdb

step() { printf '\n== %s\n' "$1"; }

step "What the pages hold"
node --test tests/pages.test.mjs

step "The facts of the front page of blackbox.development.sc are read and written as agreed"
node --test tests/facts.test.mjs

step "The hourly check puts blackbox.development.sc live again only for a new release, badge level or star count"
node --test tests/facts-changed.test.mjs

step "Cloudflare Web Analytics goes into the pages of blackbox.development.sc as agreed"
node --test tests/analytics.test.mjs

step "The pages are valid HTML"
# Every page that is served as a page. The pages of the skill itself (tools/mcp-site-source.txt,
# "own page") are files of the skill that blackbox.development.sc sends as text, never as pages:
# sc-blackbox-mcp, where they are made, answers for them. They are named here when left out.
own=$(sed -n 's|^own page: |mcp/|p' tools/mcp-site-source.txt)
for page in $own; do
  echo "Left out: site/$page (a file of the skill, sent as text)"
done
pages=$(cd site && find . -name '*.html' | sed 's|^\./||' | grep -v -x -F "$own" | sed 's|^|/site/|')
docker run --rm -v "$PWD/site:/site:ro" "$CHECKER" vnu --stdout $pages

step "Build the site"
docker build --quiet --tag "$IMAGE" .
docker rm --force "$NAME" >/dev/null 2>&1 || true
docker run --detach --name "$NAME" --publish "127.0.0.1:$PORT:8080" "$IMAGE" >/dev/null
trap 'docker rm --force "$NAME" >/dev/null 2>&1 || true' EXIT

tries=0
until curl --silent --fail --max-time 2 "http://127.0.0.1:$PORT/healthz" >/dev/null; do
  tries=$((tries + 1))
  if [ "$tries" -ge 30 ]; then
    echo "The site did not start within 30 seconds. Its log:" >&2
    docker logs "$NAME" >&2
    exit 1
  fi
  sleep 1
done

step "What the server answers"
SITE_ORIGIN="http://127.0.0.1:$PORT" node --test tests/server.test.mjs

step "The pages in a real browser"
SITE_ORIGIN="http://127.0.0.1:$PORT" node --test tests/browser.test.mjs

printf '\nEvery check passed.\n'
