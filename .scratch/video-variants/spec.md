# Video variants for multiple Facebook Pages

Status: ready-for-agent

Design approved by the owner · Decisions Q1–Q17 · 2026-12-13

## Problem Statement

The creator has a finished course video and two Facebook Pages. Starting a separate project for each audience loses the connection between related videos. Reusing one editable draft makes a Page-specific change risky. The creator needs to know what each Page will receive, which approvals still apply and which exact exports have been posted.

## Solution

Keep one project with independently editable video variants. Make it as easy to assign an existing video to another Page as it is to request a different story. Keep review decisions beside the affected material in the workspace.

## User Stories

1. As a creator, I want to save my Pages once per brand so that I can reuse their audience and contact preferences.
2. As a creator, I want to add more Pages later so that my current projects remain usable as my audience grows.
3. As a creator, I want to open a previously exported project so that I can start from existing work.
4. As a creator, I want to plan several variants from a new brief so that I can compare directions before producing footage.
5. As a creator, I want to assign one render to two Pages so that I can reuse a finished video without another export.
6. As a creator, I want to assign multiple videos for one Page so that I can vary its content.
7. As a creator, I want to select the degree of reuse so that I can choose between a quick adaptation and a new approach.
8. As a creator, I want to see what the assistant plans to change so that I can catch repeated hooks before approving production.
9. As a creator, I want to switch variants alongside the same conversation so that I can direct work without repeating the brief.
10. As a creator, I want queued edits to remember the video I selected so that switching views never redirects an edit.
11. As a creator, I want to change a shared video for one Page so that all other audiences retain their original copy.
12. As a creator, I want to approve selected scripts together so that one revision does not delay the others.
13. As a creator, I want independent work to overlap within available resources so that the editor stays responsive.
14. As a creator, I want to see which videos use a changed offer so that I can choose which ones to revise.
15. As a creator, I want each checked draft to require an export decision so that unfinished work stays out of my delivery files.
16. As a creator, I want post-export suggestions for unassigned Pages so that I can decide what to do next.
17. As a creator, I want to record a post date and link per Page and render so that I can find the published version after later edits.

## Confirmed scope

Creators can open one project to find the original video and its related variants. These videos promote the same offer under one brand. They share confirmed campaign information and can address different audiences or use different contact details per Page.

## Pages and audiences

The creator currently manages two Pages and may add a third or fourth later. Under **Cài đặt → Thương hiệu**, the creator maintains a reusable list of Pages with a name, audience, logo, contact details and preferred style. Pages can use brand defaults or their own values. The number of Pages is independent of the number of variants and has no fixed limit of four.

Each variant can target several Pages and each Page can receive several variants. Adding a Page to the brand leaves existing projects and publication records intact. For example, a creator with variants A and B for Pages 1 and 2 can reuse A on a new Page 3 and request a new variant C for Page 4.

## Entry points

- At project creation, the creator can request videos for multiple Pages. The assistant proposes distinct directions together for review.
- After export, the creator can add variants to the existing project while preserving the original video and its renders. For Pages without an assigned video, offer **Tạo biến thể**, **Dùng chung video** and **Để sau**. A Page with a draft in progress already has a variant. A Page awaiting publication already has a video. Neither needs a duplicate suggestion.
- Existing projects open with their current video as the original variant. Keep their script, storyboard, workflow, feedback, chat, history, render files and approval records intact. Opening an older project requires no new export and implies no past Facebook publication.

## Workspace

Keep the existing single-video editor compact with an **+ Thêm** action. For multiple variants, place the switcher above the existing production stages. **Tổng quan** compares directions, target Pages, pending decisions, production progress, renders and publication history. **+ Thêm** lets the creator assign an existing variant or create another one.

Example with separate videos for two Pages

```text
Khai giảng Facebook thực chiến với AI
[ Tổng quan ]  [ Page 1 · Đã xuất ]  [ Page 2 · Chờ duyệt ]  [ + Thêm ]
Ý tưởng → Kịch bản → Hình ảnh & giọng → Dựng → Kiểm tra → Xuất
```

Each editor tab opens one variant. A Page name works as a short label when it identifies exactly one variant. For shared videos or multiple videos on the same Page, show the variant name and its destinations so that the creator can distinguish them.

## Creation modes

| Mode | Starting point |
| --- | --- |
| Nhanh | Keep the script and vary the visuals, music or voice. |
| Sáng tạo (default) | Keep the core message and change the hook, storytelling and visuals. |
| Hoàn toàn mới | Start from the confirmed offer information and develop a new video from scratch. |

## Assistant proposals

For a request such as “Make another version for Page 2”, the assistant uses the source video, the selected mode and the destination Page's audience and preferences. It proposes a coherent set of changes for review without requiring the creator to choose each setting. The workspace presents the differences alongside the source. Chat links to that comparison.

Compare each proposal against all existing variants in the project and the other proposals in the same batch. Check for repeated opening lines, story structure, shots, music and visual treatments. Preserve intentional reuse required by the selected mode and confirmed campaign information. At direction review, describe intended differences. Select media and produce visuals and voice only after script approval.

## Shared chat and concurrent work

The creator can direct all variants from one project conversation. An unqualified edit targets the variant being viewed when the request is sent. Switching views while a request is queued or running leaves its target unchanged. Only explicit instructions extend the scope to other variants or the entire group.

For example, the creator sends “Change the opening scene” while viewing B and then switches to A. The edit and its history belong to B. The creator can continue reviewing A while B is in progress.

When asked for several variants at once, the assistant can prepare directions in parallel. After each script is approved, production of independent variants can overlap as machine capacity allows. Queue excess work and preserve the production and review state of each variant.

## Editorial independence

Each variant has its own production progress, approvals, change history and renders. For example, a creator can revise the second video while the first retains its approved export and the third awaits a script decision.

The creator can review variants together and approve any selection individually or in a batch. Choosing directions, approving scripts and requesting export of checked drafts remain separate decisions. A pending revision for one variant does not block another.

## Changes to shared information

Show which variants are affected and their current production and publication status before applying a shared change. The creator selects which variants to update. Review narration, on-screen copy and affected scenes for each selected variant. Preserve existing renders, past publications and unselected drafts.

### Editing one destination of a shared video

When A serves Pages 1 and 2 and the creator requests a different Zalo number in the video for Page 2 only, automatically create B from A for Page 2. Carry over unaffected content, apply the requested change only to B and keep A for Page 1. Show the split in the workspace. Preserve earlier publications of A on either Page. The new variant follows its own review and export process. Assigning A to another Page without editing the video requires no split or render.

## Publication tracking

Show planned destinations separately from confirmed publications. The creator manually marks a render as posted to a specific Page and records its posting date and post link. Posting to one Page leaves other destinations pending. A new export preserves the publication history of earlier renders. Automated Facebook publishing is outside the initial scope.

## Implementation Decisions

- Resolve a legacy project as a single original variant on read. Give each additional variant its own working identity compatible with existing production tools. List the parent once in project browsing.
- Keep stable Page identities independent of editable display names. Track intended destinations separately from publications tied to a specific export.
- Keep the selected variant visible in the editor and capture the target when submitting work. Keep approvals, feedback, history, working files and export records scoped to that target.
- Preserve project-level chat ownership across assistant changes. Keep operations on the same variant ordered and protect shared resources during concurrent work.
- Extend the established editor controls, Vietnamese labels and visual hierarchy. Preserve the preview and chat on desktop. Keep switcher actions reachable on narrow screens and with the keyboard.

## Testing Decisions

Exercise observable outcomes through the existing browser workflows and server request tests with disposable projects. Use the chat queue test harness for delayed requests and controlled failures. Verify persistence by reopening a project and comparing existing files and publication links. Check the editor with the chat docked, collapsed and on a narrow viewport, including long Vietnamese Page names and dark mode. Never publish a real post during these checks.

### Acceptance scenarios

| Situation | Expected outcome |
| --- | --- |
| Open a previously exported project and choose **Dùng chung video** for Page 2. | The same render serves both Pages. The project still has one variant and two independent publication statuses. |
| Request a Page 2 only change to that shared video. | B opens for Page 2. A and the original MP4 remain available. Earlier post links still point to the exact render posted. |
| Request new videos for Pages 3 and 4 together. | The assistant compares the proposed directions with A, B and each other. Approving one script can advance that variant while another awaits edits. |
| Submit an edit on B, then switch to A before work starts. | B receives the edit. A stays unchanged. The shared chat identifies the affected variant. |
| A shared offer changes after one video was posted. | The creator sees the affected variants and selects which to revise. No existing export or publication record is rewritten. |
| Export A while B is in progress and Page 3 has no video. | Offer the three follow-up actions for Page 3 only. Deferring leaves all assignments unchanged. |

## Out of Scope

Automated Facebook posting, scheduling, Facebook credentials, analytics and performance guarantees are outside this release.

## Further Notes

- When a Page has multiple variants or the creator is in **Tổng quan** without a clear target, ask which variant to edit before changing content.
- If the current draft differs from the exported video, identify the source before creating a variant. Older exports may lack the full script or editable source. Explain any missing material before using a different draft.

## Related decisions

See [ADR 0001](../../docs/adr/0001-workspace-owns-content-decisions.md), [ADR 0002](../../docs/adr/0002-project-owns-editor-work.md) and [ADR 0003](../../docs/adr/0003-group-video-variants-within-a-project.md).
