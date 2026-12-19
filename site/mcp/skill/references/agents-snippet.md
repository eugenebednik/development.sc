# The guidance for agents, as a short block

Some agents have no skills. They read a rules file instead: `AGENTS.md` in a project's
folder, or a file of the agent's own. For those agents, copy the block below into that
file. The page for your agent in [agents/](agents/) says which file it reads.

Copy everything from the line `<!-- sc-blackbox: start -->` to the line
`<!-- sc-blackbox: end -->`, both included. The two lines mark the block, so that it can be
found and removed again.

The block holds the same guidance as the skill, in short. It names no agent and no model.

<!-- sc-blackbox: start -->
## sc-blackbox: apps and tools for Star Citizen on CIG's SDK

sc-blackbox is an MCP server for developers who build apps and tools on CIG's Star Citizen
SDK: game telemetry, and game actions the player triggers. Use it when you are asked to
build, test or fix an app or tool that reads the game's telemetry or triggers game actions.
It is not for playing the game. It is unofficial and independent of CIG.

First look at your own tools. When `sdk_overview` is not among them, the server is not
connected: say so, and offer to install it by the steps at <https://mcp.development.sc>.

When the person says "build me an app that ...":

1. Call `sdk_overview`, then `sdk_guide` with the topic `building-apps`. Read it before you
   ask or write anything.
2. Ask only what only the person knows: what the app shows or does, on which device, whether
   it is for them alone or for others, and its name. Decide the rest yourself.
3. Look up every name, number and type with `sdk_reference_search`, `sdk_describe` and
   `telemetry_client_constants`. Do not guess: the schemas change between game patches.
4. Build against the fake game: `telemetry_mock_start`, then point the app at the address it
   answers with. You need no game and no passphrase.
5. Test the failures too: `sdk_guide` with the topic `testing` lists them.
6. Hand over one command that starts the app, and a README. The list is under "Hand-over"
   in the guide `building-apps`.

Rules:

- Never ask for the real game's passphrase in the conversation, and never put it into a tool
  call, a file or a command. The person runs `sc-blackbox-mcp setup` in a terminal of their
  own. A made-up passphrase for the fake game may be used anywhere.
- Never trigger an action in a real game that the person did not ask for by name.
- Never build an app that triggers actions from telemetry or by itself: one press by the
  player sends one action.
- Telemetry stays on the player's own devices, on the home network: no upload, no internet
  service, no data of other players. Before you design for a phone, tablet or second
  computer, read `sdk_guide` with the topic `other-devices`.
- The fake game first. A real game can be reached only when the person started the server
  with `--live`. Do not switch that on, and do not ask for it before the app works against
  the fake game.
- What you build follows CIG's licence: free, for Star Citizen only, its own name, no game
  artwork, marked unofficial. `sdk_guide` with the topic `licence-checklist` has every point.
<!-- sc-blackbox: end -->
