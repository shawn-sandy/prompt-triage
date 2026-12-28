---
status: in-progress
branch: claude/opus-5-6-tuning-blueprint-0febd4
type: feature
created: 2026-12-23
updated: 2026-12-23
repo: shawn-sandy/prompt-triage
issue: https://github.com/shawn-sandy/prompt-triage/issues/93
priority: Medium
artifact: 9159df2c-76b3-48af-bad0-eb50623f3eab
published: c59c8a33fbb1
---

# Blueprint: send big jobs to Opus 5.6, and keep Fable for the few that need it

**View:** [published page](https://claude.ai/artifact/Jx1z9VbUcLdNhfDDmN7nRg)

**Issue:** [#93](https://github.com/shawn-sandy/prompt-triage/issues/93)

## Objective

Someone using prompt-triage is pointed to Opus 5.6 for long jobs, attached images and blueprint writing, to Sonnet 5.6 for well-scoped building, and to Fable 5.2 only on a clear trigger. Refine writes prompts the way Opus 5.6 works best, and a model switch never undoes a safety fallback. Done when: a long-running prompt sent from an Opus session offers to keep Opus first and Fable second, and says when Fable is worth it.

## Scope

- **Long-running prompts** suggest Opus, with Fable as the second choice. The dialog says when Fable is worth it: more than a day unattended, one lead managing many agents, or Opus already fell short at higher effort.
- **Sessions already on Fable** are offered Opus for complex and long-running prompts, with staying on Fable as the other choice. Today they are never offered another model; on desktop they are asked only whether to keep Fable or open a new session.
- **Moderate prompts with an image or document attached** suggest Opus, and the dialog says why.
- **Low effort set by hand** stays low on moderate prompts.
- **Blueprint prompts** get their own rating test cases. Writing a blueprint, or building a whole one, should rate complex (Opus). Writing a small brief, or building one defined part, should rate moderate (Sonnet).
- **Docs:** the README, `CLAUDE.md` and code comments describe the 5.6 models and the new suggestions.
- **Safety fallback:** find out whether a model switch sends a blocked request back to the model that blocked it, and fix it if so.
- **Refine:** new "Quick check" and "Second pass" picks. Rewrites and hand-offs state the outcome and how it is judged, and leave the method open.

## Context

- The full reasoning and sources are in `docs/proposals/tune-for-opus-5-6.md`.
- In the decision log, all 23 long-running prompts went to Fable: 12% of decisions and 37% of the cost.
- Opus 5.6 costs the same as Opus 5.5: $4 input, $20 output and $0.20 cache reads per million tokens. Fable 5.2 is $8 and $40, with the same $0.20 cache reads. Checked in Anthropic's docs on 2026-12-23.
- Moderate prompts without an attachment still suggest Sonnet. Simple still suggests Haiku and complex still suggests Opus.
- When Claude starts a new session, the picker still offers only the current model or a cheaper one.
- Do not edit `version` in `plugin.json`; the release workflow does that.
- **The possible bug:** after a switch, the `turn.step` hook in `hooks/register.ts` sets the picked model on every main-loop request. The type declarations say the incoming model can be a fallback's. This comes from reading the code and has not been reproduced.
- **Risk: a rubric edit lowers scores.** The last one did and was reverted. Mitigation: measure first, edit only if the new cases miss, and keep the edit only if existing scores hold.
- **Risk: the refine test cannot see these changes.** `scripts/eval-refine.mjs` ignores the rewrite and uses only the default picks. Mitigation: extend it before changing any wording.
- Desktop sessions run the installed plugin, not this checkout, so the last look at the dialog is the developer's.

## Decisions

- A session on Fable is offered Opus, because Fable costs twice as much per token and should be used only on its trigger. This covers complex prompts too, since they need less than long-running ones. Mythos, which the mod ranks with Fable, is treated the same. A model the mod cannot rank is still never offered a switch.
- One chain in five phases, not parallel lanes, because most steps change `hooks/register.test.ts` or `hooks/lib/models.ts`.
- Attachments are recognised by type only. The mod never opens them, and never opens a blueprint a prompt names.
- Complex and long-running prompts keep their medium effort minimum, because low effort is a poor fit for them.
- The fallback test uses a small stand-in server on this computer with a dummy key. It returns the refusal shape from Anthropic's docs, so no harmful prompt is written and nothing is sent to Anthropic.
- "Second pass" stops after two rounds, because open-ended critique spends tokens without a limit.
- Assumed: the developer's sessions will start on Sonnet 5.6 at medium effort. Well-scoped prompts then need no model question, and the Sonnet dialogs are the ones seen most. The mod does not set this default; it is the developer's own Claude Code setting.
- Assumed: one branch, with one commit per phase, so any phase can be reverted alone. Committing, pushing and opening a PR still wait for the developer's word.

## Files

- hooks/lib/models.ts (modified): suggestions, effort minimum, dialog wording, hand-off text
- hooks/register.ts (modified): Fable as the step up, attachments, fallback fix if needed, and the rubric if needed
- hooks/lib/override.ts (modified): only if the fallback bug is confirmed
- hooks/lib/pickers.ts (modified): new Goal picks and wording
- hooks/register.test.ts (modified): regression tests
- evals/rating-prompts.json (modified): blueprint and brief cases
- evals/refine-prompts.json (modified): cases for each new pick
- scripts/eval-refine.mjs (modified): picks and checks on the rewrite
- README.md (modified): models, suggestions, picks
- CLAUDE.md (modified): references, hook time limit, eval counts
- docs/proposals/tune-for-opus-5-6.md (modified): the result of the fallback test

## Developer Handoff

### After merge

- [x] Update the installed plugin, send a long-running prompt in the desktop app, and confirm that Opus comes first and Fable second. Why you: desktop sessions run the installed copy, which only you update. Confirm: say "the desktop dialog is right".

## Steps

### Phase: routing

1. [x] Make long-running suggest Opus, with Fable as the step up, in `hooks/lib/models.ts` and `hooks/register.ts`, put the Fable trigger in the dialog, and offer Opus to a session already on Fable for complex and long-running prompts. Why: moves "For a long-running prompt, tests show Haiku and Sonnet sessions are offered Opus, then Fable". Verify: tests for Haiku, Sonnet, Opus, Fable and Mythos fail first where behaviour changes, an unknown model is still offered no switch, with and without desktop, then `claude plugin test .` passes, including the new-session picker tests.
2. [x] Suggest Opus in `hooks/register.ts` when a moderate prompt has an image or document in `e.attachments`, and say why in the dialog. Why: moves "a moderate prompt suggests Opus with an image or document". Verify: tests for image, document, audio and no attachment fail first where behaviour changes, then pass, one of them checks that the dialog names the attachment as the reason, and a simple prompt with an image is unchanged.
3. [x] Remove the moderate effort minimum from `FLOOR` in `hooks/lib/models.ts`. Why: moves "low effort survives a moderate prompt". Verify: a test shows a low-effort request stays low on moderate, and is raised to medium on complex and long-running.

### Phase: safety fallback

4. [x] Reproduce the possible bug with the mod loaded against a local stand-in server that refuses the first request, logging the incoming and sent model for each request. Run it with and without a model switch. Why: moves "The fallback test has a recorded result", since a fix without a reproduction is a guess. Verify: the log shows which model each retry was sent to in both runs, and the result is written in the proposal as confirmed, not a bug, or not reproducible, with the Claude Code version.
5. [x] If it is confirmed, end the model override in `hooks/lib/override.ts` and `hooks/register.ts` once a fallback model arrives, and clear the status line. If it is not, change no code. Why: moves "After a fallback, the retry goes to the fallback model". Verify: a regression test fails before the fix and passes after it, normal steps after a switch still use the picked model, and the step 4 run now sends the retry to the fallback model.

### Phase: blueprint ratings

6. [x] Add at least 8 cases to `evals/rating-prompts.json` for writing and building blueprints and briefs, and score the current rubric. Edit `RATER` only if they miss. Why: moves "At least 8 blueprint and brief cases are scored". Verify: `node scripts/eval-rating.mjs --runs 3` lists at least 8 new cases, each with its expected rating (writing or building a whole blueprint is complex; a small brief or one defined part is moderate). The new cases and the existing 168 are scored separately. If `RATER` is edited, each new case is right on at least 2 of 3 runs and no rating's mean on the existing cases drops by more than one; otherwise the edit is reverted.

### Phase: refine

7. [x] Extend `scripts/eval-refine.mjs` to run a case with chosen picks and to check its rewrite, then add cases to `evals/refine-prompts.json` for both new picks, for Add a check, for Minimal, and for invented steps. Why: moves "Refine cases pass", because today's script cannot see any of these changes. Verify: the 3 existing cases still pass, and the Add a check and Minimal cases run against today's wording with their scores recorded. A known-bad rewrite that invents steps, given to the checker directly, fails.
8. [x] Add the Quick check and Second pass picks and the new Add a check and Minimal wording in `hooks/lib/pickers.ts`, and change `HANDOFF` in `hooks/lib/models.ts` to ask for files, constraints, what done looks like and how to check it. Why: moves "Refine cases pass" and "A hand-off brief asks for the outcome". Verify: `node scripts/eval-refine.mjs --runs 5` passes every case, tests show each pick reaches the reviewer and is remembered, and a test on `HANDOFF` that fails first shows it asks for constraints and how to check the result, and not for steps in order.

### Phase: docs and release check

9. [x] Update `README.md`, `CLAUDE.md` and code comments for the 5.6 models, the new suggestions, the Fable trigger, the new picks and the 40-second hook limit. Why: moves "No doc or comment still gives Opus 5.5 or Sonnet 5.5 as current". Verify: a search finds each new suggestion, the Fable trigger, both new picks and the 40-second limit in the docs, every remaining `5.5` in those files is Haiku or history, and each model fact is matched to an Anthropic page.
10. [x] Run the full checks and a fresh-context review of the whole diff, and fix confirmed problems with a test for each. Why: moves "`claude plugin test .` and `claude plugin validate .` pass". Verify: both commands exit 0, and the review's findings and fixes are listed.

## Acceptance Criteria

- [x] For a long-running prompt, tests show Haiku and Sonnet sessions are offered Opus, then Fable, and an Opus session is offered Keep, then Fable.
- [x] Tests show a Fable session is offered Opus, then Keep, for complex and long-running prompts, and keeping Fable changes nothing.
- [x] Tests show a moderate prompt suggests Opus with an image or document, and Sonnet with audio or no attachment.
- [x] Tests show low effort survives a moderate prompt and is still raised to medium on complex and long-running ones.
- [x] At least 8 blueprint and brief cases are scored with `--runs 3`, and each gets its expected rating on at least 2 of the 3 runs. If the rubric is edited, no rating's mean on the existing cases drops by more than one. If a case still misses, with or without an edit, this stays open and the developer decides. Accepted by the developer on 2026-12-28 from real use, with one known miss: "Implement every phase" rated long-running, not complex, in all 3 saved runs. No rubric change.
- [x] The fallback test has a recorded result. If the bug is confirmed, then after a fallback the retry goes to the fallback model, and a test proves it.
- [x] Refine cases pass on 5 runs for Quick check, Second pass, Add a check and Minimal, including one that fails if the rewrite invents steps.
- [x] A hand-off brief asks for the outcome, the constraints and how to check it, and no longer asks for steps in order.
- [x] Each new behaviour test fails before its change, and `claude plugin test .` and `claude plugin validate .` pass after it.
- [x] No doc or comment still gives Opus 5.5 or Sonnet 5.5 as current, and every model fact matches Anthropic's docs.

## Verification

1. Run `claude --plugin-dir .` on Opus and send a long-running prompt. The dialog offers to keep Opus, then Fable, with the Fable trigger. Repeat on Sonnet: it offers Opus, then Fable. Repeat on Fable: it offers Opus, then to keep Fable.
2. Start again on Sonnet and send a moderate prompt with a screenshot. The dialog suggests Opus and says why. Without the screenshot, no model question appears, because Sonnet already fits.
3. Set low effort, send a moderate prompt, and check that the status line does not say effort was raised.
4. Refine a prompt with Quick check, then with Second pass, and read both rewrites.
5. Anyone can re-run `claude plugin test .`, `claude plugin validate .` and both eval scripts.

## Follow-ups

- About 20 long-running decisions after release, check `/triage-stats`, and ask the developer which long-running sessions kept on Opus had to be redone or moved to Fable. Reverse the Opus-first change if most still pick Fable, or if more than a few Opus sessions needed rework.
- The DevRelay skills are not changed.
