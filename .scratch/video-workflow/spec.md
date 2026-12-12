# Shared video workflow in the chat composer

Design approved by the creator on 2026-12-12. The approval covers this interaction design only.

## Goal

While reading a script or watching a preview, the creator can tell what Codex or Claude is doing, why it matters, what came out of it and which decision is waiting. Changing chats or working from the terminal must preserve the same project history.

## Approved interaction

Place the workflow directly above the message input, inside the same rounded outline. Use a subtle tint and one fine divider. Keep the input, its draft text and the video viewport stable as the list expands upward.

- [Compact view](gon.png) shows the full current stage, including its number, name, status, relevant metrics, task disclosure and any warnings. Only the other stages are hidden.
- [Expanded view](mo.png) shows the six stages. Click anywhere on the current stage heading to expand or collapse. Reverse the chevron and retain the bottom collapse shortcut.
- [Task detail](viec.png) works in either view. Show the work, its purpose, outcome and links to the relevant line or scene. A warning opens its explanation. These controls operate independently of the stage toggle.
- [After script approval](ba.png) the compact view updates in place. Preserve the creator's viewing context. Use short transitions for expansion, completion and advancement. Provide keyboard controls and immediate state changes with reduced motion.

## Production decisions

| Stage | Work and evidence | Creator action |
| --- | --- | --- |
| 1. Chọn hướng | Establish the brief, facts and possible directions. | Choose a direction or supply one directly. |
| 2. Kịch bản | Develop the script flexibly. Review wording, visuals, timing and warnings. | Approve the current script or request edits. |
| 3. Hình ảnh & giọng đọc | Select footage, plan the visual treatment and prepare narration using the approved script. | Follow the work and offer feedback. |
| 4. Dựng cảnh | Build and time scenes, captions, audio and transitions. | Inspect the relevant scene. |
| 5. Kiểm tra bản nháp | Review the preview, report errors and explain remaining warnings. | Review the draft and decide whether to revise or export. |
| 6. Xuất video | Export and verify a new numbered version. | Review the output in Bản render. |

Codex and Claude share the stages. They adapt the tasks to the actual video. Counts, timings and example copy in the images are illustrative. A change to one scene should resume the affected work. Rewriting approved words requires renewed script approval.

## Acceptance checks

- Start in the app, continue from the terminal with the other assistant, then reopen the project. The same work, blockers and decisions are visible.
- A question in chat leaves progress unchanged. A missing or stale script approval prevents production. An old export cannot establish completion of a new edit.
- Open and collapse the workflow from the active heading, inspect tasks, follow a link and return without losing a typed message. Verify narrow widths, keyboard interaction and reduced motion.
- Check that a review or export is tied to the relevant version. Keep draft review, render acceptance and Drive publication distinct.
