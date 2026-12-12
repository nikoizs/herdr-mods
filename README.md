# herdr-mods

A cross-platform (Linux & macOS) multi-project, multi-agent workbench for the [Herdr](https://herdr.dev) desktop app (`herdr-app` + `hc`) running parallel **Grok Build (`agent`)** and **Antigravity (`agy`)** sessions.

![Stats & Quota Dashboard](assets/stats-dashboard.jpg)

## What's included

### 1. `mods/timeline` — Session Timeline right panel (`Ctrl+Shift+A`)
![Session Timeline and Orchestrator Workbench](assets/timeline-workbench.jpg)

Auto-follows the focused `agent` (Grok) or `agy` (Antigravity) tab and shows:
- **Session title & overview** (auto-generated title, time span, turn count, model, working directory)
- **Latest summary callout** (what the session last concluded)
- **Vertical turn timeline** (last 10 turns: timestamp, user prompt, tool counts, touched files, and expandable outcome)
- Pure local reads (`~/.grok/sessions/`, `~/.gemini/antigravity-cli/brain/`) — zero extra LLM calls, zero polling.

### 2. `mods/stats` — Stats & Quota Dashboard overlay (`Ctrl+Shift+D`)
A colorful, minimalistic, zero-scroll `980×700` modal with **`Today` (`1`) / `This week` (`2`) / `Total` (`3`)** views:
- **Hero KPIs:** Commits (deduped across git worktrees), PRs (via `gh`), Review agents, Plans/Orchestrators
- **Live Quotas & Usage:** Remaining quota bars + reset times for both **Antigravity** (`agy usage` or Omarchy cache) and **Grok Build** (`agent usage`), plus token & call split
- **Per-project breakdown:** Auto-discovered from `~/.config/herdr-space-folders.json` (matching your folder colors)
- **Last 7 days:** Two-tone stacked bars (commits + agent sessions)
- **Model breakdown & Recent PRs:** Per-model token/call share + clickable recent PRs

### 3. `templates/` — Guardrailed `hc` role templates
Drop into `~/.config/herdr-core/templates/` for `agent` (Grok Build 2.x) and `agy`:
- `planner.md` / `planner-agy.md` — plans & delegates via `hc run --bg` + `hc wait --children`; cleans up finished workers with `hc kill`; never edits, builds, commits, pushes, deploys, or publishes.
- `implementer.md` / `implementer-agy.md` — scoped edits + targeted tests; no sub-agents; local commits only when explicitly asked; reports back via `hc send`.
- `reviewer.md` / `reviewer-agy.md` — read-only code/diff review; never edits, commits, or spawns sub-agents.

### 4. `bin/` — Orchestrator launchers & safe garbage collector
- `herdr-orchestrator-agy` / `herdr-orchestrator-grok` — one-click `+` menu launchers (via `programs.json`) that auto-rename the tab to `Orchestrator (Agy/Grok)`, move it to slot #1 of the space, and pin it to the top of the Agents list.
- `herdr-gc` — safe garbage collector for stale `hc` agents/shells (**dry-run by default**; always protects `working`, `blocked`, `pinned`, `Orchestrator`, focused, and calling terminals).

## Platform support

| Component | Linux (incl. Omarchy) | macOS |
|---|---|---|
| `mods/timeline` | ✅ | ✅ |
| `mods/stats` | ✅ | ✅ |
| `templates/` (`hc`) | ✅ | ✅ |
| `bin/herdr-gc` & orchestrators | ✅ | ✅ |
| Optional `herdr-omarchy-notifications` | ✅ (Omarchy) | Native Herdr toasts |

Requires: `herdr-app`, `hc`, `python3`, `git`, `jq`, and optionally `gh` (for PR stats), `agent` (Grok Build 2.x), and `agy` (Antigravity CLI).

## Quick install

Ask your coding agent inside Herdr:

> Read `~/.config/herdr-app/AGENTS.md`, then install `mods/timeline`, `mods/stats`, `templates/`, and `bin/` from `github.com/nikoizs/herdr-mods`.

Or manually:

```sh
git clone https://github.com/nikoizs/herdr-mods.git
cd herdr-mods

# 1. Mods
cp -R mods/timeline mods/stats ~/.config/herdr-app/mods/
chmod +x ~/.config/herdr-app/mods/timeline/read-timeline ~/.config/herdr-app/mods/stats/collect-stats
herdr-app check ~/.config/herdr-app/mods/timeline
herdr-app check ~/.config/herdr-app/mods/stats

# 2. hc role templates
mkdir -p ~/.config/herdr-core/templates
cp templates/*.md ~/.config/herdr-core/templates/

# 3. Orchestrator launchers & herdr-gc
mkdir -p ~/.local/bin
cp bin/* ~/.local/bin/
chmod +x ~/.local/bin/herdr-gc ~/.local/bin/herdr-orchestrator-*
```

Then:
- Merge [`examples/keys.json`](examples/keys.json) into `~/.config/herdr-app/keys.json` (`Ctrl+Shift+A` for Timeline, `Ctrl+Shift+D` for Stats).
- Merge [`examples/programs.json`](examples/programs.json) into `~/.config/herdr-app/programs.json` to add **Orchestrator (Agy)** and **Orchestrator (Grok)** to the `+` menu.
- In your cloned personal layout (`herdr-app do layout.clone '{"name":"main","as":"my-herdr"}'`), add the `timeline` block beside `panel`:
  ```json
  { "id": "timeline", "type": "block", "content": { "mod": "timeline" }, "size": { "px": 340 }, "min": 260, "max": 600, "hidden": true }
  ```

## Recommended companion mods

![Quick Switcher with Live Preview](assets/quick-switcher.jpg)

This setup pairs great with:
- [`jankeesvw/herdr-space-folders`](https://github.com/jankeesvw/herdr-space-folders) — colored project folders with smart path rules (`examples/herdr-space-folders.json`)
- [`jeffarese/herdr-bar-mod`](https://github.com/jeffarese/herdr-bar-mod) — `Ctrl+Shift+K` fuzzy switcher with live terminal previews
- [`jankeesvw/herdr-omarchy-notifications`](https://github.com/jankeesvw/herdr-omarchy-notifications) — native Omarchy desktop notifications on Linux
- [`bytaesu/my-herdr`](https://github.com/bytaesu/my-herdr) — modular `features/*.js` pattern for worktree folding & sidebar status dots
- [`eascendco/herdr-agents`](https://github.com/eascendco/herdr-agents) — inspiration for guardrailed role templates

## License

MIT
