# Script review (before the owner sees a script)

The active assistant reviews once using `projects/<slug>/script.json`, the
playbook for its kind (`docs/style/playbooks/<kind>.md`), `brands/<brand>/taste.md` and the output of
`python3 tools/script.py check projects/<slug>`. The tool already measures structure, lengths and facts. Judge what it cannot:

1. **Continuity.** Does each sentence continue or answer the one before it? Quote every pair that jumps.
2. **Voice.** Everyday spoken Vietnamese for the audience in the brief. Flag written-style or slogan sentences.
3. **Hook.** Does it name a concrete situation this audience has lived? Flag generic openings.
4. **One idea.** State the video's main idea in one sentence. If you cannot, say so.
5. **By kind.**
   - ad: one promise; no guarantee wording; the closing action is a single step.
   - intro: answers for whom, what, how the class runs, what you can do afterwards, practical details.
   - knowledge: advice is labelled `advice`; every factual sentence has a linked claim whose text says no more than its quote; the recap restates the idea.
6. **Picture.** Do `throughline` and the per-beat `visual` ideas form one continuous picture, or unrelated cuts?
7. **Warnings.** For each warning of the check, say whether bending the rule is justified here.
8. **Owner's taste.** Does anything repeat a pattern the owner rejected in `taste.md` or the playbook's "Learned rules"?

Apply concrete fixes together. On revision check the changed beats and their connections. Surface only unresolved decisions and warnings to the owner.

After applying the findings the author runs `python3 tools/script.py reviewed projects/<slug> --by <reviewer> --fixed <n>`
and then `submit`. `submit` refuses when no review is recorded for the current content.
