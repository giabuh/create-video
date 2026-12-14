# 08 Research turns on Codex

Status: resolved

Depends on: 04

## Problem

Research turns are switched off for Codex (`codexResearch.enabled = false` in `app/server/chat/provider.ts`). In the
read-only sandbox Codex reads any local file without an approval request, and the research policy approves
`python3 tools/sources.py add 'https://…'`, so an injected source page could read a private file and send it out
inside a URL. The creator has now logged in to Codex (CLI 0.173.0), so the turn can be checked live.

## Outcome

A Codex research turn can read only what the source tool needs, this is verified against the real `codex app-server`,
and research turns are enabled on Codex. If the read limit cannot be enforced or verified, research stays off on
Codex and the reason is recorded here.

## Requirements

- [x] A Codex research thread runs under a permission profile that denies file reads by default and allows only:
      what the platform needs to run commands (`minimal`), and the smallest part of the repository the turn needs.
      It must not read: the home directory (`~/.ssh`, `~/.codex`, `~/.config`, `~/.claude`), `app/.data`,
      `brands/`, `config.json`, other projects, `library/sources/` (source text is read only through
      `tools/sources.py find|show`, which runs after approval).
- [x] No network inside the sandbox. No writes inside the sandbox.
- [x] The profile is supplied by the server for that thread only (thread `config` overrides or arguments of the
      spawned `codex app-server`). The creator's `~/.codex/config.toml` is never edited.
- [x] The fail-closed check in `codexProvider.ts` accepts a research thread only when the response reports exactly
      this profile and no network; anything else ends the turn with "Codex trả về quyền truy cập rộng hơn yêu cầu".
- [x] Approved source commands still work: `sources.py list`, `claims`, `find`, `show`, `add <request file>`,
      `claim` run after the policy approves them; every other command and every file change is declined.
- [x] `codexResearch` is removed or becomes a constant that code cannot flip at run time; the Codex notice, the
      Codex branch of `projectInstructions` and the tests of the off state are updated to the enabled state.
- [x] Live evidence in the report (commands, the relevant JSON lines, no tokens): the thread starts with the
      profile; a read of a canary file outside the allowed roots fails or is declined, also through `python3 -c`,
      `head`, a symlink and a relative `..` path; an approved `sources.py` command runs and returns output.

## Interfaces

- `ProviderTurn.research` (`ResearchScope`) and `researchCommand` stay as they are.
- New in `codexProvider.ts`: the profile id and the thread `config` that carries it.

## Tests

- Fake peer (`fixtures/codex-app-server.mjs`): reports the profile; a thread that reports another profile, none,
  or network access is refused; a Codex chat queues a research turn again.
- Done: `cd app && npx vitest run server/chat server/routes && npx tsc --noEmit`.

## Comments

2026-12-14 · Verified live against `codex app-server` (CLI 0.173.0, ChatGPT login), implementer:
- Profile as sent: the research `thread/start` has no `sandbox` param (Codex refuses `sandbox_mode` together with
  `default_permissions`) and this `config`:
  `{"features.apps":false,"features.browser_use":false,"features.computer_use":false,"features.plugins":false,
  "mcp_servers":{"<each configured server>":{"enabled":false}},"default_permissions":"reel-research",
  "permissions.reel-research.filesystem":{":minimal":"read","<codex bin dir>":"read"},"permissions.reel-research.network":{"enabled":false}}`.
  The response reports `"sandbox":{"type":"readOnly","networkAccess":false},"activePermissionProfile":{"id":"reel-research","extends":null}`.
- `<codex bin dir>` is the directory of the real Codex executable (`realpath` of `codex` on PATH). The Linux sandbox
  re-executes Codex from there; without it every sandboxed command fails with `bwrap: execvp …/bin/codex: No such file or directory`.
  The directory holds only the three Codex binaries. If it cannot be found the research turn does not start.
- The experimental thread param `permissions: "<id>"` is accepted by `thread/start` but every turn then fails with
  "failed to load workspace requirements: invalid input parameter", so the profile is selected with `default_permissions`.
- MCP servers and plugins run outside the sandbox and started for a profile thread (`node_repl`, `playwright`, `context7`
  from config.toml). The provider reads the server names with `config/read` (only the keys are used) and switches each
  off; live `thread/start` then sends no `mcpServer/startupStatus/updated`. Any such notification ends a research turn.
- Fail-closed check: the turn continues only when the response reports exactly profile `reel-research` with `extends` null,
  `readOnly` and `networkAccess: false`. Live: adding `network.enabled=true` flips `networkAccess` to true; an undefined
  profile is a `thread/start` error; a `thread/start` or `config/read` error ends the turn with a Vietnamese message.
- Reads under the profile (app-server `command/exec` with `permissionProfile: "reel-research"`, same profile via `-c`):
  a canary in `~/.cache` is unreadable through `cat`, `head`, `python3 -c`, a symlink and `/usr/../home/…`; with a test-only
  readable dir added, a file there reads while a symlink in it to the canary and a relative `../…` path to it fail;
  `touch` and `>>` there fail with "Read-only file system"; `curl` to a local HTTP server fails ("failed to open socket:
  Operation not permitted"); `~/.codex/auth.json`, `~/.ssh` and `~/.config` are absent; `tools/sources.py` is unreadable.
- Approved commands run outside the sandbox. Codex asks for approval only when the model requests escalation; without it the
  model ran `python3 tools/sources.py list` sandboxed and it failed (cannot open the file). With escalation the policy
  accepted it and it ran (exit 0, output `{}`). A refused escalated command does not run (item status `declined`). Research
  threads therefore get a Codex-only instruction (`RESEARCH_HINT`) to request escalation for `sources.py`; the shared
  research prompt is unchanged. End to end through `runCodex` (access research): thread accepted, `sources.py list`
  approved and run, no request shown to the user.
- Not verified / residual:
  - The response names the profile but not its entries (a `:root` read profile gives the same response), so the check
    trusts that the server's overrides are what Codex applied. A `[permissions.reel-research]` table in another config
    layer is overridden by full key for `filesystem` and `network`; deeper merging was not tested.
  - Allow rules in `~/.codex/rules/*.rules` run matching commands outside the sandbox without asking. The current file
    has one narrow rule (a fixed `python3` helper command line). Codex has no per-thread switch for this that I found.
  - The model (gpt-6-luna) refused to run the canary reads inside a thread, so those reads were checked with
    `command/exec` under the same profile, not through a model turn. In-thread evidence is the failed sandboxed `sources.py`.
  - Hooks from the user's own config.toml are not switched off for the thread (plugin hooks are, with plugins).
  - An npm-installed `codex` (a JS wrapper) would resolve the wrong directory; sandboxed commands then fail, reads stay blocked.

## Answer

Done in `1b8d8e2`, `1775275` on branch `codex-research`. Reviewed and approved; the main session read the diff and ran `make test` (pytest 346 passed, app 564 passed and 1 skipped, type checks clean). Research turns run on Codex under the `reel-research` profile. Residual risks are listed under Comments; the allow rules in `~/.codex/rules` are the creator's to keep narrow.

2026-12-14 · Live check 2, a quoted argument (CLI 0.173.0, 2 turns through `runCodex` with access research; a pass-through
wrapper logged the protocol lines, so the sandbox could not read the real Codex directory, which does not affect escalated commands):
- Codex sent `item/commandExecution/requestApproval` with `"kind":"command"`,
  `"cwd":"/home/giabao/dev/create-video/.claude/worktrees/sources-and-claims"` and
  `"command":"/bin/bash -lc \"python3 tools/sources.py find some-id 'hai tu'\""`: the wrapper is double quotes, not the
  single-quote form the fake peer used. The policy declined it (turn 1).
- Fix: `researchShellCommand` also unwraps exactly `/bin/bash -lc "<inner>"` when `<inner>` holds none of `" \ $ ``
  (the characters special inside double quotes), taking `<inner>` literally; anything else in that form stays refused.
  Test: the exact observed string is accepted; `$(…)`, backticks, `\"` and `/bin/sh -lc "…"` are declined.
- After the fix (turn 2): `"/bin/bash -lc \"python3 tools/sources.py find some-id 'hai tu'\""` and
  `"/bin/bash -lc \"python3 tools/sources.py find some-id 'tỷ lệ học viên'\""` (same kind and cwd) were accepted and ran
  (exit 1, "Không có nguồn mã some-id.", the tool's answer for an unknown id).
