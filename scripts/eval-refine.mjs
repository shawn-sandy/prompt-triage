#!/usr/bin/env node
/**
 * Checks that the refine reviewer asks nothing the agent could find out itself, against evals/refine-prompts.json,
 * through `claude -p` so no API key is needed.
 *
 *   node scripts/eval-refine.mjs            each case 5 times
 *   node scripts/eval-refine.mjs --self-check  only runs each case's known-bad reply through the checker; no model calls
 *   node scripts/eval-refine.mjs --runs 10  each case 10 times, since one run varies: the unfixed reviewer asked the RELEASING.md
 *                                           case's forbidden question in 4 of 10 runs, so a few runs can all come back clean
 *
 * A case passes a run when no question's first line and no issue line matches its `forbid` pattern, and, if it has a
 * `require` pattern, at least one such line matches it. The rewrite must match every `rewriteRequire` pattern and no
 * `rewriteForbid` one. A case's `picks` are the band picks to review with; the rest stay at their defaults. A case's `bad`
 * is a reply, or a list of them, the checker must fail, checked before any model call.
 * Imports reviewer() from the mod, so it scores the exact text sent.
 * A call that fails, or whose reply has no review, stops the script: a broken harness must not report results.
 * ponytail: the patterns name questions seen in past runs, so a new phrasing of the same mistake slips past; add its pattern to the case.
 */
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { reviewer } from '../hooks/lib/pickers.ts'

const run = promisify(execFile)
// As in eval-rating.mjs: a fixed pool, so --runs 99 does not start 99 CLI processes at once.
const POOL = 6
const at = process.argv.indexOf('--runs')
const runs = at === -1 ? 5 : Number(process.argv[at + 1])
// Plain digits only, as in eval-rating.mjs: Number() would also take 1e21 or 0x2.
if (at !== -1 && !/^[1-9]\d?$/.test(process.argv[at + 1] ?? '')) {
  console.error('--runs takes a whole number from 1 to 99, such as --runs 3')
  process.exit(1)
}
const cases = JSON.parse(await readFile(new URL('../evals/refine-prompts.json', import.meta.url), 'utf8'))

/** One review through the CLI at the mod's model, from `cwd`, an empty folder with no repo, as the mod's call has none; the reply text. */
async function review(prompt, picks, cwd) {
  const args = [
    '-p', '--model', 'haiku', '--tools', '', '--no-session-persistence', '--output-format', 'json',
    '--setting-sources', 'project,local', '--strict-mcp-config', '--disable-slash-commands',
    '--system-prompt', reviewer({ workflow: 'written', goal: 'auto', scope: 'written', ...picks }), `<user_prompt>\n${prompt}\n</user_prompt>`,
  ]
  const env = { ...process.env, CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' }
  const { stdout } = await run('claude', args, { env, cwd, maxBuffer: 16 * 1024 * 1024, timeout: 60_000 })
  const out = JSON.parse(stdout.slice(stdout.indexOf('{')))
  const reply = out.result ?? ''
  // The mod's review() drops a reply with no <prompt> rewrite. This also wants the <issues> block, even an empty one, since a reply
  // without it was not reviewed; it must come before the rewrite, where asked() reads it. An error payload or a cut-off reply would
  // score clean on no lines, so each fails the script instead.
  const complete = /<issues>[\s\S]*?<\/issues>/.test(beforeRewrite(reply)) && reply.match(/<prompt>([\s\S]*?)<\/prompt>/)?.[1]?.trim()
  if (out.is_error || !complete) throw new Error(`no review in the reply: ${reply.slice(0, 200)}`)
  return reply
}

/** The reply up to its rewrite: the only part that counts as the review, as in the mod, which never reads questions after `<prompt>`. */
function beforeRewrite(reply) {
  return reply.split('<prompt>')[0]
}

/** What the reviewer puts to the person or lists as a problem: each question's first line and each issue line. */
function asked(reply) {
  const head = beforeRewrite(reply)
  const questions = [...head.matchAll(/<question>\s*([^\n]*)/g)].map(m => m[1])
  const issues = (head.match(/<issues>([\s\S]*?)<\/issues>/)?.[1] ?? '').split('\n').map(l => l.trim()).filter(Boolean)
  return [...questions, ...issues]
}

/** What is wrong with one reply for this case; empty when it passes. */
function problems(reply, { forbid, require, rewriteRequire = [], rewriteForbid = [] }) {
  // forbid: lines that must not appear. require: at least one line must match, so a reviewer gone silent fails.
  const lines = asked(reply)
  const bad = forbid ? lines.filter(line => new RegExp(forbid, 'i').test(line)).map(line => `asked: ${line}`) : []
  if (require && !lines.some(line => new RegExp(require, 'i').test(line))) bad.push(`nothing asked matched /${require}/`)
  const rewrite = reply.match(/<prompt>([\s\S]*?)<\/prompt>/)?.[1]?.trim() ?? ''
  for (const p of rewriteRequire) if (!new RegExp(p, 'i').test(rewrite)) bad.push(`rewrite lacks /${p}/: ${rewrite}`)
  for (const p of rewriteForbid) if (new RegExp(p, 'i').test(rewrite)) bad.push(`rewrite has /${p}/: ${rewrite}`)
  return bad
}

// The checker is checked first: a known-bad reply that passes it would make every score below meaningless.
const bads = cases.flatMap(c => [c.bad ?? []].flat().map(bad => [bad, c]))
for (const [bad, c] of bads) {
  if (!problems(bad, c).length) {
    console.error(`the checker passed a known-bad reply for: ${c.prompt.slice(0, 70)}`)
    process.exit(1)
  }
}
if (process.argv.includes('--self-check')) {
  console.log(`checker fails all ${bads.length} known-bad replies`)
  process.exit(0)
}

// A private empty folder (mode 700), not the shared temp root: `project,local` settings are on, so any hook sitting in the
// working folder would run with this user's privileges. User settings stay off so an installed prompt-triage cannot rate these prompts.
const cwd = await mkdtemp(join(tmpdir(), 'eval-refine-'))
let failed = false
try {
  // Its own empty git repository, so Claude Code's project root is this folder and not a repository the temp folder sits inside,
  // whose .claude/settings.local.json would otherwise load (checked with a planted hook).
  await run('git', ['init', '-q', cwd])
  for (const c of cases) {
    const { prompt, picks } = c
    const replies = new Array(runs)
    let next = 0
    await Promise.all(
      Array.from({ length: Math.min(POOL, runs) }, async () => {
        while (next < runs) {
          const i = next++
          replies[i] = await review(prompt, picks, cwd)
        }
      }),
    )
    const hits = replies.map(r => problems(r, c))
    const bad = hits.filter(h => h.length).length
    console.log(`${bad ? 'FAIL' : 'ok  '} ${runs - bad}/${runs} runs clean: ${picks ? `${JSON.stringify(picks)} ` : ''}${prompt.slice(0, 70)}`)
    for (const line of hits.flat()) console.log(`       ${line}`)
    if (bad) failed = true
  }
} finally {
  await rm(cwd, { recursive: true, force: true })
}
process.exit(failed ? 1 : 0)
