# sc-blackbox in Claude Code

How to add the sc-blackbox server and its skill to Claude Code, see that they are there, and
remove them again.

An MCP server is a helper program that an AI coding assistant starts and talks to. This
one talks over its standard input and output ("stdio"): the assistant starts it as a local
program, and no network port is opened.

Checked against the official documentation on 2026-12-18:

- MCP servers: <https://code.claude.com/docs/en/mcp>
- Skills: <https://code.claude.com/docs/en/skills>
- Plugins: <https://code.claude.com/docs/en/plugins/install>

Not run: the commands below change Claude Code's own configuration, so they were not run on
the computer this page was written on, a Mac. They follow the documentation above. Only
`claude plugin validate` was run, on this repository, with Claude Code 2.1.353: see "The
same as a plugin" below. Nothing on this page was tried on Windows.

## Before you start

The program `sc-blackbox-mcp` must be on this computer. Check it in a terminal:

```
sc-blackbox-mcp --version
```

```
sc-blackbox-mcp 0.1.0
```

If the program is not on this computer, get it first. The steps are in
`docs/install-for-agents.md` of the repository, and in `references/install.md` of the skill.

Claude Code needs the program's full path. This prints it:

- macOS and Linux: `command -v sc-blackbox-mcp`
- Windows, in PowerShell: `(Get-Command sc-blackbox-mcp).Source`

If it prints nothing, the shell does not find the program by its short name. Installed by
this project's steps, it is the file `.local/bin/sc-blackbox-mcp` in your home folder.

Below, `PROGRAM` stands for the full path. Write the real path in its place.

## 1. Add the server

```
claude mcp add --scope user sc-blackbox -- PROGRAM
```

Claude Code prints a line that starts with `Added`. `--scope user` makes the server
available in all your projects. The entry goes into the file `.claude.json` in your home
folder (`~/.claude.json`), on every system.

To share the server with everyone who works on one project, put this into the file
`.mcp.json` in the project's folder instead. There the program must be on everyone's `PATH`,
so the entry names it without a path:

```json
{
  "mcpServers": {
    "sc-blackbox": {
      "command": "sc-blackbox-mcp",
      "args": []
    }
  }
}
```

The entry has no `--live`, so the server reaches only the fake game. That is all you need
to build and test an app. Add `--live` only when the person asks for a real game by name;
`sc-blackbox-mcp --help` says what `--live` and `--live-actions` do.

## 2. See that it is connected

```
claude mcp get sc-blackbox
```

The status it shows is `✔ Connected`. Inside Claude Code, `/mcp` lists the server with the
number of its tools: 28.

## 3. Add the skill

A skill is a folder of instructions that the agent reads when a task calls for it. This one
tells it how to build an app with the server. The program writes it:

```
sc-blackbox-mcp skill "$HOME/.claude/skills"
```

It answers `Wrote the skill sc-blackbox to`, then the folder, then how many files are new.
The skill is now in `~/.claude/skills/sc-blackbox`.

After you update the program, run the same line again: it says which files differ, and
changes nothing until you add `--replace`.

Claude Code finds a new skill in a running session. `/skills` lists it as `sc-blackbox`.

## Remove it again

```
claude mcp remove sc-blackbox
```

Delete the skill's folder:

- macOS and Linux: `rm -r "$HOME/.claude/skills/sc-blackbox"`
- Windows, in PowerShell: `Remove-Item -Recurse "$HOME/.claude/skills/sc-blackbox"`

## The same as a plugin

This repository is also a plugin marketplace for Claude Code with one plugin, which brings
the skill and the server's entry together. Use either the steps above or the plugin, not
both: with both, the server is there twice.

```
claude plugin marketplace add eugenebednik/sc-blackbox-mcp
claude plugin install sc-blackbox@sc-blackbox
```

When it is switched on, the plugin asks for the path of the program. Leave the answer as it
is when `sc-blackbox-mcp` is on your `PATH`. The plugin does not bring the program itself.
To remove it: `claude plugin uninstall sc-blackbox@sc-blackbox`, then
`claude plugin marketplace remove sc-blackbox`.

These lines need the repository to be public, which it was not when this page was written,
so they were not run. What was run is the check of the plugin's files:

```
claude plugin validate .
```

Its last line is `✔ Validation passed with warnings`. The warning says that `CLAUDE.md` at
the plugin's root is not loaded for people who install the plugin. That is intended: the
file is for those who work on this repository.
