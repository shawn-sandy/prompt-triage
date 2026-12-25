---
status: completed
created: 2026-12-24
updated: 2026-12-24
repo: shawn-sandy/prompt-triage
priority: High
difficulty: High
issue: https://github.com/shawn-sandy/prompt-triage/issues/105
---

# Implementation brief: set the model ratings from real results, and nudge people to the newest version

**Issue:** [#105](https://github.com/shawn-sandy/prompt-triage/issues/105)

**Goal:** Prompt Triage sends well-defined jobs to Opus that Sonnet 5.6 may do just as well. Set the line between them from measured results on real prompts, so the first suggestion is right, and tell people when a newer version of their model is out.

**Scope:**
- **Real prompts in the eval.** Score the rating on at least 20 real first prompts from the developer's sessions, including the long briefs one session writes to start another. Today's 188 cases stop at about 560 characters. Each has an expected rating the developer agreed to. They stay in a private file outside this repository, and the eval script reads it from a path given when it runs.
- **A results eval.** A script runs the same job on Sonnet 5.6 and Opus 5.6 in throwaway copies of a repository, then records whether the job's own checks passed, a blind quality score, cost and time. Start with 8 jobs: 4 well-defined builds, 2 open problems and 2 long ones.
- **Ratings set from the results.** Change the rating rules so a job goes to Opus only where the results, or its length, support it. Long-running jobs keep going to Opus 5.6, with Fable for its few cases.
- **Version nudge.** When a session runs an older version than the newest in its family, such as Opus 5.5, the dialog recommends the newest one and says why. It asks once per session, and keeping the current model is always a choice.
- **A repeatable check.** Document how to rerun both evals when a new model comes out, and keep the newest versions in one place in the code.

**Constraints:**
- Build on what merged in 0.14.0 to 0.15.1; do not undo the Fable rule, the attachment rule or the safety fallback.
- No real prompt enters this public repository or its history, not even cleaned, quoted or closely paraphrased. Only scores are published: totals and percentages per rating and per model. Tests use invented prompts. (Changed by the developer on 2026-12-24; before that, cleaned prompts were to be added.)
- The results eval makes paid calls. The limit is $25 in all. It prints an estimate first, stops before the limit, and never runs in CI or by itself.
- To fit the limit, each job runs once on each model, the 4 well-defined builds first. Money left goes to a second run of the jobs where the two models came out close. One run can mislead, so the report says how sure each result is.
- Where the results are unclear, the rating stays as it is.
- The rating still adds no noticeable wait to the first prompt.
- A model the plugin does not recognise gets no version nudge.
- Not included: switching models without asking, and choosing models from other companies.
- Assumed: a session another session starts is rated by the same rules as one the developer starts.

**Developer handoff:**

Before starting:

- [x] Set the most the results eval may spend: $25.

Before merging:

- [x] Agree the expected rating for each real prompt. Agreed for all 31 (2026-12-24).

**Acceptance criteria:**
- [x] The current rules are scored on the new real prompts before any change, and the score is recorded, including the two briefs from 2026-12-24 that were rated complex.
  - Evidence: `evals/results/report.md`, 11 of 31 (35%) over 3 runs; `rating-before-188.txt`, 166.7 of 188.
- [x] The results eval stays within $25 and finishes at least the 4 well-defined builds on both models. Its report names any job that did not run, and shows checks passed, quality, cost and time for each one that did, with the raw results saved privately.
  - Evidence: `evals/results/report.md`. $23.45 of $25, with $3 of it an allowance for other evals. All 4 well-defined builds ran on both models; `four-item-backlog` did not run, and the report says so. The raw runs are kept privately.
- [x] With the new rules, at least 90% of the real prompts get their agreed rating over 3 runs, no well-defined brief goes to Opus on most runs, and no rating on the existing 188 cases drops by more than one on average.
  - Evidence: `evals/results/report.md`. The real prompts reach 90% (28 of 31 in each run), no moderate one is rated higher on most runs, and no rating on the 188 cases dropped.
- [x] Tests that fail first show an older Opus or Sonnet session is offered the newest version once, while a session on the newest version, or on an unknown model, is not.
  - Evidence: 19 of these tests failed before the change and pass now, in `hooks/register.test.ts`. Accepting the newest version and then using `/clear` offers it again, since the session is back on the older one.
- [x] Live in the desktop app, using the released 0.17.0: a session started with a detailed brief on Sonnet 5.6 gets no Opus suggestion, and one with a long migration does.
  - Seen in the desktop app on 2026-12-24 with the installed 0.17.0, all sessions started by another session on Sonnet 5.6: a long migration was rated long-running and offered Opus; a step-by-step brief for a small edit was rated simple and stayed on Sonnet 5.6. A detailed build brief was rated moderate, stayed on Sonnet 5.6 and got no question. Seen earlier in the real terminal app with this branch: the migration on Sonnet 5.6 was offered Opus, the detailed brief got no question, and Opus 5.5 was offered Opus 5.6 as the newest.
- [x] `claude plugin test .` and `claude plugin validate .` pass, and no commit in the pull request contains wording from a real prompt.
  - Evidence: 393 tests pass and validation passes with warnings. A search of every commit's files and message for each real prompt's distinctive phrases finds none, and the same search does find them in the old local commits.

**Delivery:** One pull request with both eval reports and the before and after scores. Merging and updating the installed plugin each need a separate yes.

**Approval:** Approved by the developer on 2026-12-24.
