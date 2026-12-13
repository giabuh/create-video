# Reel Studio app

Local web UI for projects, scripts, narration, media, the Remotion preview, renders, brand information and settings.

## Editor

The left workspace follows six stages from an idea through export. The right panel sends commands to the selected Claude or Codex session. The panel can be resized or hidden. Pick a direction to continue writing. Approve the current script to start preparation. Opening an existing approved project does not launch a paid turn. Use **Bắt đầu chuẩn bị** to start work on an approved project that has no scenes yet. Enabling sample review adds a stop at the style frame. Export still requires the owner's request after draft review.

Project choices, pending feedback, alternatives and answers live in `projects/<slug>/workspace.json`. Frame attachments are stored separately under `.feedback/`. The current storyboard owns the media for existing scenes. Picks in the workspace guide the assistant when creating scenes. A provider can append a fenced `studio` JSON block to a final reply. See `server/workspace.ts` for its shape and stale proposal handling.

The project history store under the chat data directory keeps compressed, deduplicated source versions. It retains 100 ordinary restore points plus approved and pinned milestones. Referenced media must remain available for restoration. Check storage use in Settings. The editor also keeps up to 50 local undo steps.

## Chat access

The local app reads `defaults.chatAccess` from `config.json` before sending a message. With `full`, Claude runs with `--permission-mode bypassPermissions`. The Codex app-server receives `sandbox: danger-full-access` and `approvalPolicy: never` for new and resumed threads. These settings permit command execution and changes outside the repository. The UI can narrow access for a session, and `/plan` uses read-only access. A running process keeps its original mode. Content questions and script and export decisions still require the creator.

## Chat display and usage

Replies appear in full. The chat keeps delegated tasks and pending decisions visible. Open **Hiện nhật ký kỹ thuật** from the chat menu to inspect individual tool calls.

The footer shows the remaining percentage and local reset time for the active account's five-hour and weekly limits. It refreshes every three minutes while visible and at the next reset. The refresh button requests a new reading, with a 15-second cooldown. Claude uses the local CLI's `/usage` cache for the selected profile. Codex uses the app-server's `account/rateLimits/read` request. Neither starts a conversation. A dash indicates unavailable data and **cũ** flags a previous reading.

## Delegated work

Open **Trợ lý con** in the transcript for a child task's status and the latest activity reported by the provider. The app keeps Claude work in the foreground because its CLI process is closed at the end of the turn. On resume, a successful empty zero-token notification can precede the real response. It is ignored while waiting for the user's response. If the CLI closes first, the chat reports an error.

For existing Claude sessions the expanded view reads up to 20 tool summaries from the last 1 MiB of the matching agent log. If necessary it checks the last 4 MiB of the parent log for a matching completion or stop notification. The API returns names, selected file names, timestamps and outcomes. Missing records can leave a status unknown. Codex uses child lifecycle updates and the public results in collaboration events. A completed launch alone does not establish that the child completed.

## Run

```
npm ci                      # once, from the repo root (setup.sh does this)
cd app
npm start                   # API http://127.0.0.1:5316 + UI http://127.0.0.1:5317
npm run dev                 # same, API restarts on server changes
```

Open http://127.0.0.1:5317. Both servers bind 127.0.0.1 only; Vite proxies `/api` and the media roots to the API.

## Test

```
cd app
npm test                    # vitest (server + UI units)
npx tsc --noEmit            # typecheck
npx playwright install chromium   # once, dev-only (not part of setup.sh)
npm run e2e:chat            # isolated Claude and Codex test doubles
REEL_TEST_CAPTURE=1 npm test # include real browser frame capture
npm run e2e                 # Playwright; reuses a running server on 5316/5317, else starts `npm start`
```

The E2E test runs a real voice job (GPU TTS) and a real draft render on a scratch project `e2e-<timestamp>` copied from `projects/_smoke`, then deletes it.

## Architecture

`server/` is a Hono API run with plain `node` (type stripping, erasable TypeScript only). It reads and writes the same files as the CLI pipeline (`projects/<slug>/storyboard.json`, `library/media-index.json`, `config.json`, `brands/`), runs jobs (ingest, voice, render, preview) through a queue with GPU and render lanes, keeps the VieNeu voice worker warm, and pushes jobs and file changes to the UI over SSE (`/api/events`). `src/` is a React 19 + react-router + TanStack Query UI that previews the `studio/` Remotion composition with `@remotion/player`. `shared/` holds types used by both sides. Production runs Vite in build watch mode. The Editor checks the build manifest while the preview is open and swaps only the player when a compatible build is ready.

## Where things live

- `app/server/` API, jobs, voice worker, render, git approve; `server/routes/` one file per area
- `app/src/screens/` Projects, Editor, Renders, Library, Voices, Settings; `src/ui/` shared components; `src/shell/` layout
- `app/shared/` shared types; `app/e2e/` Playwright test; `app/.scratch/` git-ignored throwaway scripts
- `studio/src/` Remotion composition and motion graphics (also imported by the app as `@studio/*`)
- Data: `projects/`, `library/`, `music/`, `brands/`, `voices/`, `config.json` at the repo root
