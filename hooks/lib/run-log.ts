import type { EngineInterface } from 'claude-code'

/**
 * A readable log of what the mod did, one JSON Lines file per session, so another Claude session can read it. Unlike the store's
 * decision log it names the session and the project folder. Never holds prompt text. A session writes only its own file, so no
 * other session's write can be lost. A log that cannot be written never fails a prompt or a request: `note` and `noteEffort` never reject.
 */

/** The folder the files sit in, under the Claude configuration directory; undefined when neither variable names one. */
export async function runLogDir($: EngineInterface): Promise<string | undefined> {
  const config = await $.env.get('CLAUDE_CONFIG_DIR')
  // USERPROFILE is the home directory on native Windows, which sets no HOME.
  const home = config ? undefined : (await $.env.get('HOME')) || (await $.env.get('USERPROFILE'))
  const base = config || (home ? `${home}/.claude` : undefined)
  return base && `${base}/prompt-triage`
}

/** This session's file and the lines it holds. */
export async function readRunLog($: EngineInterface): Promise<{ path: string; lines: Record<string, unknown>[] } | undefined> {
  const dir = await runLogDir($)
  if (!dir) return undefined
  const path = `${dir}/${await $.session.id()}.jsonl`
  // Checked first, so a failed read of a file that is there rejects rather than letting the next write replace it.
  const text = (await $.fs.exists(path)) ? String(await $.fs.read(path)) : ''
  const lines = text.split('\n').flatMap(line => {
    try {
      return line ? [JSON.parse(line) as Record<string, unknown>] : []
    } catch {
      return []
    }
  })
  return { path, lines }
}

/** Rewrites this session's file with `change` applied to its lines. */
async function rewrite($: EngineInterface, change: (lines: Record<string, unknown>[]) => Record<string, unknown>[]): Promise<void> {
  try {
    const file = await readRunLog($)
    if (!file) return
    await $.fs.write(file.path, change(file.lines).map(line => `${JSON.stringify(line)}\n`).join(''))
  } catch {
    // Only the log is lost.
  }
}

/** Appends one line, stamped with the time, the session and its project folder. */
export async function note($: EngineInterface, entry: Record<string, unknown>): Promise<void> {
  try {
    const line = { at: new Date().toISOString(), session: await $.session.id(), project: await $.session.root(), ...entry }
    await rewrite($, lines => [...lines, line])
  } catch {
    // As above.
  }
}

/**
 * Adds what the first request after a rating ran at to the line with that decision id. Matched by id, not position: where that
 * line could not be written, an earlier prompt's line must not take this one's effort.
 */
export async function noteEffort($: EngineInterface, id: string, effortBefore: unknown, effortAfter: unknown): Promise<void> {
  await rewrite($, lines => lines.map(line => (line.id === id ? { ...line, effortBefore, effortAfter } : line)))
}
