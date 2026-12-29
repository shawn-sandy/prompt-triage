---
status: in-progress      # draft, approved, in-progress, built or done
created: 2026-12-29      # set once
updated: 2026-12-29      # set on every change
repo: shawn-sandy/prompt-triage
branch: claude/clear-restores-model-55291f
issue: https://github.com/shawn-sandy/prompt-triage/issues/112
priority: Medium         # Urgent, High, Medium or Low
difficulty: Medium       # Small, Medium or High
---

# Implementation brief: show and store the model triage picks

**Issue:** [#112](https://github.com/shawn-sandy/prompt-triage/issues/112)

**Goal:** When prompt triage picks a model for a chat in the Claude desktop app, the app's picker and the chat's stored model show that same model, not only the model each request runs on. Token use must not go up.

**Scope:**
- On a pick, triage asks the app to store that model for the chat (the app's `set_session_model` tool, session `self`), from the `prompt.submit` event. A switch from `turn.step` applies only from the next step.
- Once the app has stored the pick (read back with the session model at the next `turn.step`), triage drops its model override, so a later pick in the app's picker wins. Background requests then follow the stored model.
- If the app refuses, or does not store the pick, triage keeps its override and today's per-request rewrite. That is the one fallback rule.
- The Explore-to-haiku rule in `agent.spawn` keeps working after the override is dropped. Today it reads `override.model`, so it needs its own flag.
- `/clear` returns the chat to the model it started with, as `fix-model-switch-background-requests.md` decided (its live check, 2026-11-16). The mechanism is decided at build time and goes through the app, not a `/model` run.
- Desktop app only. The terminal keeps today's behaviour.

**Constraints:**
- The default model for new chats (`model` in `~/.claude/settings.json`) must never change, and a new chat must start on the same model before and after a switch. This is build step 1: check both in a throwaway chat, including after `/clear`. Stop the build if the default moves.
- A switch to a more expensive model may make the app ask first. The app's answer decides. A "no" falls back to the rewrite.
- Token use must not go up. A stored-model switch changes the cache once; that cost is checked, not assumed.
- Non-goals: no change to rating, the picker band, or the start-session model question.

**Developer handoff:** none.

**Acceptance criteria:** each is proved by running prompt triage itself in a desktop test chat, not the spike mod.
- [ ] Build step 1: the default and a new chat's start model are unchanged before and after a switch, and after `/clear`. Proof: `settings.json` diff and a new throwaway chat's model.
  Partly seen 2026-12-29: after a switch down and back on the build chat (`session_id: self`), `settings.json` and the app's saved model choice (`ccd-session-presets.json`) were byte-identical. Not checked: a new chat's start model, and after `/clear`.
- [ ] A pick that moves a test chat down (Opus to Haiku) is stored: `get_session` reads Haiku and the picker shows it. Proof: triage run, read back.
  Test passes (`a pick down to haiku is stored too`); no live run.
- [x] The first request of the turn after the pick runs on the picked model. Proof: request log.
  Test passes (the switch is asked before the prompt enters). Live 2026-12-29: in CLI session `22fed8ee`, the first and every later reply is on `claude-opus-5-6` (transcript).
- [ ] After a switch up, an Explore agent still runs on haiku. Proof: `agent.spawn` log in the test chat.
  Test passes (`after a stored switch up an Explore spawn still runs on haiku`); no live run.
- [ ] A refused switch leaves the override and rewrite in place, and the chat runs on the picked model. Proof: a run with the app set to refuse.
  Tests pass for a denial, an ignored switch and a thrown call; no live run.
- [ ] `/clear` returns the chat to its starting model. Proof: throwaway chat.
  Live check 2026-12-29: failed on 0.18.0 (see below). Fixed in code, tests pass; the live check of the fix is still open.

**Live checks, 2026-12-29, on 0.18.0** (chat `local_73417def-a66f-485a-b980-e7908ba5d952`):
- Switch: passed. CLI session `22fed8ee-ff8b-4034-871d-d228c4dc535f` went from `claude-sonnet-5-6` to `claude-opus-5-6`, its run log holds the `switch` line, and the default in `settings.json` stayed `opus`.
- Clear: failed. The app's log shows `LocalSessions.clearSession` at 15:56:28, then `dropping cliSessionId=22fed8ee...`. The app does not run `/clear` in the running CLI: it stops that process and starts another (`fe279544-2226-4a1a-816a-b6d296e225cf`), which began on Opus. Its transcript records `"via":"clear"`, and its start hook ran as `SessionStart:startup`. So no `session.end` with reason `clear` reached `restore()`, neither run log has a switch back, and the override in memory was gone.

**Fix:** the switch is kept in `$.store` under the app's id for the chat (`CLAUDE_CODE_HOST_SESSION_ID`, set by the app, not in the mods reference), with the CLI session that made it. On the first prompt of an empty conversation in another CLI session, triage asks for the starting model again, only if the chat is still on the model triage stored. A restart or resume keeps the session id, so it keeps the switch. A switch back that does not land is asked up to twice more, before later requests; a CLI started from the chat's shell is not on the desktop surface and neither writes nor drops the entry. The switch back happens at the first prompt after the clear, so the picker shows the old model until then.

**Open checks (not yet tested, not facts):**
- Whether a later hand pick in the app's picker wins after a stored switch. Only the mod's own switch was tested, and the mod's `command.run` hook saw no app `/model`.
- The app restart: whether the stored model survives it. Owner: Shawn.
- Permission modes other than auto. Only auto was tested.
- The terminal: not tested, and not expected to change.
- Whether triage's own command hooks see the app's `/model`. The spike's log has a `command.run` hook on every command and shows none for its `set_session_model` calls (only `compact`). A hand pick in the picker is not covered. The build does not depend on it either way.
- The cache cost of a switch up in practice.

**Verification:** In a throwaway desktop chat on Opus, pick Haiku through triage; check the picker, `get_session`, the request log, and `settings.json`. Then run `/clear` and confirm the starting model returns.

**Delivery:** One change in `hooks/register.ts` and `hooks/lib/override.ts`, with a test for each acceptance check. One pull request, then the usual version bump.

**Undo:** Revert the change commit. There is no settings change to undo. A test chat left on a switched model is set back with the app's `/model`.

**Evidence behind this brief (spike, 2026-12-29):** the mod's `prompt.submit` switch to Haiku at 19:53:39.789, and the first request on Haiku at 19:53:40. `get_session` read Haiku, and the picker showed "Haiku 5 5". The default stayed `opus`. A `turn.step` switch also stored the model, but an old-model request followed within the same turn. Triage most likely ended its override through `yieldToFallback` there (inference: triage's hooks are not logged). The `/model` entry at 19:53:39.835 in the transcript is the mod's own call, not a hand pick.

**Related:** `2026-12-21-start-session-model-pick-brief.md` covers new sessions. This brief covers the current chat and sits beside it, not replacing it.

**Approval:** Approved by Shawn on 2026-12-29 ("Yeah, approve and start the build").
