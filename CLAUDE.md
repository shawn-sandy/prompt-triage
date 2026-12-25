# prompt-triage

A Claude Code mod. [README.md](README.md) describes what it does. The entry point is
`hooks/register.ts`; `hooks/lib/` holds the modules it imports. Import them with the `.ts` extension, and pass `$`
only into function declarations (the mod loader refuses it past an arrow function).

## Mods reference

Official reference: https://code.claude.com/docs/en/plugins/mods/reference
Interface reference: https://code.claude.com/docs/en/plugins/mods/interface

Read the official reference, or the TypeScript declarations Claude Code writes for the installed version, before
using any event or `$` method that `hooks/register.ts` does not already use. The page says the
declarations are the complete reference and win over the docs when the two disagree. They are in
`.claude-plugin/types/`, which `tsconfig.json` extends. The folder is gitignored and written only
by an interactive session, so a fresh clone, a new worktree and CI have none.

Read the interface reference before changing a UI render hook or any `$.ui` call.

The official reference was read on 2026-11-08. It covers the CLI and Desktop app as of v2.1.290 and the VS Code
extension as of v2.1.299. The hook time limits below were read on
2026-12-23. Version-gated entries say "requires v2.1.xxx" on the official reference.

### Events worth knowing (confirmed on the official reference)

- `session.start`: once per loaded mod, before the first prompt, and again after a reload of that
  mod. Not after `/clear`, `/resume` or `/branch`.
- `session.end`: the session ends, or `/clear`, `/resume` or `/branch` runs. `e.reason` says
  which. All `session.end` hooks together get about 1.5 seconds.
- `session.measure`: after each turn, and when a plan limit's percent used changes.
- `turn.complete`: a hook may return `{ text }` to show a line under the answer.
- `turn.step`: an async generator hook. May change `model` and `effort`.
- `agent.spawn`: may change the model of a subagent that is starting. Fires again for a resumed
  subagent, with `e.resume` set (requires v2.1.299).

### Calls worth knowing (confirmed on the official reference)

- `$.session.usage()` returns `{ startedAt, context: { tokens, window, percent }, rateLimits:
  [{ kind, percentUsed, resetsAt }], cost }`.
- `$.store` is a key-value store that every session on the machine shares, 4 MiB of JSON in
  total. It is not per session. Keep data that several sessions change here.
- `$.state` is reactive state. It needs `types/index.d.ts` declaring its values, and a `types`
  field in `plugin.json` on releases before v2.1.299.
- `$.model` has `complete`, `fork` and `classify`. `complete` defaults to `maxTokens` 1024.
- `$.telemetry`: a record is sent only when Claude Code or a built-in mod makes the call, so a
  mod people install cannot use it to report anything. Its hooks need the filter
  `{ to: 'collector' }` or `claude plugin validate` fails.

### Limits worth knowing (confirmed on the official reference)

A hook gets 40 seconds per event on v2.1.339 or later and 10 on earlier releases (50 ms for
`prompt.edit`), not counting time inside `next` or a mods API call other than `$.clock.sleep`. A
`.catch` handler gets 15 seconds on v2.1.339 or later and 1 on earlier ones. `$.ui.toast` shows
for 4 seconds. One `claude plugin test` test gets 5 seconds.

### Not confirmed by the official reference

A third-party guide claimed these. Check the generated declarations before relying on any:

- That `$.state` survives a hot reload of the mod.
- That `cost` includes the mod's own `$.model.complete` calls.
- Which `rateLimits[].kind` values exist, and whether the list is ever empty.
- What happens when two mods call `$.ui.status`.
- What `$.model.classify` takes and returns. The page lists only its name.

## Model and cost references

Anthropic's docs for the choices this mod makes about models and effort. Read the matching page
before changing a rating, a model suggestion or an effort minimum.

- [Models overview](https://platform.claude.com/docs/en/models/overview): the current lineup,
  model IDs, default effort for each model, context windows and pricing.
- [Prompting Claude Opus 5.6](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-6):
  how to write a prompt for the model the mod suggests for big jobs.
- [Getting the most out of Opus 5.6](https://claude.dev/blog/getting-the-most-out-of-opus-5-6/)
  (Addy Osmani, claude.dev blog, 2026-12-21): when to stay on Opus 5.6 and when to use Fable 5.2,
  and stating outcomes and checks, which the Goal picks follow. A blog post, not docs.
- [Choosing a model](https://platform.claude.com/docs/en/about-claude/models/choosing-a-model):
  the criteria, two ways to pick a starting model, and why tuning effort is often a better
  lever than switching models.
- [Steering thinking](https://platform.claude.com/docs/en/build-with-claude/thinking-steering-and-cost):
  how effort levels, prompt guidance and per-message steering control how often and how deeply
  Claude thinks, and what that costs.
- [Which Claude model should you build with?](https://claude.dev/blog/which-claude-model-should-you-build-with/)
  (Addy Osmani, claude.dev blog, 2026-11-09): a starting model and effort per task type, the
  escalation order (self-verification, then one effort level, then the next model up at a lower
  effort), the cache cost of switching models mid-conversation, putting subagents on smaller
  models, and default effort per model in Claude Code versus the API. A blog post, not docs:
  check its numbers against the models overview before quoting them.

## Commands

```bash
claude --plugin-dir .          # load the mod from this folder; reloads on save
claude plugin validate .       # CI runs this form; --strict is stricter
claude plugin test .           # runs hooks/register.test.ts
node scripts/eval-rating.mjs   # scores the rating rubric; --baseline scores bare labels
node scripts/eval-rating.mjs --runs 3   # the mean of 3 runs; one run varies by a few cases
node scripts/eval-rating.mjs --file <path> --runs 3   # your own prompts, kept outside this public repo. Only prompts over 600 characters test BRIEF_RATER
node scripts/eval-results.mjs  # prints a cost estimate; --run and --judge are PAID, --self-check and --report are not
node scripts/eval-refine.mjs   # scores the refine reviewer's questions and pick rewrites; --runs N, --self-check
node scripts/check-child-model.mjs <session-id> sonnet   # a started session ran on the model it was given; see the verify skill
```

The eval makes 188 `claude -p --model sonnet` calls per run, about $0.25. On haiku, one run of the unchanged rubric
scored `complex` anywhere from 31/50 to 36/50, so compare rubric changes on the mean of several
runs. It needs Node 24, a signed-in `claude` and
network access to api.anthropic.com; in a sandbox, a timeout means that host is blocked. Scores recorded
before the eval got its own folder (2026-12-23) may be skewed by this file, so do not compare with those. It
imports `raterFor` and `ratingFor` from `hooks/register.ts`, so both must stay exported.
Never commit a real prompt, even cleaned, or anything that quotes one: this repository is public. Publish scores only, and use invented prompts in tests.
`eval-results.mjs` gives the same jobs to Sonnet and Opus and never runs unless asked; ask the person before any paid run. When a new
model comes out, follow the README's "Evaluating the ratings against real prompts and results" and update `NEWEST` in `hooks/lib/models.ts`.
`eval-refine.mjs` makes one call per case per run and imports `reviewer` from `hooks/lib/pickers.ts`;
`--self-check` runs only the known-bad replies, with no model call.

`/reload-plugins` reloads plugins from the prompt.

Without `--plugin-dir`, a plain `claude` or desktop session runs the installed copy of the
mod, not this checkout or a worktree. Its folder is the `installPath` for `prompt-triage` in
`~/.claude/plugins/installed_plugins.json`, at the commit it was installed or last updated
from; the older version folders beside it are not loaded. So edits in a worktree do not show
in those sessions. `claude --plugin-dir <worktree>` checks `$.ui` output in the terminal only.
For anything you cannot see there, including desktop-only UI, say visual verification is still
pending rather than reporting the change as checked.

## CI and releases

`check.yml` runs `claude plugin validate .` and `claude plugin test .` on every pull request,
with Claude Code pinned to 2.1.319, past every version gate on the page. There is no typecheck
step.

Do not edit `version` in `.claude-plugin/plugin.json`. The `bump-version` workflow does it when
a push to main changes `hooks/register.ts`, `hooks/lib/`, `hooks/hooks.json` or the workflow file. It opens a
pull request for the bump, and `release-version` tags and publishes the release when that pull
request merges. It reads
the subject of every commit since the current version's release tag, or since the push's
previous head when that tag is missing, not only the commits just pushed. If any of them starts
`feat:` or `feat(scope):`, the bump is minor; otherwise it is a patch. Changes that touch none
of those paths do not release, but their subjects still count toward the next bump.

When asked whether a version is released, check three things and report each one: the `version` in `.claude-plugin/plugin.json` on main, the `<plugin>--vX.Y.Z` tag on that bump commit, and the published GitHub release for that tag. A version counts as released only when all three agree. If any one is missing or differs, say which one and do not call it released.

## Files

`assets/` holds the source icon files. The root `icon.png`, which `plugin.json` points at, is a
byte-identical copy of `assets/icon.png`.
