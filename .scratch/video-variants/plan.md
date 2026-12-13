# Video variants delivery plan

Approved delivery plan. Keep chat docked on the right. Only the left pane switches to the overview. See the [approved design](spec.md) and [interactive workspace example](preview.html). The example uses illustrative Pages and changes only its own in-memory state.

| Slice | Depends on | Demonstrable outcome |
| --- | --- | --- |
| 1. Reusable Pages | None | Add two Pages under one brand, reopen settings and edit one Page independently. Allow more Pages and preserve brand defaults. |
| 2. Independent variants | None | Open an older project, add a variant and switch between independent scripts, histories, drafts and exports under one project listing. |
| 3. Page assignments and overview | 1, 2 | Compare variants, share a video across Pages, assign multiple variants to one Page and split a shared variant for a Page-specific edit. |
| 4. Assistant requests | 3 | Request initial or additional directions in one shared chat. Choose a reuse mode and compare suggestions to siblings. Queue an edit, switch views, then verify its original target. |
| 5. Batch review and production | 4 | Review information changes, choose affected variants, approve a subset and run independent work within capacity. Keep each export decision explicit. |
| 6. Publication history | 3 | Suggest unassigned Pages after export and record a dated post for a specific render. Later exports preserve links to earlier publications. |

## Engineering approach

- Separate the project used for navigation and chat from the variant used for editing and production. Preserve the current working location for an existing original. Give additional variants independent identities that existing production tools can resolve. Keep the parent visible once in project listings and guard deletion while it owns variants or active jobs.
- Capture variant identity with an edit before dispatch. Existing chat work is serialized per project. Permit concurrent work only where edit targets and resources are independent. Keep provider sessions, shared resources and history writes protected against concurrent edits.
- Distinguish a render from an editable source. An older storyboard snapshot may lack its matching script or scene source. Identify the available source before a split and avoid silently selecting newer work.
- Use the existing editor visual language, keyboard navigation and responsive chat dock. Test the visible result with light and dark themes. Preserve a compact editor for a single variant.

## Verification

Start each slice with a failing observable behavior. Use disposable project and brand data for route tests. Compare original files before and after creating or editing a variant. Use a controlled assistant to exercise queued edits, partial failures and approval boundaries. Exercise the complete two-Page flow in the browser, then add Pages 3 and 4 and repeat assignments. Check narrow layouts, long names, reload persistence and keyboard navigation. Run type checks, application tests and a standards and specification review before delivery.
