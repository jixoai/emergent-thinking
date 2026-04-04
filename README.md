# emergent-thinking

`emergent-thinking` is a project-local CLI and skill for AI coding work.

In plain language: it forces the model to stop trying to solve everything in its head, and instead write the work down on a small local "board" inside the current project.

This is useful when you want the agent to:

- break a problem into explicit pieces
- choose one main path instead of doing random additive work
- validate early
- turn failures into tracked findings
- repair in loops instead of rewriting blindly

It is intentionally not a global MCP memory service. The current project's `cwd` is the natural scope.

## Why It Exists

Most agents fail in a predictable way:

1. they form a rough guess
2. they start coding too early
3. they discover problems late
4. they patch over the mess

`emergent-thinking` changes that order.

It gives the agent a small local protocol:

1. frame the board
2. write one bounded baseline
3. validate against reality
4. record findings and proof debt
5. repair the cheapest meaningful stage
6. repeat until converged

So the goal is not "think more". The goal is "think with a board".

## Install

Install the CLI into your project:

```bash
pnpm add -D emergent-thinking
```

Install the default skill and CLI orchestration directly:

```bash
npx emergent-thinking install
```

or:

```bash
bunx emergent-thinking install
pnpx emergent-thinking install
```

What `emergent-thinking install` does:

1. installs the bundled `emergent-thinking` skill through `skills add`
2. installs or upgrades `emergent-thinking@latest` globally
3. injects a reusable agent entrypoint for agents that expose file-based commands or prompt files
4. optionally injects a managed `<emergent-thinking>...</emergent-thinking>` prompt wrapper for agents that expose file-based instruction files

The install command is low-frequency and meant to end in a fully reproducible command. A typical resolved command looks like:

```bash
emergent-thinking install --source=jixoai/emergent-thinking --skill=emergent-thinking --global --agents=codex,claude-code --agents-system-prompt=codex
```

Useful install flags:

```bash
# Explicit target agents
npx emergent-thinking install --agents=codex,claude-code

# Skip managed prompt injection
npx emergent-thinking install --agents=codex,claude-code --agents-system-prompt=none -y

# Project-local skill install, but still global CLI install
npx emergent-thinking install --project --agents=codex

# Silent upgrade using the recorded install state
npx emergent-thinking upgrade
```

If you want to install through `skills` manually, the equivalent first step is:

```bash
npx skills add jixoai/emergent-thinking --skill emergent-thinking -g -a codex -a claude-code -y
```

After installation, you can run it with:

```bash
pnpm emergent-thinking --version
```

or:

```bash
npx emergent-thinking --version
```

Managed entrypoint targets today:

- `claude-code`: global `~/.claude/commands/emergent-thinking.md`, project `.claude/commands/emergent-thinking.md`
- `codex`: global `~/.codex/prompts/emergent-thinking.md`, project `.codex/prompts/emergent-thinking.md`
- `cline`: global `~/Documents/Cline/Workflows/emergent-thinking.md`, project `.clinerules/workflows/emergent-thinking.md`
- `gemini-cli`: global `~/.gemini/commands/emergent-thinking.toml`, project `.gemini/commands/emergent-thinking.toml`
- `opencode`: global `~/.config/opencode/commands/emergent-thinking.md`, project `.opencode/commands/emergent-thinking.md`
- `qoder`: global `~/.qoder/commands/emergent-thinking.md`, project `.qoder/commands/emergent-thinking.md`
- `cursor`: project only via `.cursor/commands/emergent-thinking.md`
- `github-copilot`: project only via `.github/prompts/emergent-thinking.prompt.md`

Managed prompt targets today:

- `amp`: global `~/.config/amp/AGENTS.md`, project `AGENTS.md`
- `claude-code`: global `~/.claude/CLAUDE.md`, project `CLAUDE.md`
- `codex`: global `~/.codex/AGENTS.md`, project `AGENTS.md`
- `cline`: global `~/Documents/Cline/Rules/emergent-thinking.md`, project `.clinerules/emergent-thinking.md`
- `firebender`: global `~/.firebender/rules/emergent-thinking.mdc`, project `.firebender/rules/emergent-thinking.mdc`
- `gemini-cli`: global `~/.gemini/GEMINI.md`, project `GEMINI.md`
- `qoder`: global `~/.qoder/AGENTS.md`, project `AGENTS.md`
- `cursor`: project only via `.cursor/rules/emergent-thinking.mdc`
- `github-copilot`: project only via `.github/copilot-instructions.md`
- `kimi-cli`: project only via `AGENTS.md`
- `opencode`: project only via `AGENTS.md`
- `warp`: project only via `AGENTS.md`

If an agent is selected in `skills add` but does not have a managed entrypoint or prompt target for the current scope, the install summary will say so explicitly instead of pretending it was configured.

## How It Works

The CLI is stateless. There is no hidden `open` session.

Every command tells the tool which board to operate on through `-s` or `--session-key`.

Example:

```bash
emergent-thinking board create -s codex/demo
```

Think of `codex/demo` as:

- `codex`: who or what is using the board
- `demo`: which task board inside this project

That board is stored locally inside the repo. Different boards can run in parallel without pretending to be the same conversation.

## The Main Idea

The model works on a board made of a few simple concepts:

- `board`: one task workspace in the current project
- `atom`: one important thing
  - example: a problem, goal, path, tool, finding, or proof
- `cell`: a connection between atoms
  - example: `targets`, `supports`, `threatens`, `uses`
- `line`: the currently selected main path
- `proof`: a real validation result, pass or fail

In human terms:

- atoms are the pieces
- cells are the relations
- the selected line is the current strategy
- proof is reality pushing back

## Quick Start

This is the shortest realistic flow.

1. Create a board.

```bash
emergent-thinking board create -s codex/demo
```

2. Write down the problem, goal, and one candidate path.

```bash
emergent-thinking atom upsert -s codex/demo -a problem/core -k problem :Current system is only a ledger.
emergent-thinking atom upsert -s codex/demo -a goal/search -k goal :Turn it into a real board-search kernel.
emergent-thinking atom upsert -s codex/demo -a path/mainline -k path :Build sparse attention search over immutable positions.
```

3. Connect them.

```bash
emergent-thinking cell upsert -s codex/demo -f problem/core -e targets -t goal/search
emergent-thinking cell upsert -s codex/demo -f path/mainline -e supports -t goal/search
```

4. Add a tool choice.

```bash
emergent-thinking atom upsert -s codex/demo -a tool/sqlite -k tool :Use SQLite for concurrent local state.
emergent-thinking cell upsert -s codex/demo -f path/mainline -e uses -t tool/sqlite
```

5. Select the main line and ask what is missing.

```bash
emergent-thinking line select -s codex/demo -a path/mainline
emergent-thinking search show -s codex/demo -d 4
```

6. When something is validated, record proof.

```bash
emergent-thinking proof record -s codex/demo -t path/mainline -v pass :Validated by review and tests.
```

7. Judge the board and compact it for the next prompt.

```bash
emergent-thinking board judge -s codex/demo
emergent-thinking compact -s codex/demo
```

## What The Phases Mean

The board moves through a small set of phases:

- `empty`: nothing useful has been defined
- `framing`: the board has some structure but no serious path yet
- `contested`: there is a path, but active threats or missing proof still block it
- `ready`: one line is coherent enough to execute
- `converged`: the line is supported and the important proof debt is closed

This is intentionally simple. The tool is trying to help the agent decide what to do next, not create a giant ontology.

## Human-Friendly Rules

If you are using this manually, the practical rules are:

- do not jump from `board create` straight into coding
- define at least one `problem` and one `goal`
- pick one `path` instead of juggling many vague ideas
- validate early
- record failed validation as a `finding`
- record successful validation as `proof`
- use `compact` to feed the board back into the next prompt

## Commands

```bash
emergent-thinking install
emergent-thinking upgrade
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

Notes:

- pass `-s` or `--session-key` on every command
- mutating commands use `@tip` by default
- `board create` is strict and returns `BOARD_ALREADY_EXISTS` if repeated

## Input Modes

The CLI supports both human-friendly flags and model-friendly JSON.

Flag mode:

```bash
emergent-thinking atom upsert -s demo/x -p @tip -a path/mainline -k path :Describe the next line.
```

JSON object mode:

```bash
emergent-thinking '{"cmd":"atom.upsert","s":"demo/x","p":"@tip","a":"path/mainline","k":"path","b":":Describe the next line."}'
```

JSON array mode:

```bash
emergent-thinking '["atom","upsert","demo/x","@tip","path/mainline","path",":Describe the next line."]'
```

JSON sequence mode:

```bash
emergent-thinking '[["atom","upsert","demo/x","@tip","goal/main","goal",":Reach the target."],["atom","upsert","demo/x","@tip","tool/sqlite","tool",":Use sqlite."],["cell","upsert","demo/x","@tip",null,"path/mainline","uses","tool/sqlite"]]'
```

Content bodies accept:

- `:literal text`
- `file:./note.md`
- `http://...`
- `https://...`

If no protocol is detected, the value is treated as literal text.

## Output Format

Successful structured commands return:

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

`compact` returns plain text by default. Use `--json` if you need structured output.

## Dict Aliases

Each board has a small local alias dictionary to save tokens in prompts and artifacts.

Built-ins:

- `$BOARD`
- `$META`
- `$STORE`
- `$ARTIFACTS`

Use:

```bash
emergent-thinking dict get-all -s codex/demo
```

## Where Data Lives

Board state is local to the current project.

In normal git repos, the tool stores data under:

```text
.git/.emergent-thinking/
```

That means:

- the state is project-scoped
- different projects do not share hidden memory
- multiple boards can exist in the same repo

## Skills

The packaged skill teaches the agent to use the board as a working loop instead of a one-shot prompt.

Install it with:

```bash
npx emergent-thinking install
```

## Release Flow

This repo uses Changesets and npm trusted publishing.

Local commands:

- `pnpm changeset`
- `pnpm version-packages`
- `pnpm release`

Expected workflow:

1. add a changeset for user-visible changes
2. merge to `main`
3. let GitHub Actions version and publish

## Benchmarks And Evaluation

Protocol micro-benchmarks live in [`evals/inspect_ai`](./evals/inspect_ai/README.md).

Reference rules live in [`references/board-protocol-rules.md`](./references/board-protocol-rules.md).

Longer end-to-end runners live under `benchmarks/` and `scripts/`.

Useful commands:

- `pnpm bench:inspect:micro`
- `pnpm bench:inspect:summary`
- `pnpm bench:xiangqi:claude`
- `pnpm bench:xiangqi:claude:emergent`
- `pnpm bench:subagents:claude`
