# soft-harness

## Introduction

`soft-harness` helps you analyze and organize the messy AI-related settings already scattered across your repo, including `CLAUDE.md`, `AGENTS.md`, Claude/Codex memory, MCP settings, local skills, agents, and plugins.

The shared plugin core lives in [`plugins/soft-harness`](plugins/soft-harness) and exposes two skills:

- `analyze`: show the current state clearly
- `organize`: help clean it up safely

If your setup feels scattered or hard to reason about, start with `analyze`, then use `organize` to clean it up safely.

## Easiest Start: Claude Code

If you want the fastest path, install through the Claude Code marketplace in the repo you want to inspect.

1. Install Claude Code:

```bash
npm install -g @anthropic-ai/claude-code
```

2. In Claude Code, run:

```text
/plugin marketplace add softdaddy-o/soft-harness
/plugin install soft-harness@soft-harness
/reload-plugins
```

3. Then ask Claude Code:

```text
Use Soft Harness analyze to inspect this repo and show me what is shared, host-specific, stale, or broken.
```

When it recommends `organize`, it should show the validation results first, tell you that displaced files will be backed up under `.harness/backups/`, and start in chat mode by asking whether you want to review changes one by one or see a full organize plan first.

If `/plugin` is missing, update Claude Code first.

## Other Setup And Use

GitHub repository:

- `https://github.com/softdaddy-o/soft-harness`

### Codex

Codex can track the Git marketplace directly:

```bash
codex plugin marketplace add softdaddy-o/soft-harness
```

Then open `/plugins` in Codex and install or enable `soft-harness`.

If you want a local copy instead, use the installer script.

macOS / Linux:

```bash
curl -fsSL https://raw.githubusercontent.com/softdaddy-o/soft-harness/main/scripts/install-plugin.sh | bash -s -- --host=codex
```

Windows PowerShell:

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/softdaddy-o/soft-harness/main/scripts/install-plugin.ps1))) -Host codex
```

After install, enable the Codex plugin feature in Codex, then open the repo and use `/plugins` if you want to confirm the marketplace entry.

### Want both Claude Code and Codex in the same repo?

macOS / Linux:

```bash
curl -fsSL https://raw.githubusercontent.com/softdaddy-o/soft-harness/main/scripts/install-plugin.sh | bash -s -- --host=both
```

Windows PowerShell:

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/softdaddy-o/soft-harness/main/scripts/install-plugin.ps1))) -Host both
```

### What the installer does

- copies `plugins/soft-harness` into your current repo
- creates or updates the local plugin marketplace file for Codex and/or Claude Code
- preserves any existing plugin entries already in those marketplace files

### Requirements

- `git`
- `node`
- Claude Code and/or Codex already installed on your machine

### Updating An Existing Install

If you already installed Soft Harness in Claude Code from a marketplace, update the marketplace entry and then reload plugins:

```text
/plugin marketplace update soft-harness
/reload-plugins
```

If Claude Code marketplace auto-update is enabled for `soft-harness`, Claude Code can fetch plugin updates automatically at startup, but you may still need to run `/reload-plugins` to activate the new version.

Marketplace installs pick up new plugin releases when the published plugin version changes.

If you installed for Codex as a Git marketplace, use the standard Codex marketplace upgrade command:

```bash
codex plugin marketplace upgrade
```

If you installed for Codex with the installer script, run the installer again in the repo you want to update.

Windows PowerShell:

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/softdaddy-o/soft-harness/main/scripts/install-plugin.ps1))) -Host codex
```

macOS / Linux:

```bash
curl -fsSL https://raw.githubusercontent.com/softdaddy-o/soft-harness/main/scripts/install-plugin.sh | bash -s -- --host=codex
```

If Claude Code already installed or updated Soft Harness through its plugin system on this machine, you can mirror that Claude-installed plugin into Codex after enabling Codex plugins instead of downloading the release copy again. The installer checks the target project first, then the user-level Claude plugin cache under your Claude home.

When `organize` can prove the Claude plugin came from a GitHub marketplace, it writes a Git-backed Codex marketplace entry. With Codex plugins confirmed enabled, `sync --codex-plugins-enabled` also copies the plugin into Codex's plugin install cache, enables it in `.codex/config.toml`, and removes the fallback Codex skill/agent ports. If Git origin metadata is missing, it falls back to a local Codex marketplace copy.

Windows PowerShell:

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/softdaddy-o/soft-harness/main/scripts/install-plugin.ps1))) -Host codex -Source claude
```

macOS / Linux:

```bash
curl -fsSL https://raw.githubusercontent.com/softdaddy-o/soft-harness/main/scripts/install-plugin.sh | bash -s -- --host=codex --source=claude
```

The reverse direction is intentionally different: update Claude through Claude Code's plugin system, then reload plugins.

```text
/plugin marketplace update soft-harness
/reload-plugins
```

The Codex mirror path never writes directly into Claude's plugin cache.
If Claude uses a non-default home, pass `-ClaudeHome <path>` or `--claude-home=<path>`.

### Use It

After installation, open your repo in Codex or Claude Code and ask:

```text
Use Soft Harness analyze to inspect this repo and show me what is shared, host-specific, stale, or broken.
```

or:

```text
Use Soft Harness organize to show the validation results, tell me what will be backed up in .harness/backups/, and ask whether I want to review changes one by one or see the full organize plan first.
```

By default, `organize` should work in small chat-based steps. It should ask how you want to review the work first, such as:

```text
Do you want to go one by one, or see the full proposed organize plan first?
```

The code under `src/` remains a **thin deterministic helper surface** for discovery, parsing, settings/MCP validation, local origin hints, host-file apply steps, backup, and debug workflows.

### Give This To An LLM

If your LLM can read repository files directly, give it this prompt:

```text
Read these files first, in order:
1. README.md
2. docs/plugin-architecture.md
3. plugins/soft-harness/skills/analyze/SKILL.md
4. plugins/soft-harness/skills/organize/SKILL.md

Then inspect the current repository and help me with this task:
[describe your task here]

Constraints:
- Treat README.md as the primary product guide.
- Treat docs/superpowers as historical context unless needed for rationale.
- Do not invent product behavior that is not supported by the current repo.
- If behavior is unclear, quote the file path that supports your conclusion.
```

If your LLM cannot read repo files directly, attach or paste at least these files:

- `README.md`
- `docs/plugin-architecture.md`
- `plugins/soft-harness/skills/analyze/SKILL.md`
- `plugins/soft-harness/skills/organize/SKILL.md`

Then use this prompt:

```text
Use the attached README and skill docs as the authoritative context for this repository.
Follow the documented product model and workflow instead of making assumptions.
If the docs conflict, prioritize README.md first, then current skill docs, then architecture docs.

Task:
[describe your task here]
```

## Wrappers

The skill content is shared, but the plugin wrappers are host-specific.

- Claude Code wrapper:
  - marketplace: [`.claude-plugin/marketplace.json`](.claude-plugin/marketplace.json)
  - plugin manifest: [`plugins/soft-harness/.claude-plugin/plugin.json`](plugins/soft-harness/.claude-plugin/plugin.json)
- Codex wrapper:
  - marketplace: [`.agents/plugins/marketplace.json`](.agents/plugins/marketplace.json)
  - plugin manifest: [`plugins/soft-harness/.codex-plugin/plugin.json`](plugins/soft-harness/.codex-plugin/plugin.json)

## Product Model

- The real host files remain authoritative.
- `.harness/` is a reusable snapshot plus decision-memory layer.
- `analyze` inspects current host state, surfaces issues, and can refresh `.harness` without mutating host files.
- `organize` handles natural-language maintenance requests, applies changes to real host files, and then refreshes `.harness`.
- `organize --partition-memory` backs up Claude project memory and Codex memory files, mirrors cross-host entries into `.harness/memory/shared.md`, moves project-state notes into docs, removes stale entries, and records observed entries in `.harness/memory/partition-state.json`.
- Partitioned memory written into `.harness/memory/shared.md` and generated instructions is explicitly marked as imported host memory with `do not reverse-merge` provenance so it is not mistaken for native shared guidance.
- `--dry-run` means no writes.
- Plugin install and uninstall execution are out of scope.

## Hook Strategy

Host hooks can run the partition check, but they should default to review mode:

- run `soft-harness organize --partition-memory --dry-run` after memory writes or at session stop to detect new Claude/Codex memory entries before applying changes
- watch `.claude/projects/**/memory/MEMORY.md`, `.codex/memories/**`, `.harness/**`, `AGENTS.md`, `CLAUDE.md`, and skill/agent/plugin folders when the host supports file-change hooks
- keep automatic hooks non-destructive; apply `soft-harness organize --partition-memory` manually or from an explicitly trusted managed hook

## Important References

- active architecture: [`docs/plugin-architecture.md`](docs/plugin-architecture.md)
- `.harness` snapshot rules: [`plugins/soft-harness/skills/references/harness-folder-rules.md`](plugins/soft-harness/skills/references/harness-folder-rules.md)
- retained deterministic helper surface: [`plugins/soft-harness/skills/references/helper-surface.md`](plugins/soft-harness/skills/references/helper-surface.md)

## Plugin Layout

```text
.claude-plugin/
  marketplace.json
.agents/plugins/
  marketplace.json
plugins/
  soft-harness/
    .claude-plugin/plugin.json
    .codex-plugin/plugin.json
    skills/
      analyze/
      organize/
      references/
```

## `.harness` Layout

```text
.harness/
  HARNESS.md
  llm/
  settings/
  skills/
  agents/
  memory/
  plugins.yaml
  plugin-origins.yaml
  asset-origins.yaml
  .sync-state.json
  backups/
```

This folder is not the source of truth. It records the most recent analyzed or organized view of the host state plus the user's decisions.

Settings snapshots use `mcp_servers` for full portable MCP definitions. Codex project-level enable/disable policy can be represented separately with `mcp_server_overrides`, which lets a project write a local block such as `enabled = false` without copying an account-level command, args, or secret-adjacent configuration into the repo.

## Thin Helper Surface

Keep deterministic code only where it materially helps the skills.

- discovery and host profiles
- prompt parsing and section similarity
- settings parsing and MCP inventories
- malformed settings detection
- local plugin, skill, and agent origin hints
- host-file apply helpers
- backup and revert primitives

### OpenCode

OpenCode is not a host profile. It reads `~/.claude/skills` and project `AGENTS.md`/`CLAUDE.md`
on its own, so those need nothing. It does not expand `@import` lines, so the account
`~/.claude/CLAUDE.md` stub is empty to it, and it skips Claude agent files that carry a
`model: sonnet` alias. `soft-harness opencode --account` (add `--dry-run` to preview) fills both gaps:
it writes `~/.config/opencode/agents/<slug>.md` from `.harness/agents/{common,claude}` (subagent mode,
model alias dropped, marked with `<!-- soft-harness:opencode-agent -->`; unmarked files are never touched)
and adds `~/.codex/AGENTS.md` to the `instructions` array of `opencode.json` (plain JSON only).
OpenCode caches config in its background service, so run `opencode service restart` afterwards.

### Unmanaged files in exported skill directories

An exported skill directory such as `.claude/skills/<name>/` can hold files its
`.harness/skills/<bucket>/<name>/` source does not carry. Typical examples are
runtime state a skill writes into its own directory (`state.json`, a log) and a
file you deleted from the source. These files are **unmanaged**.

`sync --export` keeps unmanaged files by default. It overwrites every file the
source carries and lists each unmanaged file in its report, also in `--dry-run`:

```
unmanaged files kept (not in .harness/ source; --prune-unmanaged deletes them)
└─ .claude/skills/monitor-sentry/state.json
```

To delete them, add `--prune-unmanaged`. Run it with `--dry-run` first to see
the list under "will be deleted by --prune-unmanaged".

Why keeping is the default:

- A source can lack a file only in one checkout. A gitignored canonical file is
  absent from a fresh git worktree, so an export there used to delete the
  tracked host copy (issue #23).
- Runtime state cannot be rebuilt. If a monitor loses its `seenIssues` list, it
  re-alerts on every issue it saw before. A file kept by mistake costs one
  extra file in a listing.
- Deletion is the step that is hard to undo, so it needs an explicit flag.

Two related rules:

- If an unmanaged entry blocks a managed path with the wrong type (a file where
  the source has a directory, or the reverse), that skill is skipped with a
  warning. It is not replaced unless you add `--prune-unmanaged`.
- `--link-mode=symlink|junction` replaces the target directory with a link.
  When the target holds unmanaged files, the export keeps a copy instead and
  reports the reason `kept-copy-unmanaged-files`.

### Drift and the per-checkout sync record

`.harness/.sync-state.json` is git-ignored, so each checkout keeps its own
record of what it last exported. Drift means "an exported skill or agent was
edited directly": its target no longer matches that record.

When source and target are changed together somewhere else (another worktree,
another machine) and then merged in, this checkout's record is out of date
although nobody edited the target. If the target is exactly what the current
source exports (the same `SKILL.md` normalization export applies, so quote
style in frontmatter does not count), it is not drift. `--dry-run` lists it
under `stale-state refreshed`, and the next real run rewrites the record. Such
an entry is never pulled back into the source by `--import`.

A target that differs from what the source exports stays drift. This check is
stricter than export's own up-to-date test: a file added by hand to an exported
skill directory is a difference here, so it is still reported.

## Virtual PC Test Fixture

The repository also contains a builder for a sanitized Windows-like fixture used to test `analyze` and `organize` with an LLM:

- builder: [`scripts/build-virtual-pc.js`](scripts/build-virtual-pc.js)
- implementation: [`src/virtual-pc.js`](src/virtual-pc.js)

## Development

```text
npm run eval:llm
npm run eval:llm:codex
npm run eval:skills
npm test
```

## LLM-In-The-Loop Eval Runs

Use the shipped scenario runner when you want to test `analyze` or `organize` through a real Claude Code or Codex session on the sanitized virtual PC fixture.

```text
node scripts/run-llm-eval.js list
node scripts/run-llm-eval.js prepare analyze-clean-start-dry-run
node scripts/run-llm-eval.js codex analyze-clean-start-dry-run
node scripts/run-llm-eval.js check sandbox/llm-eval-runs/<scenario-id>-<timestamp>
```

Each prepared run directory contains:

- `sandbox-root/`: mutable copy of the scenario root from the virtual PC
- `USER_PROMPT.md`: the exact prompt to send to the LLM
- `RUNBOOK.md`: operator steps for the real session
- `before-manifest.json`: deterministic baseline for post-checks
- `transcript.md`: place to paste the real-session transcript
- `check-report.json` and `check-report.md`: checker outputs after the run

The `codex` subcommand performs the full loop automatically for Codex:

- stages the local `soft-harness` plugin into the sandbox before the baseline manifest
- initializes a temporary git repo in the sandbox root
- runs `codex exec` with the scenario prompt
- saves `events.jsonl`, `transcript.md`, and the checker report in one pass
