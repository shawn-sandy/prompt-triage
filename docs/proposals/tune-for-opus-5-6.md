# Proposal: tune prompt-triage for Opus 5.6

Status: proposal only, nothing implemented. Written 2026-12-23 against `main` at e98aa9f (version
0.13.0). Baseline: `claude plugin test .` passed, 295 tests, 0 failed.

## Summary

Opus 5.6 changes two things this mod decides: which model a big job starts on, and what a good prompt
says. The changes, in order of value:

1. Suggest **Opus first for `long-running`**, with Fable as the second choice.
2. Suggest **Opus when a `moderate` prompt has an image or document attached**.
3. Teach Refine to **set how much checking the agent does**, and to **state the outcome, not the steps**.
4. Stop raising a hand-set `low` effort on `moderate` prompts.
5. Find out whether the model override **undoes a safety fallback**. This is a possible bug.
6. Update the docs that still describe the 5.5 models.
7. Tell **writing a blueprint from building one**, and give Fable a clear trigger.

`moderate` stays on Sonnet. The rating rubric changes only if change 7's test cases show it needs to.

## Sources

- **Article**: [Getting the most out of Opus 5.6](https://claude.dev/blog/getting-the-most-out-of-opus-5-6/)
  (Addy Osmani, 2026-12-21). A blog post, so its claims were checked against the docs below.
- **Docs**: [Choosing a model](https://platform.claude.com/docs/en/about-claude/models/choosing-a-model),
  [Models overview](https://platform.claude.com/docs/en/models/overview),
  [Effort](https://platform.claude.com/docs/en/build-with-claude/effort),
  [Prompting Claude Opus 5.6](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-6).
- **Decision log**: the newest 200 decisions in the store of the `--plugin-dir` copy, 2026-11-22 to
  2026-12-23. These are one person's sessions, and nearly all of them started on Opus 5.5. The costs
  are the engine's estimates at API prices, not a bill: these sessions ran on a subscription. They compare different tasks, so they show where money goes, not what a
  different model would have cost.

| Rating | Decisions | Estimated cost | Share | Average context at the last turn |
| --- | --- | --- | --- | --- |
| simple | 38 | $123.30 | 7% | 225K tokens (34 sessions) |
| moderate | 81 | $413.91 | 24% | 228K tokens (72 sessions) |
| complex | 58 | $553.58 | 32% | 270K tokens (52 sessions) |
| long-running | 23 | $630.43 | 37% | 263K tokens (20 sessions) |

The token column is how full the context was at a session's latest turn, for the sessions that recorded
it. The log does not keep the total tokens a session used, which is higher because each request sends the
context again. The token figures were read later on 2026-12-23 than the costs.

## Proposed changes

### 1. `long-running` suggests Opus, then Fable

**Today:** `long-running` suggests Fable (`hooks/lib/models.ts:4`). In the log, all 23 `long-running`
decisions switched from Opus to Fable. They are 12% of decisions and 37% of the cost.

**Why change:**

- The article keeps Fable for "managing a large team of agents, or days of unattended work". The
  mod's `long-running` means hours of work, which is a lower bar.
- The docs say most workloads start with Opus 5.6, and to move to Fable when Opus at `xhigh` or `max`
  still falls short. They list multihour autonomous coding and large-scale refactoring under Opus.
- `long-running` is the rating the mod gets wrong most: 27.7 of 40 in the last recorded three-run
  baseline (2026-11-11), with `complex` next at 32. If both suggest Opus, confusing them no longer
  changes the suggested model.

**Evidence against:** the docs also list "agent sessions that run for hours" under Fable, and the
November model guide picks Fable for major migrations. That guide predates Opus 5.6. This is why Fable
stays one click away.

**Savings are uncertain.** Fable's input and output cost twice as much per token ($8/$40 against
$4/$20), but cache reads work out the same on both, at $0.20 per million. A long session that mostly
re-reads its cache would save less than half.

**Change:** set `SUGGEST['long-running']` to `opus`. Replace `STEP_DOWN` with a step up that offers
Fable whenever the current model ranks below it. Reword `SIZE` to say when Fable is worth it. On Opus
the dialog becomes Keep Opus, Switch to fable, Open in a new session.

### 2. An attached image or document moves `moderate` to Opus

**Today:** the rater sees only the prompt's text. "Make the page match this", with a screenshot, can
rate `moderate` and suggest Sonnet.

**Why change:** drawings, screenshots, 3D and mouse work are where the article sees Opus 5.6's
clearest lead. The docs list vision-heavy workflows and computer use under Opus.

**Change:** `prompt.submit` already carries `e.attachments`, each with a `type` of `image`, `audio` or
`document`. If the rating is `moderate` and an image or document is attached, suggest Opus and say why
in the dialog. This needs no extra model call and never reads the file. `simple` is unaffected.

**Limits:** a screenshot of an error message also counts. A visual task described only in words is
missed. Covering that needs a rubric change, and the last one was reverted: it cost `moderate` 3.6
cases and `long-running` 8.7.

### 3. Refine writes prompts the way Opus 5.6 works best

**Checking.** Opus 5.6 tests more than 5.5 by default, so the article says to tell it how much you
want. Add two picks to the **Goal** picker, so the band gains no new control:

| New Goal pick | What the rewrite asks for |
| --- | --- |
| Quick check | Run the tests for what changed once, and the full suite once at the end. No benchmarks, and no re-running tests that pass. |
| Second pass | Treat the first result as a draft, have a fresh subagent critique it, then fix the worst problems. Two rounds at most. End with what is still weak or unchecked. |

**Outcome, not steps.** Extend **Add a check** to state the outcome and how it will be judged, and to
leave the method open unless the person gave one. The article credits this for Opus 5.6 finding
approaches nobody suggested.

**Scope.** Extend **Minimal** to list other work worth doing at the end, and leave it alone.

**Hand-off brief.** `HANDOFF` asks for "the files involved and the steps in order". Ask for the files,
the constraints, what done looks like and how to check it. That still saves re-reading, without fixing
the method.

**Check:** `evals/refine-prompts.json` has only 3 cases, too few to judge this. Add cases for each new
pick, plus one that fails if the rewrite invents steps.

**Baseline, 2026-12-23, today's wording, `node scripts/eval-refine.mjs --runs 5`:** the 3 existing cases 5 of 5;
Add a check 5 of 5; Minimal 0 of 5 (no rewrite lists other work); invented steps 5 of 5; Quick check and Second
pass 0 of 5, since neither pick existed.

**After the new wording:** all 8 cases 5 of 5. Three of the checker's patterns were widened on the way, for
rewrites that asked for the right thing in other words. One rewrite for Second pass came back as numbered
steps, so that pick now asks for plain sentences.

### 4. Respect a hand-set `low` effort on `moderate`

**Today:** `FLOOR` raises `moderate`, `complex` and `long-running` to at least `medium`.

**Why change:** the article suggests `low` for tasks you can check quickly, and the docs say to use it
where quality holds. Claude Code starts 5.6 models at `medium` and drops the level saved for 5.5, so a
`low` on a 5.6 model is likely to be a fresh choice.

**Change:** remove the minimum for `moderate`. Keep it for `complex` and `long-running`. The log cannot
show how often this matters, because it records effort after the mod's change.

### 5. Check whether the override undoes a safety fallback

The article says Claude Code usually switches model and carries on when a safeguard blocks a task.
After a switch in the dialog, `hooks/register.ts:785` sets the picked model on **every** main-loop
request. The type declarations say the incoming model can be "a fallback's". So the mod could send the
retry back to the model that was just blocked.

This comes from reading the code and has not been reproduced. The blueprint tests it first: log the incoming
model on each step during a simulated fallback. If it is confirmed, stop overriding once the
incoming model is a fallback, and clear the status line.

**Result, 2026-12-23: confirmed on Claude Code 2.1.357, and fixed.** A stand-in server on this computer refused
requests with `stop_reason: "refusal"` and category `cyber`, under a dummy key, with the mod loaded in `claude -p`
on a Sonnet 5.6 session. A copy of the mod logged each request and answered the dialog itself, since `-p` has
none. Claude Code first retried once on the same model, then switched.

| Run | Incoming model on the retry | Model sent | Outcome |
| --- | --- | --- | --- |
| Keep the session model | `claude-sonnet-5` | `claude-sonnet-5` | Answered |
| Switched to Opus, before the fix | `claude-opus-4-8` | `opus` (Opus 5.6) | Refused again; the turn ended in an error |
| Switched to Opus, after the fix | `claude-opus-4-8` | `claude-opus-4-8` | Answered |

`classic.PostModelSwitch` did not fire for this fallback, so the mod ends its override when a main-loop request
comes in on another model than its turn's first one did.

### 6. Update facts from the 5.5 generation

- `README.md:33`, `:141` and `:147`: these name Opus 5.5 and Sonnet 5.5. The API default for Sonnet 5.6
  is `medium`, not the `high` listed for Sonnet 5.5. Fable 5.2 stays at `high`.
- `hooks/lib/models.ts:7`: the comment cites Opus 5.5.
- `CLAUDE.md`: add the article and the Opus 5.6 prompting page to the model references.
- `CLAUDE.md`: a hook's time limit is now 40 seconds on v2.1.339 or later, not 10.

### 7. Tell writing a blueprint from building one

**Today:** the rater reads only the prompt's text and never opens the file it names, so "build this
blueprint" can get the wrong suggestion even when the plan is clear. How it rates such prompts today
has not been measured.

**Suggested split**, from the docs and from DevRelay's `implementation-blueprint` skill. It has not been
tested on real builds.

| Stage | Model and effort |
| --- | --- |
| Write a blueprint | Opus 5.6 at `medium`, or `high` for a risky one |
| Write a small brief | Sonnet 5.6 at `medium` |
| Build a well-defined part of an approved plan | Sonnet 5.6 at `medium` |
| Build a hard part, or coordinate and review the build | Opus 5.6 |
| Lead a very large build | Fable 5.2, only on the trigger below |

**Fable trigger:** the job will run unattended for more than a day, one lead has to manage many agents,
or Opus has already fallen short at higher effort. Length alone does not count. The wording of change
1's dialog uses this trigger.

**Change:** first add eval cases for writing and building briefs and blueprints, and score the current
rubric on them. Change the rubric only if they miss, and keep the change only if no rating's three-run
mean drops by more than one case.

**Result, 2026-12-23: rubric unchanged, one case still misses.** `node scripts/eval-rating.mjs --runs 3` on the
8 new cases: moderate 4 of 4 on every run; 3 of the 4 complex cases right on at least 2 runs. "Implement every
phase of docs/plans/add-offline-sync-blueprint.md, ticking each step as its check passes" rated long-running on
all 3. Two wordings were tried and reverted. One moved existing moderate cases from a mean of 42 to 36.3 of 44.
The other moved existing long-running cases from 40 to 37.7 of 40 and rated a one-step build complex.
Complex and long-running both suggest Opus now, so the miss changes only whether Fable is offered second.

## What stays the same

- **`moderate` suggests Sonnet.** The article starts common features and bug fixes on Opus 5.6 at
  `medium`, but the docs still list bug fixes and well-scoped coding under Sonnet 5.6, at half the
  price. In the log, 59 of the 81 `moderate` decisions switched to Sonnet.
- **The rating rubric, for changes 1 and 2.** They get the benefit in code. Only change 7 may edit it, and
  only on eval evidence.
- **No standing instructions in every session.** The article's testing and scope rules belong in a
  person's own `CLAUDE.md`. The mod should add text only to a prompt someone chose to refine.
- **No API settings.** Claude Code already handles token limits, caching and compaction.

## Order of work

The work is one branch with one commit per phase, as the blueprint sets out.

| Phase | Changes | How it is proven |
| --- | --- | --- |
| Routing | 1, 2, 4 | New failing tests first, for the options on each current model, for attachments, and for `low` surviving on `moderate`. Then the full suite. |
| Safety fallback | 5 | The incoming model observed on a step after a fallback. |
| Blueprint ratings | 7 | New rating cases scored with `--runs 3` before and after any rubric edit. |
| Refine | 3 | New refine eval cases, compared before and after with `--runs 5`. |
| Docs and release check | 6 | Each model fact matched to an Anthropic page, then the full suite and a review. |

After release, run `/triage-stats since <release date>` once there are about 20 new `long-running`
decisions. If most people still pick Fable, or sessions kept on Opus need rework, reverse change 1.

## Decisions

- **`long-running` leads with Opus, with Fable second.** Decided 2026-12-23. Change 1 goes ahead as
  written, with the check after release described above.
- **The blueprint split and the Fable trigger are in the proposal.** Agreed 2026-12-23.
- **The fallback test (change 5) is built as part of the blueprint**, not as a separate spike. Agreed 2026-12-23.
- **A session already on Fable is offered Opus** for complex and long-running prompts, with staying on
  Fable as the other choice. Decided 2026-12-23.
