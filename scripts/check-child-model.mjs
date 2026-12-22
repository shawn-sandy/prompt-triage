#!/usr/bin/env node
/**
 * Checks that a session Claude started with start_session runs on the model it was given, by reading which model wrote each
 * of its replies in its transcript. `claude plugin test` covers the mod putting `model` into the start_session call; this
 * covers the other half, the desktop app handing that model to the new session, which no test harness can reach.
 *
 *   node scripts/check-child-model.mjs <claude-session-id> <haiku|sonnet|opus|fable>
 *
 * The id is the new session's Claude Code session id (the transcript file's name), not its `local_` app id: get_session does
 * not show it, but the note the app sends when the new session ends a turn names it.
 * Passes (exit 0) when the session has at least one main-loop reply and every one came from the named family. Exit 1 on a
 * mismatch, or when it has no main-loop replies yet (placeholder entries such as "<synthetic>" do not count). Exit 2 on bad arguments or a transcript that cannot be found or read.
 * ponytail: main-loop replies only; a subagent inside the new session may run on another model by design
 */
import { readdir, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

const FAMILIES = ['haiku', 'sonnet', 'opus', 'fable']
const [id, family] = process.argv.slice(2)
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id ?? '') || !FAMILIES.includes(family ?? '')) {
  console.error(`usage: node scripts/check-child-model.mjs <claude-session-id> <${FAMILIES.join('|')}>`)
  process.exit(2)
}

const projects = join(homedir(), '.claude', 'projects')
let text
for (const dir of await readdir(projects).catch(() => [])) {
  text = await readFile(join(projects, dir, `${id}.jsonl`), 'utf8').catch(() => undefined)
  if (text !== undefined) break
}
if (text === undefined) {
  console.error(`no transcript for ${id} under ${projects}`)
  process.exit(2)
}

const models = []
for (const line of text.split('\n')) {
  if (!line.trim()) continue
  let entry
  try {
    entry = JSON.parse(line)
  } catch {
    continue
  }
  // A line that parses to null or a number is no record.
  if (!entry || typeof entry !== 'object') continue
  // A placeholder such as "<synthetic>" marks an interrupted turn or an API error, not a reply from a model.
  const model = entry.message?.model
  if (entry.type === 'assistant' && !entry.isSidechain && typeof model === 'string' && !model.startsWith('<')) models.push(model)
}

const wrong = models.filter(model => !model.includes(family))
console.log(`${models.length} replies: ${[...new Set(models)].join(', ') || 'none'}`)
if (!models.length || wrong.length) {
  console.error(models.length ? `FAIL: ${wrong.length} replies not on ${family}` : 'FAIL: no main-loop replies yet')
  process.exit(1)
}
console.log(`PASS: every reply came from ${family}`)
