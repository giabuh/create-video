# 08 Research turns on Codex

Status: claimed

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

- [ ] A Codex research thread runs under a permission profile that denies file reads by default and allows only:
      what the platform needs to run commands (`minimal`), and the smallest part of the repository the turn needs.
      It must not read: the home directory (`~/.ssh`, `~/.codex`, `~/.config`, `~/.claude`), `app/.data`,
      `brands/`, `config.json`, other projects, `library/sources/` (source text is read only through
      `tools/sources.py find|show`, which runs after approval).
- [ ] No network inside the sandbox. No writes inside the sandbox.
- [ ] The profile is supplied by the server for that thread only (thread `config` overrides or arguments of the
      spawned `codex app-server`). The creator's `~/.codex/config.toml` is never edited.
- [ ] The fail-closed check in `codexProvider.ts` accepts a research thread only when the response reports exactly
      this profile and no network; anything else ends the turn with "Codex trả về quyền truy cập rộng hơn yêu cầu".
- [ ] Approved source commands still work: `sources.py list`, `claims`, `find`, `show`, `add <request file>`,
      `claim` run after the policy approves them; every other command and every file change is declined.
- [ ] `codexResearch` is removed or becomes a constant that code cannot flip at run time; the Codex notice, the
      Codex branch of `projectInstructions` and the tests of the off state are updated to the enabled state.
- [ ] Live evidence in the report (commands, the relevant JSON lines, no tokens): the thread starts with the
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
