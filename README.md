# ecc-vibe — Everything Claude Code for Mistral Vibe CLI

Native Vibe plugin (Agent Plugins 1.0) generated from [everything-claude-code](https://github.com/affaan-m/everything-claude-code): **28 subagents, 125 skills, 60 slash commands, 67 knowledge entries, and 26 ported hooks** — installable into Vibe CLI in one command.

## Quick start

```bash
git clone https://github.com/Sarjador/ecc-vibe ecc-vibe
cd ecc-vibe
./install.sh --with-rules
```

Then in Vibe CLI run `/reload` (or restart) and check `/plugins` for **`ecc`**.

Slash commands (`/tdd`, `/plan`, `/e2e`, `/code-review`, …) work immediately. Subagents are spawnable as `ecc:<name>` (e.g. `ecc:planner`); skills load as `ecc:<skill-name>`.

## Options

| Flag | Effect |
|------|--------|
| `--with-rules` | also write `~/.vibe/AGENTS.md` from ECC's common rules (only if absent) |
| `--force` | overwrite existing plugin link, prompts, and AGENTS.md |
| `--copy` | copy the plugin instead of symlinking (Windows-friendly) |

Env: `VIBE_HOME=/custom/path` to target a different Vibe home (default `~/.vibe`).

Uninstall: `./uninstall.sh` (add `--keep-rules` to keep your `AGENTS.md`).

## What's inside

```
plugin/
├── plugin.json                  # Agent Plugins 1.0 manifest (name: ecc)
├── skills/                      # 125 skills (runtime: ecc:<name>)
├── ai.mistral.vibe/
│   ├── agents/                  # 28 subagents (spawn ecc:<name>)
│   ├── knowledge/               # 67 entries: rules + context presets
│   └── hooks.toml               # 26 hooks, ported via scripts/hook-adapter.js
├── prompts/                     # 60 slash commands → installed to ~/.vibe/prompts/
├── scripts/                     # hook adapter + original ECC hook scripts
├── hooks-source.json            # original hooks/hooks.json (CC format, for the adapter)
└── optional/
    ├── mcp-servers.json         # MCP templates with placeholder keys (opt-in)
    └── AGENTS.md                # pre-generated ~/.vibe/AGENTS.md (--with-rules)
```

## Hooks

ECC's Claude Code hooks are ported, not dropped: `scripts/hook-adapter.js` translates Vibe's hook payloads to the Claude Code shape the original scripts expect and translates results back (CC exit 2 → Vibe `deny`). Guard hooks (`block-no-verify`, config-file protection) run with `strict = true`, so a failure blocks the tool call instead of bypassing the guard. Hook profiles still work via `ECC_HOOK_PROFILE=minimal|standard|strict` and `ECC_DISABLED_HOOKS=...`.

## Staying in sync

`plugin/` is generated — never edit it by hand:

```bash
ECC_REPO=/path/to/everything-claude-code ./sync-from-ecc.sh
```

Full documentation: [docs/VIBE-PLUGIN.md](https://github.com/affaan-m/everything-claude-code/blob/main/docs/VIBE-PLUGIN.md) in the main repo.

## Security

The plugin's hooks execute shell commands (the original ECC hook scripts) on matching tool calls. Only install from a source you trust. MCP templates ship with placeholder keys only; add real servers with `vibe mcp add <name> --url ... --api-key-env VAR` and keep secrets in `~/.vibe/.env`.

## Credits

- Original **everything-claude-code** catalog by [Affaan Mustafa](https://x.com/affaanmustafa).
- Vibe CLI plugin adaptation, hook protocol adapter, and this repository by [Sarjador](https://github.com/Sarjador).

## License

MIT — © Affaan Mustafa (original work; the copyright notice in [LICENSE](LICENSE) is retained as the MIT license requires). Vibe CLI port © Sarjador.
