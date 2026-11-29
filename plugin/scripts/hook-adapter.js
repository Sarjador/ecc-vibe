#!/usr/bin/env node
/**
 * Vibe hook adapter for ECC hooks.
 *
 * ECC hook scripts (hooks/hooks.json + scripts/hooks/*.js) speak the Claude Code
 * hook protocol: a CC JSON payload on stdin, the payload echoed on stdout, and
 * exit code 2 to block. Vibe speaks its own wire protocol (see vibe:vibe skill).
 *
 * This adapter sits between the two:
 *   Vibe payload --translate--> CC payload --run original hook command--> result
 *   result --translate--> Vibe structured response
 *
 * Usage: node hook-adapter.js "<CCEvent>:<index>"     e.g. "PreToolUse:0"
 * Env:   PLUGIN_ROOT       set by Vibe to the session's plugin copy
 *        ECC_HOOKS_SOURCE  override path to the hooks source JSON (tests)
 *        CLAUDE_PLUGIN_ROOT / CLAUDE_PROJECT_DIR are set for the inner command
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const VIBE_TO_CC_EVENT = {
  pre_tool: 'PreToolUse',
  post_tool: 'PostToolUse',
  session_start: 'SessionStart',
  session_end: 'SessionEnd',
  post_agent: 'Stop',
  pre_agent: 'UserPromptSubmit'
};

// CC event -> Vibe hook type. PostToolUseFailure has no dedicated Vibe type;
// Vibe's post_tool fires with tool_status "failure", and the ECC script no-ops
// when the payload carries no error.
const CC_TO_VIBE_TYPE = {
  PreToolUse: 'pre_tool',
  PostToolUse: 'post_tool',
  PostToolUseFailure: 'post_tool',
  SessionStart: 'session_start',
  SessionEnd: 'session_end',
  Stop: 'post_agent',
  UserPromptSubmit: 'pre_agent'
};

const VIBE_TOOL_TO_CC = {
  'file_system.bash': 'Bash',
  'file_system.write_file': 'Write',
  'file_system.edit': 'Edit',
  'file_system.read_file': 'Read',
  bash: 'Bash',
  write_file: 'Write',
  edit: 'Edit',
  read_file: 'Read'
};

const CC_TOOL_TO_VIBE = {
  Bash: 'bash',
  Write: 'write_file',
  Edit: 'edit',
  MultiEdit: 'edit',
  Read: 'read_file',
  '*': '*'
};

function vibeToolToCc(toolName) {
  if (!toolName) return toolName;
  if (VIBE_TOOL_TO_CC[toolName]) return VIBE_TOOL_TO_CC[toolName];
  if (toolName.startsWith('mcp_')) return `mcp__${toolName.slice(4).replace(/_/g, '__')}`;
  if (toolName.includes('.')) {
    const short = toolName.split('.').pop();
    return short.charAt(0).toUpperCase() + short.slice(1);
  }
  return toolName;
}

/** Translate a Claude Code matcher ("Edit|Write", "*") to a Vibe match pattern. */
function ccMatcherToVibeMatch(matcher) {
  const raw = String(matcher || '*').trim();
  if (raw === '*' || raw === '') return '*';
  const alts = [...new Set(raw.split('|').map((part) => {
    const t = part.trim();
    return CC_TOOL_TO_VIBE[t] || t.toLowerCase();
  }))];
  if (alts.length === 1) return alts[0];
  return `re:(${alts.join('|')})`;
}

/** Translate a Vibe hook payload into the Claude Code payload shape. */
function vibePayloadToCc(vibePayload, ccEvent) {
  return {
    session_id: vibePayload.session_id,
    parent_session_id: vibePayload.parent_session_id || null,
    transcript_path: vibePayload.transcript_path,
    cwd: vibePayload.cwd,
    hook_event_name: ccEvent,
    tool_name: vibeToolToCc(vibePayload.tool_name),
    tool_input: vibePayload.tool_input !== undefined ? vibePayload.tool_input : null,
    tool_response: vibePayload.tool_output !== undefined ? vibePayload.tool_output : undefined,
    tool_status: vibePayload.tool_status,
    source: vibePayload.source,
    reason: vibePayload.reason,
    prompt: vibePayload.prompt,
    response_text: vibePayload.response_text
  };
}

function extractBlockReason(stdout, stderr) {
  try {
    const parsed = JSON.parse(stdout);
    const reason = parsed.reason
      || (parsed.hookSpecificOutput && parsed.hookSpecificOutput.reason)
      || parsed.system_message;
    if (reason) return String(reason);
  } catch (_err) { /* not JSON */ }
  const lines = String(stderr || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  return lines.length > 0 ? lines[lines.length - 1] : 'blocked by ECC hook';
}

/**
 * Translate one inner hook command result into a Vibe response.
 * Returns { code, out }: code is the adapter's exit code, out is stdout text.
 */
function translateResultToVibe(result, vibeType) {
  const status = Number.isInteger(result.status) ? result.status : 1;
  if (status === 2) {
    // Claude Code "block": Vibe deny (exit 0 + structured JSON)
    return { code: 0, out: JSON.stringify({ decision: 'deny', reason: extractBlockReason(result.stdout, result.stderr) }) };
  }
  if (status === 0) {
    const stdout = String(result.stdout || '');
    try {
      const parsed = JSON.parse(stdout);
      if (parsed && typeof parsed === 'object') {
        if (parsed.decision === 'block') {
          return { code: 0, out: JSON.stringify({ decision: 'deny', reason: String(parsed.reason || 'blocked by ECC hook') }) };
        }
        const ctx = parsed.hookSpecificOutput && parsed.hookSpecificOutput.additionalContext;
        if (ctx) {
          return { code: 0, out: JSON.stringify({ hook_specific_output: { additional_context: String(ctx) } }) };
        }
      }
    } catch (_err) { /* pass-through echo of the raw payload: allow silently */ }
    return { code: 0, out: '' };
  }
  // Unexpected failure: propagate so Vibe applies fail-open (or fail-closed with strict = true)
  return { code: status, out: '' };
}

function readStdinRaw() {
  return new Promise((resolve) => {
    let raw = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => { raw += chunk; });
    process.stdin.on('end', () => resolve(raw));
    process.stdin.on('error', () => resolve(raw));
  });
}

async function main() {
  const entryId = process.argv[2] || '';
  const match = entryId.match(/^([A-Za-z]+):(\d+)$/);
  const raw = await readStdinRaw();
  let vibePayload;
  try {
    vibePayload = JSON.parse(raw);
  } catch (_err) {
    process.exit(0); // not JSON: nothing to adapt, allow
    return;
  }
  const ccEventForPayload = VIBE_TO_CC_EVENT[vibePayload.hook_event_name];
  if (!match || !ccEventForPayload) {
    process.exit(0);
    return;
  }
  const pluginRoot = (process.env.PLUGIN_ROOT && process.env.PLUGIN_ROOT.trim())
    || path.resolve(__dirname, '..');
  const hooksSourcePath = process.env.ECC_HOOKS_SOURCE
    || path.join(pluginRoot, 'hooks-source.json');
  let source;
  try {
    source = JSON.parse(fs.readFileSync(hooksSourcePath, 'utf8'));
  } catch (_err) {
    process.exit(0); // no hooks source: allow
    return;
  }
  const entries = (source.hooks && source.hooks[match[1]]) || [];
  const entry = entries[Number(match[2])];
  if (!entry) {
    process.exit(0);
    return;
  }

  const ccPayload = JSON.stringify(vibePayloadToCc(vibePayload, match[1]));
  const vibeType = CC_TO_VIBE_TYPE[match[1]] || 'post_tool';
  const cwd = vibePayload.cwd || process.cwd();
  const env = {
    ...process.env,
    CLAUDE_PLUGIN_ROOT: pluginRoot,
    CLAUDE_PROJECT_DIR: cwd
  };

  let deny = null;
  let context = null;
  for (const hook of entry.hooks || []) {
    if (hook.type !== 'command' || !hook.command) continue;
    const result = spawnSync(hook.command, {
      shell: true,
      input: ccPayload,
      cwd,
      env,
      encoding: 'utf8',
      timeout: 30000,
      maxBuffer: 4 * 1024 * 1024
    });
    const translated = translateResultToVibe(result, vibeType);
    if (translated.code === 0 && translated.out) {
      try {
        const parsed = JSON.parse(translated.out);
        if (parsed.decision === 'deny' && !deny) deny = parsed.reason;
        if (parsed.hook_specific_output && !context) context = parsed.hook_specific_output.additional_context;
      } catch (_err) { /* ignore malformed */ }
    }
    if (deny) break;
    if (translated.code !== 0) {
      process.exit(translated.code); // propagate unexpected failure
      return;
    }
  }

  if (deny) {
    process.stdout.write(JSON.stringify({ decision: 'deny', reason: deny }));
  } else if (context) {
    process.stdout.write(JSON.stringify({ hook_specific_output: { additional_context: context } }));
  }
  process.exit(0);
}

if (require.main === module) {
  main().catch(() => process.exit(0));
}

module.exports = {
  VIBE_TO_CC_EVENT,
  CC_TO_VIBE_TYPE,
  vibeToolToCc,
  ccMatcherToVibeMatch,
  vibePayloadToCc,
  translateResultToVibe,
  extractBlockReason
};
