---
status: in-progress
created: 2026-12-21
artifact: e3f2596c-7063-48c2-a57c-a98ce76b9bfa
---

# Implementation brief: pick the model when a session starts another

**View:** [published page](https://claude.ai/artifact/V9aHuug765iayiwGGWKu53)

**Goal:** When Claude starts a new session from this one (the desktop `start_session` tool), let the person pick that session's model here, in the session they are watching. Today the new session's first prompt has no one to ask, so prompt-triage's picker fails quietly and the session runs on the default model.

**Scope:**
- A `tool.call` hook on `mcp__ccd_session__start_session` that asks the person, with `$.ui.ask`, which model the new session should use.
- The options come from prompt-triage's existing rating of the brief being sent (the same suggestion, step-down and keep-current choices the picker already offers).
- The pick is written into the call's `model` argument before the tool runs.
- ~~The pick is logged to the decision log.~~ Dropped in review: the log tallies the session's own model, so `/triage-stats` counted a new session's pick as a switch, and counted a hand-off twice.

**Constraints:**
- If the call already sets `model`, do not ask and do not change it.
- If the ask fails or is dismissed (no one present, a `-p` run), the call goes ahead unchanged. Never block or cancel a session start.
- Every other start_session argument stays as Claude wrote it.
- Check the generated declarations for `tool.call` rewrites of MCP tool arguments, and the live start_session schema for `model`, before relying on them.
- Non-goals: rating the new session's first prompt, choosing effort, and changing the existing "New session" hand-off in the prompt picker.

**Acceptance criteria:**
- [ ] A start_session call with no `model` shows the picker in the parent session, and the new session runs on the picked model (checked with `get_session` on the new session).
- [x] A call that already sets `model` shows no picker and keeps that model.
- [x] A dismissed or failed ask starts the session unchanged, on the default model.
- [ ] `claude plugin test .` covers all three cases above, and each new test fails with the hook removed.
- [x] `claude plugin validate .` passes.
- [x] Live check in the desktop app with `claude --plugin-dir` is reported as done or as still pending.

**Delivery:** Working changes on a branch, test evidence, and the live-check result. A PR only if asked.

**Approval:** Approved by the developer on 2026-12-21.

## Results (2026-12-21)

- `start_session` takes `model` only for a fresh session, and only the same model or a cheaper one. So the picker offers to keep the current model or step down, never up.
- Pass-through checked live without the mod: a test session started with `model: "sonnet"` from an Opus session replied from `claude-sonnet-5-5` (its transcript and `get_session` both say so).
- `claude plugin test .`: 295 pass, 0 fail. The two positive tests failed before the hook existed. The "not asked" test passes with or without the hook, since it checks that nothing happens, so criterion 4 is not fully met.
- `claude plugin validate .` passes with two warnings: CLAUDE.md is not loaded as plugin context, and `register.ts` was not type-checked (the check ran past its 2048 MiB limit).
- Live check of the hook itself in the desktop app: still pending. Desktop sessions run the installed copy, not this worktree.
- Not asked: an offer's first call (title only), a proposal started as proposed (no brief), a fork, a cloud start, and a session already on haiku (nothing cheaper).
- Follow-up: prompt-triage's own hand-off ("Open in a new session") starts with an offer, then sends the brief with `proposal_id` after the person clicks the card. The first version skipped any call with `proposal_id`, so that path got no picker (seen in a real hand-off at 23:21 UTC). That call is now asked, with a test. Not checked live: whether `start_session` honours `model` beside `proposal_id`.
- Review fixes: start picks are no longer logged (test asserts the log stays empty), and `check-child-model.mjs` skips placeholder models such as `<synthetic>` (no test: the script has no harness).
