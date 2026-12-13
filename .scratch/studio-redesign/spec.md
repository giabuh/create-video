# Reel Studio redesign

The creator confirmed the following product decisions in design rounds one through four. The [interactive design study](studio.html) illustrates these decisions with local sample data. It does not perform production work.

## Scope

Redesign the full application with a shared visual language. Give the project editor the deepest interaction redesign. Cover project management, the editor, renders, the library, voices, brand information and settings.

## Visual design and motion

- Keep writing views quiet and give video editing more detailed controls. Use a neutral palette, selective yellow highlights, clear typography, light and dark themes, and contextual tools. Avoid boxing every section into cards.
- Animate interactions across the entire application, including navigation, selection, menus, panel transitions, the timeline, feedback, assistant updates, loading, progress, completion, errors and undo. Preserve focus, playback and the creator's reading position. Respect the system's reduced-motion preference.
- Offer **Đầy đủ** by default, **Nhẹ** and **Tắt**. Use 120 ms for small interactions, 200 ms for controls, 320 ms for panels and 400–500 ms for occasional major transitions. Prefer transform and opacity. Reduce secondary effects during playback or heavy work. Keep application animation settings independent from video content.
- Prioritize desktop editing. On phones support preview, feedback, choices, script approval, instructions and progress tracking. Reserve advanced editing tools for larger screens.

## Navigation and production

- Make Home a starting point for a video idea, recent projects, decisions awaiting the creator and active assistant work. Keep the full project list accessible separately.
- Give each workflow stage a dedicated view. **Ý tưởng** collects the brief and direction. **Kịch bản** covers narration and visual intent. **Hình ảnh & giọng** presents assets, style and voice auditions. **Dựng** combines preview and editing. **Kiểm tra** presents findings and feedback. **Xuất** manages renders, approval and delivery.
- Let the creator revisit previous stages and show which later work needs refreshing after a change.
- Default to a simple playback and feedback view with an advanced timeline for visuals, text, narration, music and feedback markers. Support selection, dragging, timing and property edits.

## Stage 3 · Hình ảnh & giọng

- **Q20.** After approval of the current script, prepare style, scene media, narration and music automatically using project preferences, brand guidance and existing defaults. Show progress and continue into editing without a routine confirmation. Pause for missing input or creator intervention. Inspecting progress alone leaves automation running.
- **Q21.** Offer optional style-frame review per project. When enabled, show sample compositions based on the approved script and wait for the creator's visual decision before building the full draft. This preference controls the creator review stop and keeps internal style checks intact.
- **Q22.** Keep one media choice per scene across stages 3 and 4. Show the corresponding line and selected material in both views. Let the creator replace the selection from either view. Preserve explicit choices during subsequent preparation and flag affected draft work for refresh.
- In customization, offer alternatives for each scene, a narration audition using the current script, and music preview with the narration. The design study simulates selections and progress with static illustrations.

## Workspace and chat

- Use the left workspace for content, questions about that content, alternatives, feedback, comparison, approval and results. Move the six-stage video workflow from the chat composer to the workspace. Keep its task details, warnings and links to lines and scenes.
- Start desktop editing around 75% workspace and 25% chat. Keep the divider adjustable and allow chat to collapse completely.
- Keep commands, conversation and concise activity in the right panel. Link back to the affected material instead of reproducing long proposals. The creator can issue a broad instruction directly in chat.
- Allow feedback on a direction, selected words, a script line, a scene or a specific time and region in the preview. Carry that context to the assistant automatically. Preserve the creator's position and unfinished chat message.
- Present assistant questions and alternatives through app-defined interactive controls for text, visuals, footage, voices, music, effects and factual confirmation. Both assistants provide the content for those controls.

## Editing

- **Tự sửa** saves the creator's change directly and informs the assistant of the completed edit. **Nhờ AI sửa** asks the assistant to perform work.
- Apply explicit changes directly with undo. For creative requests, show alternatives in context with the current version, allow another attempt and keep the original until the creator selects an alternative.
- Offer **Gửi ngay** and **Gom yêu cầu**. Let the creator finish reviewing a video and submit several targeted edits together.
- Show progress where the work occurs. Keep project change history for manual and assistant edits, with comparison and selective restoration.
- Keep decisions, pending proposals and unsent feedback with the project across assistant changes. Assign each sent request to one assistant and prevent conflicting writes.
- Keep independent edits, viewing and feedback available during assistant work. Lock only the affected material where necessary. If the creator and assistant edit the same content, present both versions for resolution before replacing either one.
- Support pins, boxes, arrows, time ranges and comments on preview frames. Send the frame, scene identity, timestamp or range, annotation coordinates and instructions together.

## Decisions and automation

- Group outstanding content choices in **Chờ bạn quyết định** in the workspace. Let the creator answer individually or confirm several choices together. Keep unanswered items across project reloads and assistant changes.
- Offer contextual, optional suggestions at natural boundaries such as completion of a revision or stage. Allow viewing, applying and dismissing them. Typing never triggers a new assistant turn for each keypress.
- After an explicit direction choice, continue writing. After script approval, continue through authorized asset selection, voice preparation, scene construction and draft checks. Resume assigned work after receiving blocking answers. Stop for unresolved decisions and for the creator's explicit export request after review. Submitting feedback never implies approval or export.

## History and resource use

- Keep up to 50 undo operations in memory and the most recent 100 ordinary restore points per project on disk. Retain approved and creator-pinned milestones separately. Automatically compact older history while preserving the data needed to restore retained versions.
- Store changes to text and properties. Group consecutive typing and treat one assistant edit as one operation. Reference media by identity and warn before deleting referenced originals. Do not duplicate media, audio or renders in history.
- Compress older records, load details on demand and show disk usage and controls in settings. A few MB of ordinary history per typical project is a target to validate, not a measured guarantee. Track the space used by protected milestones separately.

## Verification scenarios for implementation

- Submit two unrelated notes while an assistant edits a third scene. Keep position, draft text and assignment intact through a provider switch. Surface a comparison for overlapping edits.
- Reload with unresolved decisions. Confirm a subset, then complete the rest. Resume eligible work once. Check that approval still covers the current script and that no export starts automatically.
- Exercise over 100 ordinary edits including an approved version and a pinned version. Restore the oldest retained ordinary change and both protected versions. Measure disk usage, memory and preview frames during playback with each motion preference.

## Existing decisions to preserve

Choosing a direction, approving the current script and requesting export after draft review remain distinct creator decisions. Rewriting approved wording requires renewed approval. Moving the workflow replaces the placement in the [earlier workflow design](../video-workflow/spec.md) and preserves the project history shared by Claude and Codex.

See [ADR 0001](../../docs/adr/0001-workspace-owns-content-decisions.md) and [ADR 0002](../../docs/adr/0002-project-owns-editor-work.md).
