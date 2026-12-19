# Deployment · Return brief (dsh-return-brief)

Follow these steps. No code changes and no environment variables are needed.

**Requirements**: DeepSeek Harness (DSH) **≥ 0.2.2-rc.5**, **Node ≥ 22**.

---

## Fastest path: three steps (DSH app)

1. Open DSH and click **Plugins** in the left sidebar.
2. Click **Add plugin** and enter the repository URL, then click **Install**:

   ```text
   https://github.com/ysh666-x/dsh-return-brief
   ```

3. When installation finishes, click **Enable now**.
   If you do not see that button, return to the Plugins list and switch **dsh-return-brief / Return brief** on.

Then **restart DSH** (quit and reopen it) and refresh the page. Done.

---

## Confirm it works

Pick either check:

- **Easiest**: type `/brief` in the composer of any session and press Enter.
  Seeing “Return brief” or “nothing needs your attention” means the plugin is working.
- Open **Plugins → dsh-return-brief** and confirm it is enabled and that a configuration entry is available.
- Leave a session for more than 10 minutes and come back (or lower the away threshold in settings). If there are pending approvals/questions, running commands, suspected loops, or new progress, a brief card appears above the composer.

> When the session has no pending items and no new progress, no card appears — that is expected. Use `/brief` to verify immediately.

---

## Settings (optional)

Open **Plugins → dsh-return-brief → Configure**:

| Setting | Default | Meaning |
|---|---|---|
| Away threshold (minutes) | 10 | Only show the card after returning after this long; 0 = every return |
| Pending display limit | 3 | How many pending items to show; 0 hides the section |
| Progress display limit | 3 | How many progress items to show; 0 hides the section |

- All three accept **any non-negative integer** with no upper bound.
- Setting both limits to 0 turns the card off completely.
- Save applies immediately; “Restore defaults” returns to 10 / 3 / 3.

---

## Cannot reach GitHub? Install from a local folder

1. Download the repository ZIP and unzip it, or ask someone for the whole project folder.
2. Make sure the **root** of the folder contains `package.json` and `cordis.patch.yml` (do not pick the `lib` subfolder).
3. Open **Plugins → Add plugin** and paste the **absolute path** of the folder, for example:

   ```text
   C:\Users\you\Downloads\dsh-return-brief-main
   ```

4. Click **Install** → **Enable now** → restart DSH → refresh the page.

Command-line equivalent (for a non-desktop profile):

```sh
dsh plugin --profile <profile> add /absolute/path/to/dsh-return-brief
```

> The plugin has one runtime dependency, `@deepseek-ai/schemastery`, which DSH installs automatically, so the install needs npm access (or an existing pnpm cache).

---

## Command-line install (optional)

For a non-desktop profile started with the `dsh` command:

```sh
dsh plugin --profile <profile> add github:ysh666-x/dsh-return-brief
```

Replace `<profile>` with the profile you use (for example `web`), then restart DSH.
For the desktop app, use the UI steps above.

---

## Upgrade / uninstall

- **Upgrade**: uninstall the old version in Plugins, install again as above, and restart DSH. If an **Update** button appears, use it directly.
- **Pause**: switch **dsh-return-brief** off.
- **Uninstall**: Plugins → dsh-return-brief → Uninstall.

---

## Troubleshooting

**No card after installing?**
Refresh the page or restart DSH. Then check: are both display limits 0; has the away threshold passed; does the session actually have pending items, running commands, a stall, or new progress? `/brief` tells you immediately whether the plugin is working.

**`/brief` does nothing / command not found?**
Make sure the plugin is enabled, restart DSH, and try again. The default Web and desktop profiles include the command service; a minimal custom profile may need DSH's own command components enabled.

**Add plugin fails?**
Read the error text in the dialog: GitHub connectivity, network errors, and unsupported DSH versions are shown there. If GitHub is unreachable, use the local-folder method above. If DSH is reported as too old, upgrade DSH. If install scripts are blocked, confirm them as the dialog requests.

**No configuration entry?**
Refresh the Plugins page and make sure the plugin is enabled. The entry is under **Plugins → dsh-return-brief → Configure**.

**Does it call a model or upload data?**
No. v0.1 makes no model calls, no network requests, and uploads nothing; it reads the session log locally to compute the card. Displayed text gets basic secret redaction; the original evidence remains in the session log.

---

## One-liner to share

> A DSH plugin: **Return brief**. When you come back, it shows above the composer what needs your decision, what got done, and whether the agent is stuck — with no model calls and no cost.  
> Install: DSH → Plugins → Add plugin → `https://github.com/ysh666-x/dsh-return-brief` → Enable now → restart and refresh.
