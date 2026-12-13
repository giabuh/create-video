# Reel Studio verification · 2026-12-13

## Functional checks

- TypeScript passed for app and studio. Python passed 196 checks.
- The main app suite passed 447 checks in 74 files. The opt-in real frame capture test was skipped in that run. Rerunning its file with `REEL_TEST_CAPTURE=1` passed all 8 checks, including distinct PNGs at frames 30 and 75.
- Playwright passed all 12 app scenarios with a scratch media library and project, including a voice job using a warm raw audio cache and a real draft render. The 11 scenarios outside the voice and render job also passed after the last changes to workspace messaging and script editing.
- All 10 chat scenarios passed against local Claude and Codex test doubles. These exercise request routing, explicit approval, provider changes, reconnection, pending decisions, grouped feedback, retry handling and concurrent edits. Real model adherence to the structured response format and creative choices remains unverified.
- The production app, home API and project workspace API returned HTTP 200 on the local UI port 5317. Opening the existing approved project showed Stage 3 with nine script lines and no new assistant request. At 1556 × 936 the page width matched the viewport. The production build reports large chunks including the preview runtime.
- The scratch MP4 ran for 25.98 seconds at 1080 × 1920 and 30 fps. The TikTok checker reported zero failures and two warnings for the color transfer tag and missing optional subtitle track. The safe-area sheet for the existing smoke fixture showed a logo high in the frame, subtitles and part of the final contact information in the bottom overlay, and stickers touching the right overlay. The fixture is only for testing. No creator project was rendered.

## Retention and playback

A synthetic five-scene project with nine script lines went through 106 edits. The retained set comprised 100 ordinary restore points, one approved point and one pinned point. The oldest retained ordinary version and both protected versions were restorable. The index used 135,779 bytes, ordinary content 160,781 bytes and protected content 7,411 bytes, totaling 303,971 bytes. The 2,000,000-byte dummy MP4 was excluded. This covers the history store only. The working project, chat records and feedback images have their own storage costs.

A three-second headless Chromium playback sample on a cached preview observed the following values. Heap readings cover JavaScript after garbage collection, excluding native video memory and other processes.

| Motion | Distinct frames observed | End frame | JS heap before | JS heap after |
| --- | ---: | ---: | ---: | ---: |
| Full | 88 | 88 | 11,895,492 B | 13,293,328 B |
| Light | 88 | 88 | 11,734,836 B | 13,395,148 B |
| Off | 86 | 88 | 11,739,776 B | 13,297,364 B |

These are short local observations. Disk usage varies with the changed source files and the number of protected milestones. Playback varies with footage, composition and concurrent workloads.
