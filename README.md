# emergent-thinking

`emergent-thinking` is a CLI-first, project-local attention engine for AI work.

It is not a global MCP memory service. It is a per-project board that forces the model to stop doing hidden mental arithmetic and start writing its reasoning down as explicit state.

The default skill uses a baseline-first loop:

- frame only enough to begin
- write one bounded baseline
- validate against reality early
- create findings and proof debt from that reality
- repair the earliest economical stage

## Core Model

- `board`: one project-local workspace
- `atom`: a first-class fact or candidate
  - `problem`
  - `goal`
  - `constraint`
  - `path`
  - `tool`
  - `finding`
  - `proof`
- `cell`: one legal interaction between atoms
  - `targets`
  - `supports`
  - `threatens`
  - `proves`
  - `uses`
  - `merges`
- `line`: the currently selected mainline path
- `proof`: a concrete pass/fail validation move that changes threat debt
- `position`: an immutable board snapshot after one move

The kernel is attention-first, not additive. It does not try to expand every possible pair. It keeps a sparse focus window around:

- the selected line
- goals connected to that line
- active threats touching that line
- open proof debt around that line

The board phase is reduced to:

- `empty`
- `framing`
- `contested`
- `ready`
- `converged`

The search score is lexicographic:

- `forcingThreats`
- `proofDebt`
- `lineDebt`
- `entropy`

## Install

```bash
pnpm add -D emergent-thinking
```

## Quick Start

```bash
emergent-thinking board create -s codex/demo
emergent-thinking atom upsert -s codex/demo -a problem/core -k problem :Current system is only a ledger.
emergent-thinking atom upsert -s codex/demo -a goal/search -k goal :Turn it into a real board-search kernel.
emergent-thinking atom upsert -s codex/demo -a path/mainline -k path :Build sparse attention search over immutable positions.
emergent-thinking cell upsert -s codex/demo -f problem/core -e targets -t goal/search
emergent-thinking cell upsert -s codex/demo -f path/mainline -e supports -t goal/search
emergent-thinking atom upsert -s codex/demo -a tool/sqlite -k tool :Use SQLite for concurrent local state.
emergent-thinking cell upsert -s codex/demo -f path/mainline -e uses -t tool/sqlite
emergent-thinking line select -s codex/demo -a path/mainline
emergent-thinking search show -s codex/demo -d 4
emergent-thinking proof record -s codex/demo -t path/mainline -v pass :Validated by review and tests.
emergent-thinking board judge -s codex/demo
emergent-thinking compact -s codex/demo
```

## Commands

```bash
emergent-thinking context show
emergent-thinking board create/show/judge/list
emergent-thinking atom upsert/list/show
emergent-thinking cell upsert/list
emergent-thinking line select/show
emergent-thinking proof record/list
emergent-thinking search next/show
emergent-thinking dict get/get-all/set/unset
emergent-thinking compact
```

All commands are stateless at the CLI layer:

- always pass `-s` / `--session-key`
- mutating commands default to `@tip`, but you can pass `-p @root` or a concrete position id
- `board create` is strict and returns `BOARD_ALREADY_EXISTS` on repeat

## Input Modes

The CLI is designed for both humans and models.

- Flag mode:

```bash
emergent-thinking atom upsert -s demo/x -p @tip -a path/mainline -k path :Describe the next line.
```

- JSON object mode:

```bash
emergent-thinking '{"cmd":"atom.upsert","s":"demo/x","p":"@tip","a":"path/mainline","k":"path","b":":Describe the next line."}'
```

- JSON array mode:

```bash
emergent-thinking '["atom","upsert","demo/x","@tip","path/mainline","path",":Describe the next line."]'
```

- JSON sequence mode:

```bash
emergent-thinking '[["atom","upsert","demo/x","@tip","goal/main","goal",":Reach the target."],["atom","upsert","demo/x","@tip","tool/sqlite","tool",":Use sqlite."],["cell","upsert","demo/x","@tip",null,"path/mainline","uses","tool/sqlite"]]'
```

Sequence mode applies each request in order and returns the final result plus a `count`.
Batch requests must keep `atom.upsert` and `proof.record` content inline via `:`, `file:`, or `http(s):`; stdin is reserved for single-command mode.

Content specs:

- `:literal text`
- `file:./note.md`
- `http://...`
- `https://...`
- bare string fallback is treated as literal text

## Output Contract

Structured commands return:

```json
{
  "ok": true,
  "data": {}
}
```

Failures return:

```json
{
  "ok": false,
  "error": {
    "code": "SOME_CODE",
    "message": "..."
  }
}
```

`compact` defaults to plain text unless `--json` is requested.

## Board Discipline

- Do not jump from `board create` straight to coding.
- Use atoms to frame the board before implementation.
- Use `line select` to commit a mainline.
- For non-trivial work, create one `*.baseline.*` artifact before treating the draft as real.
- Use that baseline to expose pressure early instead of trying to imagine the whole system correctly in one pass.
- Treat `proof record` as a real move, not as a note.
- If validation reveals defects, create `finding` atoms and let them threaten the affected line or goal.
- A passing proof can automatically neutralize matching finding threats on the same target.

## Dict

Each board carries a local alias dictionary. Built-ins include:

- `$BOARD`
- `$META`
- `$STORE`
- `$ARTIFACTS`

This is mainly for token savings in downstream prompts and compact artifacts.

## Skills

This repository includes an installable skill:

```bash
npx skills add jixoai/emergent-thinking -a codex -a claude-code
```

## Release Flow

Release management is handled with Changesets plus npm trusted publishing.

- `pnpm changeset`: record a user-visible change
- `pnpm version-packages`: apply pending changesets to `package.json` and `CHANGELOG.md`
- `pnpm release`: publish any unpublished version already present on `main`

Operationally:

- normal feature PRs should include a `.changeset/*.md` file when they affect users
- the `Release` workflow opens or updates a release PR on `main`
- merging that PR commits the version bump and changelog
- the next `main` run publishes to npm through trusted publishing

## Inspect AI Micro-Benchmarks

For fast protocol iteration, this repository also includes an `inspect-ai` harness in [evals/inspect_ai](/Users/kzf/Dev/GitHub/jixoai-labs/emergent-thinking/evals/inspect_ai/README.md).

The canonical move-order and structure-sweep rules live in [board-protocol-rules.md](/Users/kzf/Dev/GitHub/jixoai-labs/emergent-thinking/references/board-protocol-rules.md).

Install the Python eval environment with:

```bash
pnpm inspect:sync
```

Run the shared micro-benchmark suite with:

```bash
pnpm bench:inspect:micro -- --model <provider/model>
```

This suite compares `baseline`, `sequential`, `emergent`, and `emergent_compact` on the same protocol-level dataset, using repeated epochs to measure hit rate rather than relying on a single run.

If you want to reuse your local agent provider configuration directly:

```bash
pnpm bench:inspect:micro
pnpm bench:inspect:micro -- --from claude
```

Run the local harness self-check with:

```bash
pnpm bench:inspect:test
```

Summarize the latest benchmark logs across providers with:

```bash
pnpm bench:inspect:summary
```

The summary includes per-variant token totals plus a Pareto-style comparison for `emergent_compact` versus the current `emergent` gold prompt.

## End-To-End Benchmarks

Longer end-to-end runners live under `benchmarks/` and `scripts/`.

- `pnpm bench:xiangqi:claude`
- `pnpm bench:xiangqi:claude:emergent`
- `pnpm bench:subagents:claude`
