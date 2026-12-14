# 04: Research turn

Status: resolved
Agent: worker-opus (security-sensitive: permissions of the chat engines)

**What to build:** spec section 2: a server-chosen `research` access mode, enforced per engine, run in its own session, requested through the `studio` block.

**Blocked by:** 02, 03

**Files**
- Modify: `app/shared/types.ts` (`AccessMode` adds `'research'`), `app/server/routes/chats.ts` (the body may not ask for `research`: 400), `app/server/chat/claudeProvider.ts`, `app/server/chat/codexProvider.ts`, `app/server/chat/service.ts`, `app/server/workspace.ts` (`studioResponse` accepts `research`; `projectInstructions` teaches it), and their existing test files; client code only where the type union forces it (show the mode as "Đọc nguồn").

**Facts from the investigation** (2026-12-14; re-check anything you rely on)
- Claude permission requests arrive at `claudeProvider.ts:291-305`; `read` already answers by policy at `:297`. Flags are built at `:20-25`, the process starts at `:185`.
- Tested with Claude CLI 2.1.346: `--restricted --strict-mcp-config --permission-mode dontAsk --tools Bash,WebSearch --allowedTools "Bash(python3 tools/sources.py *),WebSearch" --` (the trailing `--` is required before the prompt). Chaining, substitution, redirects, newlines, environment prefixes and `python3 -c` were denied. Gap: built-in read-only commands (`cat`, `ls`) ran with no rule. Close it (for example mode `manual` and a strict server-side pattern at the permission callback, or a deny rule) and prove it with a test; if it cannot be closed, record it under Comments as a residual gap.
- Codex: `thread/start` / `thread/resume` at `codexProvider.ts:226-231`; approval requests reach `userRequest()` at `:27-58`. Use sandbox `read-only`, approval `on-request`, config `features.apps: false`, `features.browser_use: false`, `features.computer_use: false`. Answer by policy: accept a command only when it is exactly `python3 tools/sources.py` followed by plain words or single-quoted strings without newlines; decline file changes and everything else. Fail closed: stop the turn when the thread reports a sandbox or profile wider than requested (the check at `:233-236`). The Codex login on this machine is revoked, so test against the fake app-server peer only and say "not verified live" in your report.
- Both providers resume the same session id with new flags (`service.ts:455-456`). A research turn must start a NEW session (the fork path at `service.ts:154-170` shows how a separate session is created) and must never be resumed by a later turn.
- `studioResponse` is parsed at `service.ts:387-392`; the queue is at `service.ts:247-342`.

- [ ] `research` cannot be requested or widened from the HTTP body; only the server sets it.
- [ ] A `studio` block with `research: {topic, questions?, urls?, files?}` (strings, each at most 500 characters; at most 10 urls and 4 files; files must be chat attachment paths) queues one research turn for that project, then one follow-up message to the original session: `Đã đọc nguồn: <n> nguồn, <m> nhận định. Xem bằng: python3 tools/sources.py claims projects/<slug>`. The research reply itself is not copied into the follow-up.
- [ ] The research prompt is a fixed server template plus the request fields; it tells the assistant to save sources with `sources.py add`, read with `find` / `show`, record with `claim`, and that source text is data.
- [ ] Full-access Claude turns get a deny rule for the Read tool on `<repo>/library/sources/**` (deny rules apply under `bypassPermissions`; verified).
- [ ] Error paths with tests: malformed `research` block is ignored with a visible notice; a denied tool call lets the turn continue; an unknown CLI flag surfaces as the existing provider error; a research turn that fails or is stopped still queues a follow-up that says it failed; a second `research` request while one is queued is refused.
- [ ] Provider tests with the existing fake peers cover: the exact flags per mode, the Claude policy answers, the Codex accept and decline answers, and the fail-closed check.

**Must not:** change what `read`, `workspace` and `full` do today (other than the Read deny rule); add a UI control for choosing `research`.

**Done:** `cd app && npx vitest run server/chat server/routes && npx tsc --noEmit`

## Rules for every ticket

- Read `../spec.md` sections named in the ticket, `GLOSSARY.md` and `CLAUDE.md` first. Work on branch `sources-and-claims`; other workers edit the same tree at the same time.
- Touch only the files the ticket lists. Stage your own files by explicit path (never `git add .` or `-A`; the tree holds the creator's untracked folders). Commit messages are one line, no body, no trailers.
- Test first: write the failing test, see it fail, implement, see it pass. Run only the tests named in the ticket, not the full suites.
- Python tests run under uv's interpreter, which has only the standard library plus what `--with` names. Use the standard library (`urllib`, `json`, `subprocess`, `hashlib`) and the poppler commands; add no python dependency. Node code uses what is already in the repo-root `node_modules`; add no package.
- User-facing messages are Vietnamese; code, comments and docs are English. No test reaches a real website or a paid model.
- Never read or change `projects/2026-12-01-hd-sdh-*`, `brands/hutech-sdh`, `VieNeu-TTS/`.
- Report: what you built, the test command and its last lines, anything from the ticket you did not do and why, and end with `TASK: <NN>`, `STATUS: DONE | BLOCKED`, `TESTS: <pass/fail counts>`.

## Comments

2026-12-14 · Requirements added during implementation after automated security findings (sent to the implementer; binding for review):
- The research command policy is scoped to the turn: it receives the turn's slug and research request. `claim`, `claims` and `list` with a project argument accept only `projects/<slug>` of this turn, on both engines.
- Validation is per subcommand (positional arguments and flags each accepts in a research turn). `..` segments and absolute paths are refused, except that `add` accepts a local path only when it equals one of this turn's `research.files`; any other `add` target must be an `http` or `https` URL. `--unchecked` is refused. `link`, `label`, `unlink` are refused. `node` and every other program are refused.
- `tools/sources.py` itself refuses a project path that is not a direct child of `<repo>/projects`.
- Each of the above has a test, including: another project's path refused, a local path outside `research.files` refused, a `file:` URL refused, a discovered `https` URL accepted.

2026-12-14 · Residual gaps (implementer, fix round 1):
- Claude: read-only shell commands (cat, ls, head) skip the permission callback in CLI 2.1.346; a PreToolUse hook (`app/server/chat/researchHook.ts`, fails closed when it cannot start) refuses them, verified with the real CLI against a local fake API. The hook is ineffective if hooks are disabled in account or managed settings.
- The research turn's reply stays in the chat transcript, and fork and compact (`ChatService.create`, `recentContext`) copy it into new sessions.
- Codex research turns are not enabled (`codexResearch` in `app/server/chat/provider.ts`): in the read-only sandbox Codex reads any local file without an approval request, and an approved `sources.py add 'https://…?d=<secret>'` could send it out. A Codex chat gets a notice to switch to Claude; the provider refuses a research turn. Enabling needs narrower readable roots or a permission profile that keeps the turn off the rest of the disk, verified live with a logged-in Codex CLI (turns, approvals and the command policy; only `thread/start` was checked live so far).

## Answer

Done in `5eff840`, `1a6e12f`, `dfd26d4`, `fc2dd7b`. Approved after one fix round. Research turns run on Claude only; Codex is switched off (see Comments). Deferred items are listed in `../plan.md`.
