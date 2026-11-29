# Everything Claude Code — Vibe CLI plugin

Native Vibe plugin (Agent Plugins 1.0) generated from the ECC catalog by
`node scripts/export-vibe-plugin.js`. Do not edit by hand; regenerate instead.

## Contents

- 125 skills in `skills/` (model-invocable, runtime names `ecc:<name>`)
- 28 subagents in `ai.mistral.vibe/agents/` (spawn `ecc:<name>`)
- 60 slash-command prompts in `prompts/` (installed to `~/.vibe/prompts/`, invoked as `/<name>`)
- 67 knowledge entries in `ai.mistral.vibe/knowledge/` (rules + context presets)
- 26 hooks in `ai.mistral.vibe/hooks.toml` — original ECC hooks ported via `scripts/hook-adapter.js`
- `scripts/` — hook adapter + original ECC hook scripts (`hooks-source.json` holds the CC-format source)
- `optional/mcp-servers.json` — MCP server templates with placeholder keys (not auto-loaded)
- `optional/AGENTS.md` — pre-generated `~/.vibe/AGENTS.md` from `rules/common/` (installed with `--with-rules`)

## Install

```bash
node scripts/export-vibe-plugin.js --install
```

This symlinks this directory to `~/.vibe/plugins/ecc`, copies prompts to
`~/.vibe/prompts/`, and writes `~/.vibe/AGENTS.md` from `rules/common/` (only if
absent). Then run `/reload` in Vibe (or restart).

## Hooks

`ai.mistral.vibe/hooks.toml` ports every portable event from `hooks/hooks.json`
(PreToolUse, PostToolUse, PostToolUseFailure, SessionStart, SessionEnd, Stop).
Each entry runs `scripts/hook-adapter.js`, which translates the Vibe payload to the
Claude Code payload the original `scripts/hooks/*.js` scripts expect and translates
the result back (exit 2 → Vibe `deny`, `hookSpecificOutput.additionalContext` →
`additional_context`). Guard hooks (`block-no-verify`, `config-protection`) are
`strict = true`, so an adapter failure blocks instead of bypassing the guard.
Hook profiles still work via env: `ECC_HOOK_PROFILE=minimal|standard|strict`,
`ECC_DISABLED_HOOKS=id,...`.

## Not portable

- CC hook events with no Vibe equivalent: PreCompact
- Agent `model:` frontmatter (e.g. `opus`): Vibe subagents run on the session model;
  pin a model in `~/.vibe/config.toml` instead.
- MCP configs: kept as templates in `optional/` because placeholder API keys would
  fail at startup. Add individually with `vibe mcp add` once keys are set.
