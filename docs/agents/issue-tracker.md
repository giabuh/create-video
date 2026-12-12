# Local Markdown issue tracker

For each feature, publish files under `.scratch/<feature-slug>/`. Create directories as needed.

- Write the spec in `spec.md`.
- Write one ticket per file in `issues/NN-<slug>.md`, starting at `01`.
- Fetch a ticket by path or by number within its feature.
- Put `Status:` near the top using a label from `triage-labels.md`.
- Append discussion under `## Comments`.

## Wayfinder

Keep Notes, Decisions so far and Fog in `map.md`. Put each question in a separate ticket.
Use `Type:` (research, prototype, grilling or task) and list dependencies as `Blocked by: 01, 02`.

Choose the first open, unclaimed ticket in number order whose dependencies are all resolved.
Save `Status: claimed` before starting. Append the result under `## Answer`, set `Status: resolved`
and add a summary and link under `## Decisions so far` in `map.md`.
