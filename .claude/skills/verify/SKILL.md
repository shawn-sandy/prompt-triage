---
name: verify
description: How to run this mod from the checkout and reach its hooks at a real surface. Use when verifying a change to hooks/register.ts.
---

# Verify a prompt-triage change

The mod loads from this checkout only with `--plugin-dir .`; a plain `claude` runs the installed copy
(see CLAUDE.md), which makes a handy before/after.

## Headless (works from an agent shell)

```bash
claude -p --plugin-dir . "/refine-prompt Fix the login bug in src/auth/session.ts and make it work"
```

- Reaches `improve` -> `fillBox` -> `$.prompt.fill`. Headless has no prompt box, so the engine refuses
  with `no_composer`: the real refusal cause, which `claude plugin test` cannot produce (the harness
  strips a cause a test hook writes).
- One haiku review: about 15 s, needs network to api.anthropic.com.
- `claude -p --plugin-dir . "/refine-prompt"` prints the usage line.

## A started session's model (desktop app, no plugin reload)

`claude plugin test` checks that the start_session hook puts the picked `model` into the call. Whether
the desktop app hands that model to the new session is checked here, from a desktop session:

1. Call `start_session` with `initiation` "user_asked", `context` "fresh", `model` "sonnet" (a model
   below the session's own) and a brief such as `Reply with the single word "ok" and stop.`
2. When it ends its turn, the app's note names its Claude Code session id. Run:

```bash
node scripts/check-child-model.mjs <claude-session-id> sonnet
```

- PASS means every main-loop reply in its transcript came from sonnet. Exit 1 is a mismatch, or no
  main-loop replies yet (a session still starting, or one whose only replies are placeholders).
- Checked on 2026-12-21: a session started with `model: "sonnet"` from an Opus session passed.
- `start_session` ignores a `model` stronger than the caller's. The mod leaves such a pick in the store and the new session's copy
  of the mod applies it, so check that with two processes: from a scratch copy of the mod with a command that calls `leavePick`,
  leave a pick, then run `claude -p --model sonnet --plugin-dir <copy>` on the brief wrapped in other text. Its transcript must
  name the picked model. Checked on 2026-12-31: opus on the first run, sonnet on a second run of the same brief (a pick is used once).
- Not covered: whether `model` is honoured beside `proposal_id` (the offer path), which needs a
  person to click the offer card.

## Interactive only

The first-prompt dialog (Refine prompt), the Clarify questions, the drop line ("Held for review...")
and the band's Refine button need a person at the TUI or the desktop app. `$.ui.ask` does not run
headless, and the desktop app runs the installed copy, not this checkout. An agent without tmux
cannot drive these; report them as not verified.
