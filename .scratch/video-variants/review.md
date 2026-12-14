# Video variants review

Reviewed changes from main at d13aed9 through fa367d7 and 192d4a0. The findings describe the initial review. Each entry includes the follow-up.

## Standards

1. High. GLOSSARY.md requires separate publication records per export. Deleting a local render in publish.ts freed a number that versions.ts could reuse. A durable filename reservation now preserves numbers for both Studio and the command line. A regression test deletes the local file and checks the next number.
2. High. AGENTS.md rule 1 requires confirmed advertising facts. The quick copy in server/variants.ts used a Page number directly. The override now requires a matching confirmed fact. Tests cover both outcomes.
3. Judgment call. Variants.tsx duplicated the pending Page filter. Both places now use the same selector.
4. Judgment call. VariantBatch.tsx repeated action switches. Button labels now live in the action definitions. The operations retain distinct checks for script approval, edits and export.

## Spec

1. High. “Publications tied to a specific export” (line 108). The version number reservation prevents a replacement export receiving old links.
2. High. “Ask which variant to edit before changing content” (line 134). An ambiguous edit opens a target picker. The source selection dialog identifies the working draft and checks its revision.
3. High. “Prepare directions in parallel” (line 85). A pending question previously blocked every request. A batch now uses the project conversation and up to one linked branch. The browser test observes two independent live providers using fake CLIs. Additional work queues in those sessions.
4. Medium. “Pending decisions, production progress” (line 53). An older MP4 hid new review decisions. Overview now shows workflow state separately from the latest export.
5. Medium. “Presents the differences alongside the source” (line 75). Overview now exposes the source hook, proposal premise, rationale and visual notes when present. It highlights exact repeated openings and music. Semantic comparisons remain part of assistant review.
6. Low. “Assign an existing variant or create another one” (line 53). The toolbar now exposes both actions when Pages are available.

Automated checks use disposable brands, projects and controlled assistant responses. The production project was opened read-only for visual verification. Actual Facebook publishing and a new production export were outside the test.

Standards had four findings, with misattributed publication history and unconfirmed contacts the highest risks. Spec had six findings, with export identity, ambiguous targeting and blocked parallel work the highest risks.
