import type { EngineInterface } from 'claude-code'
import type { Rating } from './models.ts'

/**
 * A model picked for a session about to start that start_session will not take, since it accepts nothing stronger than the caller's.
 * It is left in the store, which every session on the machine shares, and the new session's own copy of the mod applies it to the
 * first prompt. The entry is found by a hash of the brief, never its text: no session id exists yet, or for a proposal
 * card not until someone clicks it.
 */
type Start = { hash: string; length: number; model: string; rating?: Rating; at: number }

const STARTS = 'starts'
// A proposal card expires after a week, so no session can still open on an older entry.
const KEEP_MS = 7 * 86_400_000

const hashOf = async (text: string): Promise<string> =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, '0')).join('')

/** The entries still worth keeping. Rejects when the store does. */
async function starts($: EngineInterface): Promise<Start[]> {
  const stored = await $.store.get(STARTS)
  return Array.isArray(stored) ? (stored as Start[]).filter(s => Date.now() - s.at < KEEP_MS) : []
}

/**
 * Leaves `pick` for the session that opens on `brief`, replacing an earlier pick for the same brief; with no pick, removes that one.
 * Returns the entry's hash. Rejects when the store does, so the caller can say the pick will not reach the session.
 * ponytail: read-then-write with no lock, as log() is, so two starts in the same few milliseconds can lose one
 */
export async function leavePick($: EngineInterface, brief: string, pick?: { model: string; rating?: Rating }): Promise<string> {
  const text = brief.trim()
  const hash = await hashOf(text)
  const list = await starts($)
  const others = list.filter(s => s.hash !== hash)
  if (pick || others.length < list.length) await $.store.set(STARTS, pick ? [...others, { hash, length: text.length, ...pick, at: Date.now() }] : others)
  return hash
}

/** Whether a pick is still waiting for its session. */
export async function isWaiting($: EngineInterface, hash: string): Promise<boolean> {
  return (await starts($)).some(s => s.hash === hash)
}

/**
 * Takes the pick left for a session's first prompt, if there is one. The app puts its own text around the brief (the background
 * before it, a notes folder after it), so the brief is looked for at the start of every line,
 * and must end where a line does: a prompt that only begins with the same words is another task.
 */
export async function takePick($: EngineInterface, prompt: string): Promise<{ model: string; rating?: Rating } | undefined> {
  const list = await starts($)
  if (!list.length) return undefined
  const lengths = [...new Set(list.map(s => s.length))]
  for (const { index } of prompt.matchAll(/^[^\S\n]*\S/gm)) {
    const rest = prompt.slice(index).trimStart()
    for (const length of lengths) {
      if (rest.length < length || !/^[^\S\n]*(?:\n|$)/.test(rest.slice(length))) continue
      const hash = await hashOf(rest.slice(0, length))
      const found = list.find(s => s.length === length && s.hash === hash)
      if (!found) continue
      await $.store.set(STARTS, list.filter(s => s !== found))
      return { model: found.model, rating: found.rating }
    }
  }
  return undefined
}
