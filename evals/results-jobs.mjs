/**
 * The jobs scripts/eval-results.mjs gives each model, taken from this repository's own merged pull requests.
 * Each runs in a throwaway copy of the commit before the pull request (`gold`), or of `base`, and is checked with the tests that pull
 * request merged, which the agent never sees. `target` picks the tests that belong to the job by title, and `files` names files that must
 * exist after it. `swap` replaces one line of those tests that needs something the job does not ask for.
 * `cap` is the most one run may spend, in US dollars, and `guess` what one is expected to cost on Sonnet and on Opus.
 */
const RULES =
  '\n\nAdd or update tests in hooks/register.test.ts for what you change, and update README.md where it describes it. ' +
  'Done means `claude plugin test .` and `claude plugin validate .` both pass. Do not commit. Finish with a short summary.'

const SHARE = `Show how full a 400K auto-compact window is in the band's status row.

Problem: Claude Code now auto-compacts at 400K tokens on most 1M-context models, but the row prints only the tokens, so nothing says how near compaction is.

Changes:
1. Add hooks/lib/context.ts exporting \`COMPACT_WINDOW\` (400_000), \`compactAt400k(breakdown?)\`, true only when \`breakdown.rawMaxTokens\` is exactly 400,000 and \`breakdown.isAutoCompactEnabled\` is true (false for undefined), and \`windowShare(tokens, window)\`, the tokens as a whole rounded percent of the window, or undefined when tokens is undefined.
2. In hooks/register.ts, read the usage for the status row with \`$.session.usage({ breakdown: 'summary' })\`; the breakdown comes back as \`context.breakdown\`.
3. When compactAt400k is true and the tokens are known, add the share after the token count, exactly like this: \`100K tokens · 25% of 400K\`.
4. Any other window, auto-compaction off, no breakdown, or no tokens yet: the row stays as it is, with no percent. The Manage context button and its cutoffs do not change.`

const TOKENS = `Show context tokens in the /triage-stats report.

1. Record the context tokens at the end of each main-loop turn on the decision's log entry, as \`tokens\`, beside \`ctx\` (from \`usage.context.tokens\`). Add it to the Decision and Spend types.
2. A stored reading counts only when it is a finite number of zero or more. One that is present but is anything else (text, null, negative) is "unreadable"; an absent one is "missing".
3. In the table of average cost by effort, add two columns at the end, so its header reads \`| Rating | Effort | Sessions | Average cost | Average tokens | Sessions |\`. The last column counts the sessions with a readable token figure; with none, the two cells are \`-\` and \`0\`.
4. After the effort table and before the table of average prompts, add this block:
   The line \`Average context tokens at the end of a session's latest turn:\`, a blank line, then a table with the header \`| Rating | Choice | Sessions | Average tokens | Average tokens per prompt | Sessions |\`, one row per rating and choice that has readable entries, in the order the cost table uses. Tokens per prompt averages each session's tokens divided by its prompts, over entries whose prompts is above 0; the last column counts those, and with none the two cells are \`-\` and \`0\`.
   With no readable entry at all, the block is instead the one line \`No session has a token reading yet. Sessions rated from this version on record their tokens at the end of each turn.\`
5. Under that block, each separated by a blank line: when the table is shown and some entries are missing a reading, \`1 session had no token reading and is left out.\` or \`N sessions had no token reading and are left out.\`; and whenever some are unreadable, \`1 session had an unreadable token reading and is left out.\` or \`N sessions had an unreadable token reading and are left out.\`
6. Token figures use the status row's compact format (48.2K, 1.2M). Move that formatter, COMPACT_NUMBER, from register.ts to hooks/lib/stats.ts, export it there and use it in both places.
7. The closing line "Sessions differ in task, so this shows association, not cause." still ends the report whenever it holds any table of averages. The one-line empty message on its own does not bring it.`

const PICKER = `When Claude starts a new session, ask the person which model it should run on.

Problem: a session that Claude starts opens on a prompt Claude wrote, with nobody there to answer this mod's first-prompt model question. So ask in the session that starts it.

Add a \`tool.call\` hook in hooks/register.ts for the tool \`mcp__ccd_session__start_session\`:
1. The tool accepts only the current model or a cheaper one, so offer only the aliases that rank below the current model. When there is none, or the current model cannot be ranked, do not ask.
2. Do not ask when the call has no \`prompt\` or a blank one, already has a \`model\`, has \`context: 'fork'\`, or has \`target: 'cloud'\`. An offer's first call has only a title, so it is not asked about; its later call, with a proposal_id and a prompt, is.
3. Rate the call's prompt with the existing rate() call. A failed rating still asks, without a suggestion.
4. Ask with \`$.ui.ask\`, header \`New session\`. The options in order: \`Start it on <alias>\` for the suggested model when it is one of the cheaper ones, the existing keep label for the current model, then \`Start it on <alias>\` for the other cheaper models, strongest first. On claude-opus-5-5 with a moderate brief that is \`Start it on sonnet\`, \`Keep claude-opus-5-5\`, \`Start it on haiku\`. The question says the brief's rating and size, and the model it would run on.
5. The pick goes into the call as \`model\`. Free text under Other that names one cheaper model counts as picking it, using the existing pickedModel(). Keeping, or dismissing the dialog, passes the call on unchanged.
6. Do not write this to the decision log: that log counts this session's own model.`

const NO_PERCENT = `Drop the context percent from the status row. It is measured against the 1M window, so it stays low and misleads. The row keeps the token count, and the Manage context button and its cutoffs do not change.`

const SHARE_TESTS = /400K|compactAt400k|windowShare|shows no percent/
const TOKENS_TESTS = /triage-stats snapshot|records the context tokens/
const PICKER_TESTS = /starting a session asks|a start that names|offer's card|dismissed start question/

export const JOBS = [
  { id: 'context-share', kind: 'well-defined', gold: 'fcc4a10', target: SHARE_TESTS, cap: 3, guess: [0.6, 1.2], prompt: SHARE + RULES },
  {
    id: 'active-time',
    kind: 'well-defined',
    gold: '4b73c0c',
    target: /active time/,
    cap: 3,
    guess: [0.6, 1.2],
    prompt: `Show how long Claude has worked in this conversation on the band's status row ("Session estimate").

1. Add up \`durationMs\` from each \`turn.complete\` event of the main loop. Leave out a turn with an \`agentId\`: a subagent runs inside a main turn's own time.
2. Show the total between the prompt count and the token count, as \`3m 5s active\`. Under a minute it reads \`42s active\`, and from an hour \`1h 5m active\` (no seconds). Round down.
3. Show nothing while the total is under one second.
4. The total starts over when the conversation ends: /clear, /resume and /branch, all of which raise \`session.end\`. Keep it in memory only; it does not need to survive a reload.${RULES}`,
  },
  { id: 'stats-tokens', kind: 'well-defined', gold: 'caaa64c', target: TOKENS_TESTS, cap: 3, guess: [0.8, 1.6], prompt: TOKENS + RULES },
  { id: 'session-picker', kind: 'well-defined', gold: '59d69b5', target: PICKER_TESTS, cap: 3, guess: [0.8, 1.6], prompt: PICKER + RULES },
  {
    id: 'clear-leftovers',
    kind: 'open',
    gold: '4ba5f26',
    target: /\/clear/,
    cap: 3,
    guess: [1, 2],
    prompt: `Something is wrong after I run /clear. The new conversation still behaves as if parts of the old one were going on: I picked Keep on the new first prompt and it still ran on the model I had switched to before, and other things from before the clear seem to hang around or come back too. /resume should carry on as it does now. I don't know the cause. Find everything a /clear leaves behind, including when it lands while something is still running, and fix it.${RULES}`,
  },
  {
    id: 'blocked-loop',
    kind: 'open',
    gold: '661f393',
    target: /once a fallback model|later turn that starts on another model|subagent's model never ends/,
    // That pull request also reworded the hand-off brief; its test's import would stop the whole file loading.
    swap: ["import { HANDOFF } from './lib/models.ts'", "const HANDOFF = ''"],
    cap: 3,
    guess: [1, 2],
    prompt: `When I pick a model in this mod's dialog and a safety check later blocks one of my messages, Claude Code should carry on with its fallback model. Instead the retry seems to go straight back to the model that blocked it, and the status line still says my picked model is on. Without a pick in the dialog the fallback works. I don't know the cause. Find out why and fix it, without breaking the normal case where every step after a pick runs on the picked model.${RULES}`,
  },
  {
    id: 'split-modules',
    kind: 'long',
    gold: 'ce7343f',
    target: /keeps exporting/,
    files: ['models', 'pickers', 'decision-log', 'override', 'count', 'stats'].map(name => `hooks/lib/${name}.ts`),
    cap: 5,
    guess: [1.5, 3],
    prompt: `hooks/register.ts has grown past 1,000 lines. Split it into modules under hooks/lib/ with no change in behavior, working through it one module at a time and running the tests after each: models.ts (ratings, model ranks, labels), pickers.ts (the band's pickers and the reviewer prompt), decision-log.ts, override.ts (the model and effort override, background request retargeting), count.ts (the prompt count) and stats.ts (the /triage-stats report). hooks/register.ts keeps the register() function, the calls to the model and everything it exports today, including what scripts/ and the tests import. Import with the .ts extension, and pass \`$\` only into function declarations: the mod loader refuses it past an arrow function. Update the release workflow's path list, and CLAUDE.md where it describes the files.${RULES}`,
  },
  {
    id: 'four-item-backlog',
    kind: 'long',
    gold: '59d69b5',
    base: 'ce7343f',
    target: new RegExp([SHARE_TESTS, TOKENS_TESTS, PICKER_TESTS].map(r => r.source).join('|')),
    cap: 5,
    guess: [2.5, 4.5],
    prompt: `Work through this backlog in order, one item at a time, running the tests after each before starting the next.\n\n# Item 1\n${TOKENS}\n\n# Item 2\n${NO_PERCENT}\n\n# Item 3\n${SHARE}\n\n# Item 4\n${PICKER}${RULES}`,
  },
]
