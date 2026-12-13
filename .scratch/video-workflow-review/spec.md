# Scene design and motion review for Reel Studio

Design discussion on 2026-12-13. Based on the [workflow comparison](index.html), the [Shotcraft study](../../docs/research/2026-12-13-video-shotcraft.md) and the creator’s feedback.

## Decisions confirmed by the creator

- Keep the project’s Remotion architecture, Vietnamese narration, word timing, script approval, draft review and explicit export decision. The earlier A+ trial and the rebuild are both below the creator’s current standard. Previous approvals describe an earlier choice. They do not prescribe a visual treatment.
- Research fresh visual references after script approval and before building a new look. Start with Shotcraft and search elsewhere only if suitable references are missing. Design cards and animation specifically for the approved idea and footage. Keep shared components available as tools. The creator wants variety in shape, color, placement and entrance, with light or transparent card backgrounds.
- Give each placement a reason. Choose a stable area in relation to the subject, visible action, captions and platform controls. Follow the viewer’s attention through the cut. Allow a shot without a card when the action is clear. Preserve continuity when a repeated element explains a sequence. Avoid arbitrary movement or forced rotation through preset positions.
- Use the Shotcraft study to guide scene discovery and motion review. Preserve the distinction between a reusable storytelling technique and the finished appearance of a particular video.

## P0 design

### Find a technique by the scene's purpose

Index all 124 recipes and 150 variations in the studied Shotcraft revision for Vietnamese discovery. Provide a preview link for each variation. Build original scenes using the current footage.

Start from what the audience should understand, which footage can establish that point, and what must change on screen. A scene recipe should describe use cases, material needed, order of actions, approximate duration, motion intensity, reading hold, adaptation to vertical framing, common mistakes and a viewable reference with its source. Where available, link an implementation. A recipe can lead to an original implementation.

| Example intent | Action sequence | Test on real footage |
| --- | --- | --- |
| Show a seller creating an ad | Keep the product in place, select an audience, reveal a draft and emphasize the invitation | Can viewers follow the same product without having to read a whole mock interface? |
| Introduce a topic and retain context | Let the title settle, shrink it into a label and reveal the example in the space it leaves | Is the resulting label readable and does the path stay clear of the speaker? |
| Explain a correction | Locate the relevant phrase, mark it, pause, reveal the edit | Is the cause visible before the result? Can the viewer read both states? |

These are test cases for discovery. They are not required layouts or a fixed menu of permissible designs.

### Check motion, meaning and timing alongside the existing audit

- For each important beat, identify the visual evidence, focal action and words that must remain readable. Check the first, settled and last states on the actual moving background.
- Distinguish the reading hold from visibility while elements enter or move. Review the handoff between adjacent shots at normal speed. Look for repeated entrances, alternating intensity, distracting simultaneous motion and unexplained changes of subject.
- Narration determines the cue for meaningful reveals. Music supports cuts during pauses. Sound effects reinforce visible events. Avoid automatic full-frame shakes or zooms on every beat.
- Preserve the technical audit, safety bounds, licensing, factual checks and explicit waiver reasons. Report limits if playback or audio could not be assessed.

## P1 timing decisions

An anchored sound follows its spoken word when the narration changes. Dragging it adjusts its offset. Detaching is an explicit action that preserves the current hit position. Keep the intended hit time separate from the earlier playback start that accounts for the sound file's peak.

When the music has a reliable beat, allow automatic alignment within pauses. Preserve narration, reading holds and creator-edited cuts. Show the beat grid in the Editor and allow manual adjustments.

## Review and rollout

The creator confirmed both P0 and P1, split into units. Verify each unit and continue to the next without an additional approval. The assistant inspects the opening frame and most challenging motion passage. Keep optional creator approval of style frames and present the checked draft without a new mandatory stop.

## Delivery units

1. [P0 · Find a scene recipe by intent](issues/01-scene-recipes.md)
2. [P0 · Browse recipes in the Library](issues/02-library.md)
3. [P0 · Direct and review motion](issues/03-motion-review.md)
4. [P1 · Extend the advanced timeline](issues/04-timeline.md)
5. [P1 · Give sound effects their own track](issues/05-sfx.md)
6. [P1 · Use music beats in narration gaps](issues/06-music.md)

## Related work

P1 covers the advanced timeline, separate sound effects with word anchors and music timing. Preserve project history across sessions under [ADR 0002](../../docs/adr/0002-project-owns-editor-work.md). The [Editor design](../studio-redesign/spec.md) already anticipates an advanced timeline. P2 covers optional interchange with other editing tools. Neither changes the requirement for explicit export approval.
