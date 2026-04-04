# Inspect AI Eval Harness

This directory contains the fast-iteration evaluation layer for `emergent-thinking`.

It is intentionally separate from the TypeScript CLI:

- the CLI remains the project-local board engine
- `inspect-ai` runs controlled model evaluations against stable datasets
- both sides meet through explicit protocol cases and scorers

## Install

```bash
cd evals/inspect_ai
uv sync
```

## What It Tests

The first task suite is `protocol_micro`.

It is a direct-model micro-benchmark for the core move-ordering rules:

- `line.reselect` when a better path clearly dominates
- `line.structure-sweep` when the selected line is structurally incomplete

The suite compares four prompt strategies over the same dataset:

- `protocol_micro_baseline`
- `protocol_micro_sequential`
- `protocol_micro_emergent`
- `protocol_micro_emergent_compact`

## Run

Run all four variants against one model:

```bash
cd evals/inspect_ai
uv run inspect eval \
  tasks/protocol_micro.py@protocol_micro_baseline \
  tasks/protocol_micro.py@protocol_micro_sequential \
  tasks/protocol_micro.py@protocol_micro_emergent \
  tasks/protocol_micro.py@protocol_micro_emergent_compact \
  --model <provider/model> \
  --display plain
```

From the repository root:

```bash
pnpm bench:inspect:micro -- --model <provider/model>
```

Use your local Codex provider config automatically:

```bash
pnpm bench:inspect:micro
```

Use your local Claude provider config automatically:

```bash
pnpm bench:inspect:micro -- --from claude
```

Summarize the latest `protocol_micro` logs across providers:

```bash
pnpm bench:inspect:summary
```

The summary reports:

- per-variant score
- per-variant token totals
- pairwise Pareto-style verdicts
- whether `emergent_compact` dominates, regresses, or merely trades off against the current `emergent` gold prompt

You can still override the model explicitly:

```bash
pnpm bench:inspect:micro -- --model openai/gpt-5.4 --model-base-url http://localhost:20002/openai/v1
```

Run a single variant with more repeats:

```bash
cd evals/inspect_ai
uv run inspect eval \
  tasks/protocol_micro.py@protocol_micro_emergent \
  --model <provider/model> \
  --epochs 5 \
  --epochs-reducer at_least_1 \
  --display plain
```

Run one specific sample:

```bash
cd evals/inspect_ai
uv run inspect eval \
  tasks/protocol_micro.py@protocol_micro_emergent \
  --model <provider/model> \
  --sample-id reselect_stable_beats_risky \
  --display plain
```

## Environment

Set the API key for the provider you want to test, for example:

```bash
export ANTHROPIC_API_KEY=...
export OPENAI_API_KEY=...
export GEMINI_API_KEY=...
```

## Notes

- The scorer is intentionally strict: it scores only exact semantic matches.
- Repeats are handled with Inspect `epochs`, so you can measure hit rate instead of a single lucky run.
- This layer is for fast protocol iteration. End-to-end agent benchmarks still belong in the main benchmark scripts.
- The root wrapper can resolve provider credentials from `~/.codex/config.toml` or `~/.claude/settings.json` so you do not need to paste secrets into this repository.

## Local Self-Check

Run the local Python checks with:

```bash
uv sync --group dev
uv run pytest
```
