import type { ModelEffort } from 'claude-code'

// Each rating and the model alias it suggests.
export const SUGGEST = { simple: 'haiku', moderate: 'sonnet', complex: 'opus', 'long-running': 'opus' } as const
export type Rating = keyof typeof SUGGEST
// The least effort each rating runs at; simple and moderate leave the session's own. Medium is at or below the defaults
// (Opus 5.6 medium per the models overview; Fable 5.2 medium in Claude Code per the model-selection post), so the minimum
// only catches effort the person lowered by hand.
export const FLOOR: Record<Rating, ModelEffort | undefined> = { simple: undefined, moderate: undefined, complex: 'medium', 'long-running': 'medium' }
export const LEVELS: readonly ModelEffort[] = ['low', 'medium', 'high', 'xhigh', 'max']
// The two ratings that want a strong model. A model above the suggestion (Fable, Mythos) costs twice as much, so they are offered it too.
export const STRONG: readonly Rating[] = ['complex', 'long-running']
// The stronger model offered second, after the suggestion, since Fable is worth it only on its trigger.
export const STEP_UP: Partial<Record<Rating, string>> = { 'long-running': 'fable' }
/** When Fable is worth its price, said in a complex or long-running dialog that has Fable among its choices. */
export const FABLE_TRIGGER =
  'Fable is worth it only for more than a day unattended, one lead managing many agents, or a job opus already fell short on at higher effort.'

export const ALIASES = ['haiku', 'sonnet', 'opus', 'fable'] as const
// Model families by strength; Mythos ranks with Fable.
export const RANK: Record<string, number> = { haiku: 0, sonnet: 1, opus: 2, fable: 3, mythos: 3 }
/** The model's rank, or undefined for a name that holds no known family, such as "Default (recommended)". */
export const rank = (model: string) => Object.entries(RANK).find(([family]) => model.toLowerCase().includes(family))?.[1]
/** The model's family, a RANK key, or undefined; unlike rank() it tells apart families that share a tier (Fable and Mythos). */
export const familyOf = (model: string) => Object.keys(RANK).find(family => model.toLowerCase().includes(family))
/**
 * The newest version of each family, by full id: the one place to change when a model comes out. Full ids, since an alias such as
 * `opus` can stand for an older version, depending on the provider and the Claude Code release.
 */
export const NEWEST: Record<string, string> = {
  haiku: 'claude-haiku-5-5',
  sonnet: 'claude-sonnet-5-6',
  opus: 'claude-opus-5-6',
  fable: 'claude-fable-5-2',
}
// Anthropic's own ids only. A cloud provider's id (us.anthropic.…, …@date) has its own form, which the newest id would not match.
const VERSIONED = /^claude-(haiku|sonnet|opus|fable)-(\d{1,2})(?:-(\d{1,2}))?(?:-\d{8})?(\[1m\])?$/
/** The newest version of the model's family when `model` is an older one, keeping a [1m] window; undefined for the newest or an unrecognised name. */
export function newerThan(model: string): string | undefined {
  const [, family, major, minor, window] = model.match(VERSIONED) ?? []
  const newest = family && NEWEST[family]
  const [, , top, sub] = (newest && newest.match(VERSIONED)) || []
  if (!top) return undefined
  const behind = Number(major) - Number(top) || Number(minor ?? 0) - Number(sub ?? 0)
  return behind < 0 ? `${newest}${window ?? ''}` : undefined
}
/** A tier gap in words, for the dialog; RANK spans 0 to 3, so a gap never passes three. */
export const COUNT = ['zero', 'one', 'two', 'three']

/** What each rating says it would take, said in the dialog beside the rating so the suggestion is read with its reason. */
export const SIZE: Record<Rating, string> = {
  simple: 'haiku or low effort would do',
  moderate: 'a sonnet-sized task',
  complex: 'an opus-sized task, and opus at medium effort is the recommended default for one',
  'long-running': 'a long job, and opus is the default for one',
}
/** The dialog's keep option names the model it keeps, so the choice reads without translating "current". */
export const keep = (model: string) => `Keep ${model}`
/** The switch option's label; opus says its effort, since the mod holds a medium floor for it and keeps any higher level the session has. */
export const switchTo = (alias: string) => `Switch to ${alias}${alias === 'opus' ? ' (medium effort or higher)' : ''}`
export const LOW_EFFORT = 'Keep model, effort low'
export const NEW_SESSION = 'Open in a new session'
export const REFINE = 'Refine prompt'
// "offer", not "user_asked": this reaches Claude as hook context, not the person's words, so auto mode's classifier blocks a
// start it cannot trace to them. An offer shows a card the person clicks, which it allows.
export const HANDOFF =
  'The user chose to run this task in a new session. Start one with the start_session tool ' +
  '(initiation "offer", context "fresh"), using the prompt above as its brief plus a short written plan of the task ' +
  '(the files involved, the constraints, what done looks like and how to check it), so the new session starts informed and does not ' +
  'redo your reading. Do not do the task here.'

/**
 * One logged decision: the rating, the main-loop model before and after, and the option chosen. `id` is random, not the session id (which names the
 * transcript file); the session's run log holds both, so /triage-stats session can match them, and it lets a later turn find the entry. `cost` is US dollars spent since the decision,
 * `prompts` the prompts sent since it, `ctx` the context window's percent used at the latest turn's end, and `effort` the effort level
 * the latest main-loop request ran at. `at` is the UTC date (YYYY-MM-DD) the decision was logged, so /triage-stats can split a tally at a release.
 */
export type Decision = {
  rating: Rating
  from: string
  to: string
  chose: string
  id?: string
  cost?: number
  prompts?: number
  /** Transcript turns since the decision, slash commands' records included, as entries logged before `prompts` hold. Not tallied. */
  turns?: number
  ctx?: number
  /** Context tokens at the latest turn's end: a fill level, not a running total. */
  tokens?: number
  effort?: ModelEffort
  at?: string
  /** When it was logged, as a full ISO timestamp, so /triage-stats today can compare the person's own day. */
  ts?: string
}
/** The figures a turn records on a decision's entry. */
export type Spend = Pick<Decision, 'cost' | 'prompts' | 'ctx' | 'tokens' | 'effort'>
/**
 * The entry this session last logged, with the session's cost and turn count when it did, so a turn can record what followed.
 * `sent` holds what was last written to the entry; `turns0` is the session's prompt count when it was logged, absent when it could not be read.
 */
export type Tracked = { id: string; base: number; turns0?: number; sent: Spend }

/**
 * The answer as the log records it: an offered label as is, and free text under "Other" as `other`, with the model alias it named
 * when it named one. The text itself is never stored: it can carry anything the person typed. The keep label is matched exactly,
 * since a model name can hold spaces ("Default (recommended)") and typed text such as "Keep opus" switches to opus.
 */
export function chosen(answer: string, current: string): string {
  // The log keeps the label without its effort note, so entries from before the note still read the same.
  if (answer === switchTo('opus')) return 'Switch to opus'
  if ([LOW_EFFORT, NEW_SESSION, REFINE, keep(current)].includes(answer) || /^Switch to (?:haiku|sonnet|opus|fable)$/.test(answer) || answer === switchTo(newerThan(current) ?? '')) return answer
  const picked = pickedModel(answer)
  return picked ? `other: ${picked}` : 'other'
}

/** The model alias an answer names, or undefined: the label chosen, or free text under "Other" such as "use sonnet". */
export function pickedModel(answer: string | undefined): string | undefined {
  // Text naming two models ("not haiku, use opus") is ambiguous, so it switches nothing.
  const said = answer?.toLowerCase() ?? ''
  const named = ALIASES.filter(alias => said.includes(alias))
  // ponytail: any no-word switches nothing, so "no, use opus" is missed too; /model covers that, and a wrong switch is worse
  const turnedDown = /\b(?:no|not|don't|dont|never|avoid|without)\b/.test(said)
  return named.length === 1 && !turnedDown ? named[0] : undefined
}

/** The store key under which the mod logs each model and effort decision, and how many entries it keeps. */
export const LOG = 'decisions'
// ponytail: ~100 bytes an entry, so 200 is ~20 KiB of the store's 4 MiB; raise it once /triage-stats wants a longer history
export const LOG_CAP = 200
