# Interactive editor chat

Keep the local CLI accounts, app event stream, JSONL histories and editor actions. Support Claude Code and Codex equally. Each session owns one project, settings, draft and queue. Independent projects may run at once. Never assume a submitted follow-up was applied. Show confirmed state, timestamps, output, plans, usage, prompts and errors. Omit private reasoning. Default to workspace permissions and require explicit full access. Preserve legacy transcripts.

## Delivery plan and local tickets

1. Independent provider tickets, codex and claude. Implement the ProviderTurn contract against each CLI, including streaming, actions, permissions, user questions, plan and usage. Verify via fake protocol peers, without calling paid models.
2. Independent history ticket. Checkpoint project source, show human and technical changes, and provide safe restore. Exercise on temporary projects.
3. Independent media ticket. Add bounded local attachments, frame capture and annotation. Test upload and preview.
4. Integration ticket. Bind provider controls to HTTP and SSE, persist queues, guard project concurrency, support reconnect, search, branching and cross-engine transfer. Verify with route tests.
5. Editor ticket. Deliver compact activity and detail views, contextual composer, commands, status, history, notifications, compare renders and controls for all tickets. Verify through Playwright at desktop and mobile widths, typecheck, existing regressions and review against this spec.

The public test boundaries are provider events, HTTP, persisted sessions, project contents and user-visible interactions. Use the existing app and studio dependencies. Keep video data and unrelated changes untouched.

## Delivered behavior

All five tickets are integrated on `feat/editor-chat-cli`. The editor and the floating panel share the same composer. Each provider opens a CLI process for each turn and resumes its session on the next turn. Codex uses app-server over stdio. Claude Code uses bidirectional stream-json. The app records steering when the CLI acknowledges it. Claude may process it after the current response. Available tool events, approvals, questions, token statistics and costs depend on the CLI.

- Enter sends or steers. Ctrl or Cmd + Enter queues work during a run. Shift + Enter adds a line. Up recalls the last message in an empty composer. Ctrl or Cmd + period stops. Ctrl or Cmd + Shift + F opens history.
- The queue persists on disk. Successful runs continue it. Errors and stops pause it. A project has one active turn. A general session without a project reserves the entire workspace.
- Text drafts, saved prompts and display preferences use browser storage. Unsent files stay in memory. A message accepts four files with a 10 MiB image limit and a 50 MiB limit for each other supported file. The CLI can use local tools to inspect file paths.
- Use `@` for references and `/` for commands and repository skills. The app implements `/plan` as a read-only turn. The video shortcuts request work from the selected CLI and preserve the script approval workflow.
- Fork and handoff create new CLI sessions with up to 16,000 characters of prior dialogue and references to recent attachments. Compact keeps a shorter excerpt with the initial goal. Branches share project files.
- Workspace access covers the repository. Full access requires confirmation in the UI. Checkpoints cover project script, storyboard, project Markdown excluding generated credits, and supported per-video studio sources. Undo checks for later changes. Rewind restores all covered files to the selected point. Both create a recovery snapshot. Shared source, brand files, footage, audio and rendered videos are outside that recovery scope.

## Verification

From `app/`, run `npm run typecheck`, `REEL_TEST_CAPTURE=1 npm test` and `npm run e2e:chat`. The chat browser suite uses isolated history, a temporary build and protocol simulators. The capture test renders real frames. The editor smoke tests use the existing app with a temporary project.
