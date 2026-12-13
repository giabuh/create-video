# P1 · Give sound effects their own track

Status: resolved
Type: task
Blocked by: 04

Separate sound-only layers from visuals, display effects from both explicit and automatic cues, preserve the visual part of mixed layers. Keep word cues and peak compensation distinct.

## Acceptance

Test overlapping hits, repeated words, project reload, undo, voice speed changes and one audible hit per event. Preserve the sound of untouched legacy projects.

## Comments

The creator confirmed that dragging an anchored sound changes the offset from the word. Only an explicit detach action makes it independent of the word. Keep its audible hit in place when detaching.

## Answer

Added editor-only cue metadata, scene sound events, separate overlapping lanes and per-event controls. Word anchors, independent peak compensation, detaching and volume passed Python and timeline tests.

Rebuilt the playback list in memory for the four legacy projects. All 103 audio entries matched the stored file, timestamp and gain. Chrome verified 21 selectable events on the A+ rebuild using intercepted writes. Mouse drags and arrow keys retained the original word. Detaching stored the absolute hit. The legacy timeline offers an explicit preview refresh to obtain cue metadata.
