# Interactive editor chat

Keep the local CLI accounts, app event stream, JSONL histories and editor actions. Support Claude Code and Codex equally. Each session owns one project, settings, draft and queue. Independent projects may run at once. Never assume a submitted follow-up was applied. Show confirmed state, timestamps, output, plans, usage, prompts and errors. Omit private reasoning. Default to workspace permissions and require explicit full access. Preserve legacy transcripts.

## Delivery plan and local tickets

1. Independent provider tickets, codex and claude. Implement the ProviderTurn contract against each CLI, including streaming, actions, permissions, user questions, plan and usage. Verify via fake protocol peers, without calling paid models.
2. Independent history ticket. Checkpoint project source, show human and technical changes, and provide safe restore. Exercise on temporary projects.
3. Independent media ticket. Add bounded local attachments, frame capture and annotation. Test upload and preview.
4. Integration ticket. Bind provider controls to HTTP and SSE, persist queues, guard project concurrency, support reconnect, search, branching and cross-engine transfer. Verify with route tests.
5. Editor ticket. Deliver compact activity and detail views, contextual composer, commands, status, history, notifications, compare renders and controls for all tickets. Verify through Playwright at desktop and mobile widths, typecheck, existing regressions and review against this spec.

The public test boundaries are provider events, HTTP, persisted sessions, project contents and user-visible interactions. Use the existing app and studio dependencies. Keep video data and unrelated changes untouched.
