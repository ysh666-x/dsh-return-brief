# dsh-return-brief · Return brief for DeepSeek Harness

**A deterministic return brief plugin for DeepSeek Harness (DSH).** When you come back to a long-running agent session, the first thing you see is a small card above the composer — pending approvals and questions, what got done while you were away, and whether the agent is stuck — not a wall of streamed output or a 40-minute-old approval box.

[中文 README](README.md) · [Deployment guide](DEPLOY.en.md) · [Implementation spec (Chinese)](SPEC.md)

> Keywords: **DeepSeek Harness plugin**, **DSH plugin**, **DSH 插件**, **DSH 插件部署**, **部署教程**, **return brief**, **session brief**, **agent session summary**, **pending approvals**, **approval notification**, **approval reminder**, **long-running agent**, **coding agent**, **no LLM calls**, **no model**, **deterministic**, **local-first**, **回来简报**, **决策队列**, **长任务通知**, **deployment tutorial**, **install guide**.

---

## What it looks like

When you return, a card appears above the composer (example):

```text
You were away for 47 min · 1 pending
Goal: refactor the order refund flow

Decide
  [Approval] bash — Push the branch
  push origin feature/order-refund
  waiting 41 min · seq 62

Progress
  [Files] Edited 4 file(s) (OrderService.java OrderMapper.xml +2)
  [Command] Run tests: 3 run(s), last run passed, 2 failed
  [Approvals] Approvals: approved 1 · rejected 0
```

It stays quiet when there is nothing to show. It never steals focus, never opens a popup, and does not shift the composer while you are typing.

## Why

When a long agent task runs while you are away, you usually return to one of two things:

- a screen of streaming output with no obvious point;
- an approval box that has been waiting for 40 minutes.

This plugin is built for the **“you left and came back”** moment. It gives you three things, each traceable to the session log:

1. **Decisions waiting for you** — approvals in the current turn calls, open questions (and timed-out questions that can still be answered).
2. **What just happened** — commands running, files edited since the last brief, command and approval outcomes, why the last turn ended.
3. **Whether it is looping** — a command that failed repeatedly with no file edit in between.

## Features

- **Facts from code, no model calls** — zero model requests, zero token cost, zero network calls in v0.1. No generated prose that can quietly invent numbers.
- **A decision queue, not a summary** — pending decisions come first; everything else waits.
- **Evidence for every line** — hover for an output excerpt; copy the `seq` reference; question items can jump to the existing question card.
- **Configurable everything** — away threshold, pending display limit, progress display limit are all **arbitrary non-negative integers** with no hard maximum.
- **Quiet by design** — nothing is shown when there are no pending items, nothing running or stalled, and no new progress; a dismissed card does not pop up again for the same state; no placeholder when there are no pending items.
- **Never lose a pending decision** — after dismissing the card, a tiny “Return brief · N pending” chip remains in the composer dock until the decisions are resolved.
- **Multi-tab dedupe** — one card across tabs in the same session.
- **Sleep/wake aware** — closing the lid and returning is treated as being away.
- **Temporary expansion** — click “N more” to see everything without changing settings or the read watermark.
- **Copy brief** — one click copies the current text.
- **`/brief` command** — ask for the same brief on demand; no model turn.

## Deployment in 3 steps

1. Open DSH and click **Plugins** in the left sidebar, then **Add plugin**.
2. Enter the repository URL and click **Install**:

   ```text
   https://github.com/ysh666-x/dsh-return-brief
   ```

3. When installation finishes, click **Enable now**. If you do not see that button, return to the Plugins list and switch **dsh-return-brief** on.

Restart DSH and refresh the page. Type `/brief` and press Enter in any session; a brief means it worked.

Requires **DSH ≥ 0.2.2-rc.5**, **Node ≥ 22**. Command-line install, the local-folder method when GitHub is unreachable, settings, upgrade/uninstall, and troubleshooting are in the **[full deployment guide](DEPLOY.en.md)**. The three steps above are enough for most people.

There is no build step: the Host half is `lib/index.js`, the browser half is `lib/client.js`, and the directory itself is installable.

## Usage

### Automatic

A card appears after you return (tab becomes visible, window regains focus, or activity resumes after a long gap) when:

- the gap is at least the configured away threshold; and
- there are pending decisions, running commands, stalls, or new progress items since the last brief.

On the first open of a session, only pending decisions are shown. After a brief is shown, its read watermark prevents repeating the same progress.

### `/brief`

```text
/brief
```

Shows the same data with the same ordering and limits. The command uses the last human message as its filter anchor and does not change the card's read watermark.

### Settings

Open **Plugins → dsh-return-brief → Configure**:

| Setting | Field | Default | Range | Meaning |
|---|---|---|---|---|
| Away threshold | `awayMinutes` | 10 min | any non-negative integer | Only show after returning after this long; `0` means every return |
| Pending limit | `pendingLimit` | 3 | any non-negative integer | How many pending items to show; `0` hides the section |
| Progress limit | `progressLimit` | 3 | any non-negative integer | How many progress items to show; `0` hides the section |

- Both limits at `0` disables the card completely.
- Changes apply immediately — no plugin restart, no session reload.
- No upper bound in the inputs or the Host schema; negative numbers, decimals, and empty values are rejected.
- “Restore defaults” removes the overrides and returns to 10 / 3 / 3.
- Settings live in the profile; the read watermark and last-seen time are stored per browser in `localStorage`.

## Data sources and semantics

Everything comes from the durable session log (plus two existing projections). The browser never reads session DOM content and nothing is sent off the machine.

| Shown item | Source | Semantics |
|---|---|---|
| Pending approvals | `approval/asked`, paired with `approval/decided` | Only an approval inside an open turn with no decision is pending; after crash recovery closes the turn, leftovers are treated as invalidated, not still waiting |
| Pending questions | the existing `userQuestions` projection's `active` items, plus blocking `ask_user_question` calls | `open` / `continued`; up to three option labels |
| Task anchor | `goal` projection objective, else the most recent human `user/message` preview | Quoted, with evidence |
| Last turn end | `turn/end.reason` | `completed` / `forked` hidden; other kinds shown, `error` includes its code |
| Approval outcome summary | `approval/decided.outcome` | approved / rejected / cancelled / unavailable |
| File edits | `write` / `edit` tool `file_path`, counted only on a successful result | edit-tool scope; shell edits are not counted |
| Commands | `tool/call` + `tool/result` `isError` | success/failure only; test counts are not parsed; title prefers the tool's `description` |
| Stalls | the same command failed ≥ 3 times with no successful file edit between failures | derived |
| Running | shell tool calls with no result yet | observed |

**Quoted, not asserted:** tool descriptions, approval reasons, question text and options, and output excerpts are quotes. They are truncated, rendered as plain text, and carry a seq. v0.1 has no model recommendation layer.

## Privacy and failure behavior

- No network requests, no model calls, no telemetry.
- No full outputs are stored; only the last three lines / 200 characters of the latest command result are used as an excerpt.
- Displayed text gets basic secret redaction (`token=`, `Authorization:`, `password=`, etc.); this is not exhaustive. The original evidence stays in the session log.
- Missing projections, a missing settings service, a missing `userQuestions`/`goal` projection, or a failed copy/jump never throw in the UI or block the composer; the affected section is omitted or defaults are used.

## Known limits (v0.1)

- No model calls, no recommendations, no test-count parsing.
- PTC sub-calls (`run_code` internals) and subagent-internal logs are not visible.
- File edits made inside shell commands are not counted; only the `write` / `edit` adapters are.
- Pending approval requests are process-local; after a restart the plugin reports the stale approval as invalidated instead of pretending it is still waiting.
- No multi-session dashboard, session-list badge, system notifications, or headless printing yet.
- Read watermarks do not sync across browsers; last-seen times are per browser.

## Development

```sh
npm install          # only @deepseek-ai/schemastery
npm test             # node --test
```

Tests cover approval lifecycle and crash cleanup, approval outcome aggregation, command grouping and failure streaks, stall detection, running-command suppression, question merging (`ask` projection and blocking calls), task anchor, turn-end reasons, seq/time filtering, Host-vs-Client helper equivalence, locale coverage, settings draft parsing (rejects negative/decimal/empty, accepts large values), registration smoke checks, and `/brief` text rendering.

## Layout

```text
dsh-return-brief/
├─ cordis.patch.yml       # installed row (id: return-brief)
├─ lib/
│  ├─ core.js             # pure fold / view / pending & progress rules / brief text
│  ├─ projection.js       # the returnBrief projection definition
│  ├─ index.js            # Host: Config, projection registration, /brief command
│  └─ client.js           # browser: composer-dock card + settings page
├─ locale/{zh,en}.json    # Plugin Manager title and description
├─ test/                  # node:test unit tests
├─ SPEC.md                # implementation spec (Chinese)
├─ DEPLOY.md / DEPLOY.en.md # deployment guide (3 steps, local install, troubleshooting)
├─ icon.svg
├─ README.md / README.en.md
└─ LICENSE
```

## License

MIT © 2026 ysh666-x
