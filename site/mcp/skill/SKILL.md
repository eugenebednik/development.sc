---
name: sc-blackbox
description: Build, test or fix an app or tool that reads Star Citizen's game telemetry or triggers game actions through CIG's public developer APIs (the Star Citizen SDK), with the sc-blackbox MCP server and its fake game. Use this when a person says "build me an app that ..." about their ship, their character or their game data (a dashboard, a display on a phone or second screen, a button box, an overlay, a logger, lights), or wants the sc-blackbox server installed, checked or explained. For developers; not for playing the game.
license: MIT (LICENSE in this folder). CIG's files in references/sdk are under CIG's own licence, references/sdk/LICENSE.
compatibility: Needs the program sc-blackbox-mcp on this computer, connected to your agent as a local MCP server (stdio). references/install.md says how to get it.
metadata:
  version: "0.1.0"
  sdk-release: "sc-5.0.4"
---
# sc-blackbox

sc-blackbox is an MCP server for developers who build apps and tools for Star Citizen on
CIG's Star Citizen SDK. Today the SDK has one API: game telemetry, the live data the game
sends about the player's ship and character, and a way to trigger game actions. The server
gives you the API reference, CIG's documents, guides, a fake game to test against and tools
to look at telemetry. It is not for playing the game.

This project is unofficial and independent. It is neither endorsed nor supported by Roberts
Space Industries or Cloud Imperium Games.

"You" is the agent that reads this. "The person" is whoever you work for.

## First: is the server there?

Look at your own list of tools. The server is connected when you have tools named
`sdk_overview`, `sdk_guide` and `telemetry_mock_start` (your agent may put the server's name,
`sc-blackbox`, in front of each).

- **They are there:** call `sdk_overview`. It answers with the APIs, the guides and what is
  switched on. Then go on below.
- **They are not there:** read `references/install.md` and follow it. It asks the person
  before anything is downloaded or changed. Come back here when the tools are there.

## The rules

They hold for everything below. Each one comes from CIG's licence for the SDK or from the
care a player's passphrase needs.

1. **Never ask for the real game's passphrase in the conversation.** Do not read it, type
   it, or put it into a tool call, a file, a test or a command. The person runs
   `sc-blackbox-mcp setup` once, in a terminal they opened themselves: it finds the
   passphrase in the game's own profile, or lets them type it there, hidden. A made-up
   passphrase for the fake game, such as `test-passphrase`, may be seen and used anywhere.
2. **Never trigger an action in a real game that the person did not ask for by name.** One
   request, one action. The server sends an action to a real game only when the person
   started it with `--live-actions` and then confirms that one action in a window on their
   own screen. You cannot confirm it. Do not switch `--live-actions` on, and do not suggest
   it, unless the person asked for exactly that.
3. **Never build an app that triggers actions from telemetry or by itself.** In an app, one
   press by the player sends one action. No timer, no loop, no "when fuel is low, do X". A
   display may follow telemetry. An action may not.
4. **Telemetry stays on the player's own devices, on the home network.** No upload, no
   internet service, no account, no data of other players. For a phone, tablet or second
   computer, read `references/other-devices.md` before you design anything, and never say
   that CIG approved such an app.
5. **The fake game first.** Build and test against the fake game. You need no game and no
   passphrase for it. A real game can be reached only when the person started the server
   with `--live`. Do not switch that on unless the person asked for exactly that, and do
   not ask for it before the app works against the fake game.

Two more, for the API itself:

- Do not guess a name, a number or a type. Look it up with `sdk_reference_search` and
  `sdk_describe`. The schemas change between game patches.
- What you build follows CIG's licence: free, for Star Citizen only, its own name with no
  name of CIG's in it, no game artwork, marked unofficial.
  `references/licence-checklist.md` has every point.

## When the person says "build me an app that ..."

Work in this order.

1. **Check the server.** As above. If you install it, finish the install steps first.
2. **Read `references/building-apps.md`.** It has the kinds of app, a sound design for
   each, and one app worked through from the first question to the hand-over. That app is
   in this skill: see "The example app in this skill" below.
3. **Ask the person only what only they know**, one question at a time:
   - What should it show or do? Find their words in the SDK with `telemetry_field_catalog`
     (values) and `telemetry_actions` (actions), and read the list back to them.
   - On what: the gaming PC's own screen, a second screen, a phone or tablet?
   - Only for them, or to give to others?
   - What shall it be called? Offer a name without "Star Citizen" in it.
   - Only if it sends actions: "This app will be able to press controls in your game when
     you press its buttons. Is that what you want?"
4. **Decide the rest yourself:** the language, the address and the waits and retries of the
   connection (`telemetry_client_constants` has the numbers), how the app finds the
   passphrase by itself (`references/passphrase.md`), the text for every state of the
   connection (`references/connection.md`), and the tests. Look yourself whether Node, Rust
   or Go is installed before you ask the person to install anything.
5. **Learn the API from the server, not from memory.** `sdk_reference_search` finds a
   message, field or call by a word. `sdk_describe` gives its exact definition.
   `sdk_docs` gives CIG's own documents and licence by heading. The two schema files
   themselves are in `references/sdk/proto/`: copy them into the app when its language
   generates code from them, with `references/sdk/LICENSE` and `references/sdk/NOTICE`
   beside them, unchanged.
6. **Build it.** Every app has the same five parts: a telemetry client, a passphrase
   finder, a state the player can read, values read correctly ("no data" is not zero), and a
   switch for the fake game. `references/building-apps.md` describes each. In TypeScript,
   take them from the example app in this skill: do not write them again.
   `references/other-languages.md` says how to write the client in Go, Python or C#.
7. **Test it against the fake game, failures included.** Start it with
   `telemetry_mock_start`, or in a terminal with
   `sc-blackbox-mcp mock --passphrase test-passphrase`, and point the app at the address it
   prints. Then make the fake game fail and check that the app says what happened each
   time: the stream ends, breaks or goes silent, the passphrase is refused, nothing
   listens, the player is on foot and the ship's values are absent.
   `references/testing.md` has every case and the arguments for it.
8. **Hand it over.** One command starts the app. Its README says, before the install steps,
   what it does, what it cannot do, what is sent where, and whom to ask. Tell the person
   what you tested and what you could not test: until step 9, nothing ran against a real
   game. The list is under "Hand-over" in `references/building-apps.md`.
9. **Only then, the real game**, with the person at their PC. They switch on Game Telemetry
   in the game, run `sc-blackbox-mcp setup` if you need the server's own tools against the
   game, and start the app. The app finds the passphrase itself.

If the person asks for something the licence forbids, say which sentence forbids it and
offer what is allowed instead. `references/building-apps.md` quotes the sentences.

## The example app in this skill

`assets/phone-dashboard/` is a whole app with its tests: a program for the gaming PC, in
TypeScript on Node, that reads the game and serves one page with the ship's instruments to
a browser, on the same PC or on a phone in the home network, behind a pairing code. The
guides call it `examples/phone-dashboard`. Copy from it:

| In `assets/phone-dashboard/` | Take it for |
|---|---|
| `src/telemetry-client.ts` | Every app in TypeScript: the client, with the waits, the retries and the stop after a refusal. The guides also call it `examples/typescript/src/telemetry-client.ts`: that is the same file. |
| `src/passphrase.ts`, `src/hidden-input.ts` | An app that finds the passphrase by itself. |
| `src/format.ts`, `src/dashboard-model.ts` | Values as ready texts, with "no data" kept apart from zero. |
| `src/web-server.ts`, `src/home-network.ts`, `src/pairing.ts`, `public/` | A page for a browser, on the PC or on a phone. |
| `src/server.ts` | The program that joins the parts and tells the player what it does. |
| `test/` | Tests that start the fake game through the server and make it fail. |

To start from the whole example, copy it and put CIG's files into the copy. `SKILL` stands
for this skill's folder and `APP` for the new app's folder:

```
cp -R SKILL/assets/phone-dashboard APP
mkdir -p APP/sdk/sc-5.0.4/crates/sc-telemetry-proto
cp -R SKILL/references/sdk/proto APP/sdk/sc-5.0.4/crates/sc-telemetry-proto/proto
cp SKILL/references/sdk/LICENSE SKILL/references/sdk/NOTICE APP/sdk/sc-5.0.4/
```

`APP/sdk/sc-5.0.4/` then holds `LICENSE`, `NOTICE`, `PROVENANCE.md` and the two schema
files under `crates/sc-telemetry-proto/proto/sc/game/telemetry/v1/`. In another shell, do
the same with its own copy commands.

Then, in `APP`, fetch the packages it needs and run its tests, with the environment
variable `SC_BLACKBOX_MCP` set to the full path of the program `sc-blackbox-mcp`:

```
npm install --omit=dev
npm test
```

The last lines of the tests must be:

```
ℹ pass 33
ℹ fail 0
```

The tests were run on a Mac in a copy made with the four commands above, with the packages
the example already had: `npm install` itself was not run for that copy, and nothing was
run on Windows. The tests that look at the page need Chrome on the computer. Start the app
against the fake game as "Worked example" in `references/building-apps.md` shows.

Then make it the person's app: its own name in `package.json` and on the page, the values
they asked for, and a README of its own. The example's README and its pictures are not in
this skill. They are in the repository, <https://github.com/eugenebednik/sc-blackbox-mcp>,
under `examples/phone-dashboard`, as is a second, smaller example, `examples/typescript`.
What a README must say is under "Hand-over" in `references/building-apps.md`. The example's
code is under the MIT License: keep a copy of `LICENSE` from this skill's folder with what
you take from it.

## When the person wants the server installed, checked or explained

- **Installed:** follow `references/install.md`.
- **Checked:** the person runs `sc-blackbox-mcp doctor` in a terminal. It prints one line
  for each thing the server needs and, in its last line, what to do next. It changes
  nothing, contacts no game and never prints a passphrase. To ask their game whether it
  accepts the passphrase, the person types `sc-blackbox-mcp doctor --game` in a terminal
  they opened themselves. Do not run that one for them: it sends nothing without a person.
- **Explained:** call `sdk_overview` and read `references/getting-started.md`.

## The references

Read a file when its line applies. Where a file says "the guide `frames`", that is
`references/frames.md`, and so for every guide. The server gives the same guides through
`sdk_guide`, with the guide's name as the topic.

| File | Read it when |
|---|---|
| `references/install.md` | The server's tools are not in your tool list, or the person asks to install or remove it. |
| `references/agents/` | The install steps send you there: one page for each agent, with the exact entry and where it goes. |
| `references/agents-snippet.md` | The person wants this guidance in a rules file of a project, for an agent that has no skills. |
| `references/getting-started.md` | You have not used this server before: the words, a first session against the fake game. |
| `references/building-apps.md` | The person asks for an app. Read it before you ask or write anything. |
| `references/licence-checklist.md` | Before you design, and again before you hand over: what an app may and may not do. |
| `references/passphrase.md` | The app must find the game's passphrase, or the game refuses it. |
| `references/connection.md` | You write the connection: the waits, the retries, and what to tell the player in each state. |
| `references/frames.md` | You read values from a frame: what is absent, what "no data" means, events. |
| `references/fields.md` | You show a value: its unit, its text and its limits, the way CIG's own tools show it. |
| `references/actions.md` | The app sends an action: one press, one call, and each answer the game can give. |
| `references/testing.md` | You test the app: every way the fake game can be made to fail. |
| `references/other-languages.md` | The client is not written in Rust. |
| `references/other-devices.md` | The app shows telemetry on a phone, tablet or second computer. Read it first. |
| `references/cig-tools.md` | You want to see how CIG's own two tools solve the same problem. |
| `references/versions.md` | A game patch changed something, or you pin the app to an SDK release. |
| `references/adding-an-api.md` | You work on the server itself and CIG released another API. |
| `assets/phone-dashboard/` | You write an app in TypeScript, or one with a page for a browser: the example to copy from. |
| `references/sdk/` | You need the schema files themselves. `README.md` there says what was copied from which release; `LICENSE` and `NOTICE` are CIG's and cover those copies. |
