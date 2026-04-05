# Contributing

This document covers contribution work that should not live in the main README:

- how to reproduce benchmarks
- how to iterate on the skill and protocol
- how to change behavior by editing prompt-layer files only

## Contribution Focus

This repository has three main layers:

1. philosophy and protocol:
   - [skills/emergent-thinking/references/board-protocol-rules.md](./skills/emergent-thinking/references/board-protocol-rules.md)
2. skill behavior:
   - [skills/emergent-thinking/SKILL.md](./skills/emergent-thinking/SKILL.md)
   - [skills/emergent-thinking/references/how-to-use-subagents.md](./skills/emergent-thinking/references/how-to-use-subagents.md)
3. CLI and storage engine:
   - `src/**`

Do not change the CLI just because you want different agent behavior.

If the board model and commands are still correct, prefer changing the prompt layer first.

## Changing Behavior With Prompt Files Only

Many behavior changes should be done without touching TypeScript.

Start here:

- [skills/emergent-thinking/SKILL.md](./skills/emergent-thinking/SKILL.md)
- [skills/emergent-thinking/references/board-protocol-rules.md](./skills/emergent-thinking/references/board-protocol-rules.md)
- [skills/emergent-thinking/references/how-to-use-subagents.md](./skills/emergent-thinking/references/how-to-use-subagents.md)

Good prompt-layer changes:

- tighten move order
- change framing discipline
- change when the agent is allowed to delegate
- change how baseline-first execution is explained
- change compaction guidance
- change proof / finding discipline

When prompt-only changes are enough, keep the CLI unchanged and validate through benchmarks.

Change the CLI only when the existing board protocol cannot express the behavior you need cleanly.

## Benchmarks

There are two benchmark layers.

### 1. Inspect AI Micro-Benchmarks

These are for fast protocol iteration.

Reference:

- [evals/inspect_ai/README.md](./evals/inspect_ai/README.md)

Typical commands:

```bash
pnpm bench:inspect:micro
pnpm bench:inspect:summary
```

Use this layer when:

- you changed `SKILL.md`
- you changed `board-protocol-rules.md`
- you changed compact prompt structure
- you want hit-rate style feedback before running expensive end-to-end tests

### 2. End-To-End Coding Benchmarks

These are for real agent behavior on harder tasks.

Reference:

- [benchmarks/xiangqi-pwa/README.md](./benchmarks/xiangqi-pwa/README.md)

Typical commands:

```bash
pnpm bench:xiangqi:claude
pnpm bench:xiangqi:claude:emergent
pnpm bench:xiangqi:claude:single-agent
pnpm bench:xiangqi:claude:subagents
pnpm bench:xiangqi:claude:emergent -- --skill=v5
```

Use this layer when:

- you changed the staged workflow
- you changed validation / revision rules
- you changed subagent guidance
- you changed the CLI in a way that affects real task execution

## What To Measure

Do not judge a run only by "did it finish".

Look at:

- score or acceptance quality
- token cost
- whether the task was reduced into explicit checks before coding
- whether failed validation produced real findings
- whether later passes actually repaired those findings
- whether subagents improved coverage or only added coordination cost

## Basic Workflow

1. Decide which layer you are changing:
   - prompt only
   - protocol rules
   - CLI / storage engine
2. Make the smallest change that can express the new behavior.
3. Run the smallest benchmark layer that can falsify the change.
4. If the result is promising, run the harder benchmark layer.
5. Update docs when the operating model changed.

## Local Verification

For code changes:

```bash
pnpm ts
pnpm test
pnpm build
npm pack --dry-run
```

For prompt-only changes, the benchmark run is usually more important than the TypeScript toolchain, but if you changed repository docs or packaging metadata it is still worth running the local checks above before release.
