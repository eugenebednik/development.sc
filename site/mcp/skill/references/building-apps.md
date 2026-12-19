---
title: Building an app
summary: Read this when the person says "build me an app that ...". The kinds of app and a sound design for each, what to ask, what to decide yourself, how the app gets the passphrase, what an app may not do, and the phone dashboard worked through in full.
order: 20
---
# Building an app

Read this when the person says "build me an app that ...". It takes you from that sentence to
an app that runs on their gaming PC and keeps to CIG's licence.

Only one of the five kinds below exists as a tested example: the phone dashboard, in
`examples/phone-dashboard` of this project's repository
(<https://github.com/eugenebednik/sc-blackbox-mcp>). It was run against the fake game on
macOS. It was not run on Windows, with a real game or on a real phone. The other four kinds
are designs: nothing was built for them. Where a line was not tried, it says so.

## The order of work

1. Find the kind of app in "The kinds of app" below.
2. Ask the person the few things only they know ("What to ask").
3. Decide the rest yourself ("What to decide without asking").
4. Build and test against the fake game. You need no game and no passphrase for this.
5. Hand it over with one command to start it and a README ("Hand-over").
6. Only then, with the person at their PC, try it with the real game.

## What an app may not do

These are CIG's rules, from the licence in the SDK (`sdk_docs` with topic `licence`). The
guide `licence-checklist` has all of them. The ones that shape a design:

- **It shows the player their own data and nothing else.** "Display only permitted data to
  the player it concerns." (section 4) "Do not sell player data, pool telemetry across
  players, track, profile or re-identify players, or use their data for advertising."
  (section 5) So: no shared database, no leaderboard, no upload.
- **Telemetry stays with the player.** "Keep telemetry on the player’s device and connected
  local peripherals unless the documentation expressly permits a specific transfer and the
  player enables it." (section 5) No document permits sending telemetry to a service on the
  internet. For a phone or tablet, read the guide `other-devices` first.
- **The player starts every action.** "Send only documented commands that the player
  deliberately initiates, including through a physical button or accessible input. A display
  may update automatically in response to telemetry. That update must never trigger a
  gameplay action." (section 4) So: one press sends one action. No timer, no loop, no "when
  fuel is low, do X".
- **No automation and no way around the game.** "Do not automate gameplay, use bots or
  prohibited macros, change game files or game state directly, bypass security, intercept
  communications, scrape services, connect to unofficial servers or access hidden data or
  other players’ information." (section 4) So: the telemetry service is the only way in. An
  app never reads the game's memory, never draws inside the game's window and never writes
  to a file of the game.
- **It is free.** "Keep the tools, documentation, applications and all features free. No
  fees, advertising, sponsorship, paywalls, paid bundles or tied purchases." (section 2)
- **It has its own name and no game artwork.** "Use your own name and branding. Describe
  compatibility in plain text." "No game artwork or logos are licensed except as expressly
  stated here." (section 3) So: the name holds no "Star Citizen"; the text may say "for Star
  Citizen"; no ship pictures, no logos, no fonts of the game.
- **It is for Star Citizen only.** "Use the materials and adaptations only for Star
  Citizen." (section 1)
- **It says what it does before it is installed.** "Before installation, explain what the
  tool does, its limitations and how it uses data. Give a support and privacy contact."
  (section 4)

If the person asks for something on this list, say which sentence forbids it and offer what
is allowed instead. This guide is no legal advice.

## What to ask

Ask one question at a time, and only these:

1. **What should it show or do?** Get the values or actions in the person's words, then find
   them with `telemetry_field_catalog` and `telemetry_actions` and read the list back.
2. **On what?** The gaming PC's own screen, a second screen, a phone or tablet, or a device
   on a cable.
3. **Only for you, or to give to others?** For others it needs a README, a support and
   privacy contact, and a way to install it that takes no developer tools.
4. **What shall it be called?** Offer a name. It must not contain "Star Citizen" or any other
   name of CIG's.
5. Only if the app sends actions: **"This app will be able to press controls in your game
   when you press its buttons. Is that what you want?"** The player must then switch on Game
   Telemetry Actions in the game.

## What to decide without asking

- The language (see "Which language").
- Everything about the connection: the address `127.0.0.1:2942`, the waits, the retries.
  Take the numbers from `telemetry_client_constants`, not from memory.
- How the app gets the passphrase: from the game's own profile, as below. Never ask the
  person for the passphrase.
- The texts for every state: connected, waiting, lost, refused. The guide `connection` has
  them.
- The tests.
- What to check on the PC. Look yourself whether Node, Rust or Go is installed before you
  ask the person to install anything.

## The parts every app has

1. **A telemetry client.** It connects to the game on the same PC, sends the passphrase with
   every call, asks for the list of actions, reads the stream, and tries again after a lost
   connection. In Rust this is the SDK's own crate. In another language you write it from
   the two schema files: the guide `other-languages` says how, and
   `examples/typescript/src/telemetry-client.ts` is one to copy.
2. **A passphrase finder.** See "How the passphrase reaches the app".
3. **A state the player can read.** Never a blank screen. The guide `connection` lists every
   state and what to tell the player in each.
4. **Values read correctly.** A value the game did not send is "no data", shown as "—",
   never as zero (guide `frames`). Texts follow the SDK's field catalog (guide `fields`).
5. **A switch for the fake game**, such as `--mock HOST:PORT`. In that mode the app must not
   read the real passphrase at all, so that the real one can never reach a fake game.

## Which language

What the person must install on the gaming PC is the cost that counts. A gaming PC usually
has no developer tools.

| Language | To run the app, the person installs | To build it, a developer installs | What you get from the SDK |
|---|---|---|---|
| TypeScript on Node | Node.js 22.18 or newer: one installer from nodejs.org. Then `npm install` in the app's folder. Nothing is compiled. | The same. | Nothing ready-made. The client is about 700 lines to copy from `examples/typescript`. The display rules must be repeated by hand. |
| Rust | Nothing: the app is one `.exe`. | Rust 1.88 or later and the Protocol Buffers compiler `protoc` on the `PATH` (SDK, `docs/rust-crates.md`, lines 35 to 39). On Windows, Rust also needs Microsoft's C++ build tools. | Everything: the client with its reconnecting task, the field catalog, the fake game for tests. |
| Go | Nothing: the app is one `.exe`. | Go, `protoc` and two plug-ins for it, unless the generated files are kept with the code. | Nothing ready-made. Generated message types and client. |
| Python | Python and the packages `grpcio` and `protobuf`. | The same, and `grpcio-tools`. | Nothing ready-made. |
| C# | The .NET runtime, unless the app is published with it inside. | The .NET SDK. | Nothing ready-made. |

How to choose:

- **You build it on the person's PC and only they use it:** TypeScript on Node. One
  installer, no compiler, and both examples of this project are written and tested that way.
- **The person gives it to other players:** Rust, built once by the developer, so that
  players install nothing. Go is the second choice.
- **It needs a window of its own on Windows** (an overlay, a tray icon): Rust with Tauri, as
  CIG's own Telemetry Viewer is built, or C#. Tauri apps need the Microsoft Edge WebView2
  Runtime, which "Windows 10 and Windows 11 usually include" (SDK,
  `docs/telemetry-viewer.md`, lines 31 to 32).

Tried on this project's own computer, a Mac: the TypeScript examples (59 tests), and a small
Go client against the fake game. Not tried: Python, C#, a Tauri window, and everything on
Windows.

## How the passphrase reaches the app

The player should never type the passphrase where you, or any model, can see it. Do not ask
for it in the conversation. Do not put it into code, a file, a test or a command.

The game saves its passphrase in the player's profile on the PC, and CIG's own Stream Deck
plugin reads it there by default. Build the app the same way:

1. The app looks in the game's profile file by itself, and says where the passphrase came
   from, never what it is: `Passphrase: read from the game's own profile file (LIVE).`
2. If it finds none, it says which of four things is the matter and the one thing to do.
3. Only as the fall-back, it asks in its own window, with hidden input.

The guide `passphrase` has the file's place, the four cases, their texts, and what to do
when the game refuses the passphrase. `telemetry_client_constants` has the same facts as
data, under `passphrase.in_the_games_profile`.

While you build, you use the fake game with a made-up passphrase such as `test-passphrase`.
That one may be seen.

## The kinds of app

### A dashboard on a phone, tablet or second screen

**Parts.** A program on the gaming PC and a web page. The program reads the game at
`127.0.0.1` and serves the page. A browser shows it. Nothing is installed on the phone, and
there is no app store.

- For a **second screen on the same PC**, serve on `127.0.0.1` only. Nothing crosses a
  network.
- For a **phone, tablet or second computer**, the page crosses the home network. Read the
  guide `other-devices` and follow it: home network only, a pairing code, the player
  switches it on after reading what is sent where, nothing through the internet.

The program sends the page only the values it shows, as ready texts. It never sends the
frame and never the passphrase. The game's own option Local Services Access stays on Local
Only.

**Language.** TypeScript on Node: the page is web code anyway.

**Test against the fake game.** The flight (`telemetry_mock_start`); on foot, where the
vehicle part is absent (`frames: "on_foot"`); the stream ends (`after_frames: "end_stream"`),
breaks (`"abort"`) or goes silent (`"hang"`); a refused passphrase; nothing listening.
Check that the page says what happened each time.

**The worked example** below is this kind.

### A button box or macro pad

**Parts.** Buttons the player presses, the telemetry client, and the game's list of actions
read at run time. The buttons are a device on the PC: a USB button box, a MIDI controller, a
key pad, or buttons on the PC's own touch screen. Lamps or key pictures may show the state
from telemetry.

**The rules that decide the design** (guide `actions`):

- One press, one call of `TriggerGameAction`, for one action. One press must never send a
  row of actions: that is a macro.
- Nothing but a press sends an action. A lamp that follows telemetry changes only the lamp.
- Take the action names from `ListTriggerableActions` each time the app connects. The list
  changes with game patches.
- The same action again within 200 ms is answered `RATE_LIMITED`. Do not retry by yourself.
- A hold is one call with its length, at most 10 seconds, and only for actions listed as
  holdable.
- After the press, read the field the action changes to show the new state. `OK` says the
  action fired, not what it changed. `telemetry_field_catalog` with `access` set to
  `"toggle"` lists the fields that have an action.
- The player must set Game Telemetry Actions to Yes in the game. Say so in the app when the
  game answers that it is off.

The guide `cig-tools` shows how CIG's Stream Deck plugin turns a key press into exactly one
call. It is the model for this kind.

Buttons on a phone page are another matter. CIG's documents speak of a second device
that sends actions only in a warning (guide `other-devices`), and this project's example
sends none. Ask the person before you build that.

**Language.** Whatever reads the device. For a plain USB or MIDI device, Rust gives one
`.exe` and the whole SDK.

**Test against the fake game.** `telemetry_trigger_action` shows each answer. Set answers
with `trigger_status_for` in `telemetry_mock_start`, press your app's button, and call
`telemetry_mock_status` with `wait_for: "trigger_calls"`: `last_triggers` lists every call
the fake game got, with its hold. One press must show as one entry. Also test a list of
actions that fails (`list_actions: "fail"`). Nothing was built for this kind here.

### An overlay

**Parts.** The telemetry client and a window of the app's own that stays on top of the game.

- The overlay is a separate window of a separate program. It never draws inside the game
  and never reads the game's memory: the licence forbids going around the telemetry service
  ("bypass security", "access hidden data", section 4).
- A window can stay on top of a game only when the game runs in a window or borderless.
  Say so to the person.
- Ask first whether a second screen would do. A page on a second screen is the dashboard
  above, with far less to build.

**Language.** Rust with Tauri, or C#. No overlay was built or run for this guide: this is a
design only.

**Test against the fake game.** As for the dashboard.

### A logger or flight recorder of the player's own data

**Parts.** The telemetry client and a writer to a file on the player's PC.

- Read every frame as it arrives. Each event (spawn, death, seat change) is in one frame
  only, so a recorder that looks at the newest frame on a timer misses events.
- Write only what the player asked for: "Process only what the player needs for their
  chosen function." (section 5)
- Say where the file is, how long it is kept and how to delete it: "Explain purposes,
  recipients, retention and deletion." (section 5)
- The file never leaves the PC. No upload, no sharing between players.
- Two formats. The SDK's capture format holds whole frames, and the fake game can replay
  it. It stores no times of its own (SDK, `crates/sc-telemetry-mock/src/capture.rs`); each
  frame's header carries the game's time. For a spreadsheet, write one line of chosen
  values per frame with the header's `game_time_unix_ms`.
- Never write the passphrase into the file.

**Language.** Any. Rust has the capture functions ready (`sc_telemetry_mock::capture`).

**Test against the fake game.** Record the made-up flight, then compare with what
`telemetry_capture_inspect` reports for a capture of the same flight: the number of frames,
the range of `sequence`, the events. Break the stream in the middle (`after_frames:
"abort"`) and check that the file is still readable. Nothing was built for this kind here.

### Lights, gauges or haptics

**Parts.** The telemetry client and a device that only receives: lights, a needle gauge, a
bass shaker, a motion seat. Data goes one way, from the game to the device.

- The licence allows it: "A display may update automatically in response to telemetry."
  (section 4) The device must never send an action.
- Use the field catalog's limits for colours: each field has warning, danger and critical
  values (guide `fields`).
- The frame's `force_feedback` part carries "Force feedback and haptic data for input
  devices" (SDK, `docs/telemetry-service.md`, line 122). Look at it with `sdk_describe` and
  the name `ForceFeedbackFrame`.
- Decide what the device does with no data: lights off, needle at rest. Do the same when
  the connection is lost and when frames stop changing. A light that stays red after the
  game closed is a fault.
- The game sends about 20 frames a second. Send to the device only when a value changed.

**Language.** Whatever drives the device. Rust gives one `.exe`.

**Test against the fake game.** `telemetry_sample` shows how fast values change. Make your
own frames with `frames: "json"` to reach each limit, and test the lost connection and the
silent stream. Nothing was built for this kind here.

## Worked example: "show my ship's dashboard on my iPhone"

The finished app is `examples/phone-dashboard`. Its README is written for the player. This
is the path for you.

**1. Ask.** Which values? Offer: speed, altitude, fuel, shields, hull, quantum drive, power,
warnings. Is the iPhone on the same Wi-Fi as the PC, at home?

**2. Decide.** TypeScript on Node. A program on the PC, a page for the phone, a pairing
code, home network only.

**3. Find the values.** `telemetry_field_catalog` with a query word gives the ids: `speed`,
`alt`, `h2_fuel`, `qt_fuel`, `hull`, `shields`, `qt_state` and so on.

**4. Take the parts from the example.** Each file does one thing:

| File in `examples/phone-dashboard` | What it does |
|---|---|
| `src/telemetry-client.ts` | The client: passphrase on every call, the waits and retries of CIG's own client, stop after a refusal. |
| `src/passphrase.ts` | Finds the passphrase: the game's profile file, then the environment variable, then a hidden question. |
| `src/dashboard-model.ts`, `src/format.ts` | Turn a frame and the connection's state into the small object the page gets: ready texts by catalog id, and one notice when there are no instruments. |
| `src/home-network.ts` | Picks the one home-network address to serve on, and refuses requests from elsewhere. |
| `src/pairing.ts` | The six-digit code, the limit of five wrong codes, and which devices are paired. |
| `src/web-server.ts` | Serves the page, takes the code, and sends the values to paired devices only. |
| `public/` | The page. It loads only its own files. |
| `sdk/sc-5.0.4/` | Unchanged copies of the two schema files, with CIG's `LICENSE` and `NOTICE` beside them. |

**5. Run it against the fake game.** In one terminal:

```
sc-blackbox-mcp mock --passphrase test-passphrase
```

```
Fake game listening at 127.0.0.1:63736
  Frames: 1200 frames of a made-up flight, one every 50 ms. Every name and number is made up.
  Passphrase: demanded (the one you gave).
  Point your client at that address. Press Ctrl-C to stop.
```

In a second terminal, in the example's folder, after `npm install --omit=dev`:

```
node src/server.ts --mock 127.0.0.1:63736 --passphrase test-passphrase --host 127.0.0.1
```

It first says what it will send where, and waits for Enter. That is the licence's "the
player enables it". Then:

```
Serving the page at http://127.0.0.1:8472

Open http://127.0.0.1:8472 in a browser on this PC and type this code: 850 407

Leave this window open while you play. Press Ctrl-C to stop.

[14:27:31] Connected to the fake game.
```

Before the code is typed, the page's data is refused: `This device is not paired.` After
it, the program adds `Paired a device at 127.0.0.1. Devices paired: 1.` and the page gets
texts such as `"speed":"158.4 km/h","h2_fuel":"96%","qt_fuel":"88%","gear":"RETRACTED"`.

Without `--host 127.0.0.1` the program serves on the PC's home-network address and draws a
QR code for the phone's camera.

**6. Test the failures.** The example's tests start the fake game through this server and
make it fail: the stream ends, the game breaks off, nothing listens, the passphrase is
refused, the frames stop changing. `npm test` ends with `pass 33`, `fail 0`.

**7. With the real game.** The person sets Game Telemetry to Yes in the game, under Options
> Comms, FOIP, VR & Head Tracking, and types `node src/server.ts`. The program finds the
passphrase itself. Not yet run with a real game.

**8. On the iPhone.** Point the camera at the QR code and open the link. In Safari, Share,
then "Add to Home Screen" makes it open like an app. Not yet tried on a real phone.

What the example could not do, and why: the page is not encrypted, because the home network
gives it no certificate. So the browser will not keep the screen awake for it. The README
tells the player to set the phone's auto-lock time longer.

## Hand-over

Before you call it done:

- One command starts it, and it says in plain words what it is doing.
- Every failure says what happened and the one thing to do.
- It was tested against the fake game, failures included, and you tell the person what was
  not tested.
- The README says, before the install steps: what it does, what it cannot do, what is sent
  where, what is kept and how to delete it, and whom to ask for support and about privacy.
- The README has this line: "This project is unofficial and independent. It is neither
  endorsed nor supported by Roberts Space Industries or Cloud Imperium Games."
- Copies of SDK files have CIG's `LICENSE` and `NOTICE` beside them, unchanged, and the
  README names the SDK release they come from.
- The passphrase is in no file, no log line and no error text. Search the code for it.
- Go through `licence-checklist` once more.
