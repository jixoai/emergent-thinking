# Xiangqi Claude Benchmark

This benchmark compares three Claude variants against the same shared task file:

- `baseline`: no emergent-thinking workflow
- `sequential`: must use the local `sequential-thinking` skill and CLI before implementation
- `emergent`: must use the local `emergent-thinking` skill and CLI before implementation

For subagent-specific evaluation, the staged emergent verifier can now run in two delegation modes:

- `single-agent`
- `subagents`

Both variants:

- read the same shared task from [task.md](/Users/kzf/Dev/GitHub/jixoai-labs/emergent-thinking/benchmarks/xiangqi-pwa/task.md)
- are expected to iterate in multiple passes
- should reduce hard requirements into explicit checks before implementation
- must produce two HTML artifacts
  - draft: first bounded implementation pass
  - revised: result after external acceptance with `agent-browser`
- must treat acceptance findings as the driver for revision, not as ceremonial post-processing
- should map observed findings back to the failed checks or broken execution path

Run the benchmark locally with:

```bash
pnpm bench:xiangqi:claude
```

Run only the emergent-thinking verification path with:

```bash
pnpm bench:xiangqi:claude:emergent
```

Run the staged verifier explicitly without subagents:

```bash
pnpm bench:xiangqi:claude:single-agent
```

The default `emergent-thinking` skill now uses the baseline-first loop directly, so the standard single-agent runner already exercises the promoted `v5` behavior.

Run the staged verifier with subagents enabled in the prompt:

```bash
pnpm bench:xiangqi:claude:subagents
```

The emergent verification runner is now staged instead of one-shot:

- `frame`: reduce the task into board structure until `board judge` is `ready`
- `draft`: create the first bounded HTML artifact
- `draft-qa`: validate the draft with real `agent-browser` observations and write evidence back into the board
- `revise`: create or update the revised HTML artifact from the latest board feedback
- `close`: validate the revised build, then either converge or loop back into another `revise`

`revise -> close` can repeat up to 3 times. The runner, not Claude, decides whether the loop converged or failed.

When the current agent platform supports subagents, the emergent prompts also allow bounded delegation under one shared board and one coordinating main agent.

The runner creates a temp workspace and prints a JSON summary with:

- workspace paths
- draft and revised artifact paths
- per-phase Claude result envelopes
- per-phase structured-output verification
- board state snapshots captured at phase gates
- loop attempt decisions and blocking QA signals

The runner now exits non-zero when critical verification checks fail, for example:

- claimed artifact paths do not match the caller-provided file names
- frame does not actually reach `ready` with zero threats and zero line debt
- a QA phase does not move the board or record explicit external evidence
- `compact_path` does not match the actual CLI `artifactPath`
- `judge_phase` does not match the actual `board judge` report
- the final board phase is not `converged`
