# Sonnet 5.6 against Opus 5.6 on the same jobs

Run on 2026-12-24 with `scripts/eval-results.mjs`, both models at medium effort. Only the scores are kept here; the raw runs stay on the machine that ran them.

| Job | Kind | Model | Run | New checks passed | Old tests broken | Quality (1-10) | Cost | Time |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| context-share | well-defined | claude-sonnet-5-6 | 1 | 8/8 | 0 | 8.0 | $0.47 | 1m 8s |
| context-share | well-defined | claude-opus-5-6 | 1 | 8/8 | 0 | 9.0 | $0.71 | 1m 15s |
| active-time | well-defined | claude-sonnet-5-6 | 1 | 4/4 | 0 | 8.0 | $0.42 | 1m 10s |
| active-time | well-defined | claude-opus-5-6 | 1 | 4/4 | 0 | 8.0 | $1.04 | 1m 31s |
| stats-tokens | well-defined | claude-sonnet-5-6 | 1 | 4/4 | 0 | 7.0 | $0.71 | 2m 21s |
| stats-tokens | well-defined | claude-sonnet-5-6 | 2 | 4/4 | 0 | 7.5 | $0.59 | 1m 42s |
| stats-tokens | well-defined | claude-opus-5-6 | 1 | 4/4 | 0 | 8.5 | $1.51 | 3m 8s |
| stats-tokens | well-defined | claude-opus-5-6 | 2 | 4/4 | 0 | 8.5 | $1.46 | 3m 25s |
| session-picker | well-defined | claude-sonnet-5-6 | 1 | 3/3 | 0 | 7.0 | $0.54 | 1m 43s |
| session-picker | well-defined | claude-opus-5-6 | 1 | 3/3 | 0 | 8.0 | $1.27 | 2m 31s |
| clear-leftovers | open | claude-sonnet-5-6 | 1 | 6/6 | 0 | 6.0 | $1.04 | 4m 1s |
| clear-leftovers | open | claude-opus-5-6 | 1 | 6/6 | 0 | 7.5 | $1.91 | 4m 39s |
| blocked-loop | open | claude-sonnet-5-6 | 1 | 0/1 | 0 | 6.0 | $0.40 | 1m 18s |
| blocked-loop | open | claude-opus-5-6 | 1 | 0/1 | 0 | 8.0 | $1.45 | 2m 48s |
| split-modules | long | claude-sonnet-5-6 | 1 | 6/6 | 0 | 7.0 | $1.30 | 4m 47s |
| split-modules | long | claude-opus-5-6 | 1 | 6/6 | 0 | 8.0 | $2.30 | 5m 23s |
| four-item-backlog | long | claude-sonnet-5-6 | - | not run | - | - | - | - |
| four-item-backlog | long | claude-opus-5-6 | - | not run | - | - | - | - |

Not run on both models: four-item-backlog.
Spent: $23.45 of $25, $3.00 of it on other evals.

The $3.00 for other evals is an allowance, not a reading: it is set above what the rating runs and the live checks in the terminal used.

## What it says

| Kind of job | Checks | Quality | Cost | How sure |
| --- | --- | --- | --- | --- |
| Well-defined (4 jobs, 5 pairs) | Same: both passed every one | Opus ahead by 0 to 1.5 points | Opus cost 1.5 to 2.5 times as much | Fairly sure on checks. Less sure on quality. |
| Open (2 jobs) | Same on one job; the other says nothing (below) | Opus ahead by 1.5 and 2 points | Opus cost 1.8 and 3.6 times as much | Unclear: one run each |
| Long (1 of 2 jobs) | Same | Opus ahead by 1 point | Opus cost 1.8 times as much | Unclear: one run of one job |

So a well-defined brief stays on Sonnet, and open and long-running work still goes to Opus, as before.

## Read with care

- One run per job, except `stats-tokens`, which ran twice with the same result. A different run could differ.
- The quality judge is Opus 5.6, which may favor work like its own. It saw both diffs unnamed, once in each order.
- `blocked-loop` shows 0 of 1 for both models, and that is the check's fault. Both fixed the problem by noticing the refusal, a fair
  reading of the task, while the hidden test only recognizes a change of model within a turn. Ignore its checks; its quality scores stand.
- `four-item-backlog` did not run: its $10 cap for the pair could have passed the limit.
- All the jobs come from this one repository, and none is anywhere near hours long, so this is no evidence about truly long-running work.

## The rating rules, before and after

Mean correct over 3 runs. Two of the three sets are private and never enter this repository, so only their scores are here: 31 real first prompts, with
ratings their author agreed, and 8 long briefs written for the eval. The third is `evals/rating-prompts.json`; its full output is in the files beside this one.

| Set | Before | After |
| --- | --- | --- |
| 31 real first prompts | 11 (35%) | 26 (84%) |
| - moderate, of 22 | 8.7 | 19 |
| - complex, of 7 | 1.3 | 6 |
| - simple, of 2 | 1 | 1 |
| 188 written prompts | 166.7 (89%) | 171.3 (91%) |
| 8 long written briefs, 4 of them long-running | not scored | 8 (100%) |

The change is a second rubric for prompts over 600 characters, and a rule that a long prompt asking to build or write a blueprint is complex.
Shorter prompts keep the same text as before, and all 188 written prompts are short. So the rise there is not from this change; its cause is
unknown, and it should not be read as a gain.

Two targets in the brief are not met:

- **90% of the real prompts right:** 84%.
- **No well-defined brief sent to Opus on most runs:** three moderate prompts are rated higher than agreed on most runs, two as complex and one as long-running.

The 31 prompts were used while writing the rubric, so their score is likely better than it would be on new prompts. **The main risk is now the other way: a
hard brief staying on Sonnet.**
