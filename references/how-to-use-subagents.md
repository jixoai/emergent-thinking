# How To Use Subagents

Use this supplement only when the current agent platform actually supports subagents.  
If subagents are unavailable, ignore this file and stay in the normal single-agent loop.

Canonical move-order and structure-sweep semantics still come from:

- `references/board-protocol-rules.md`

## Core Idea

The board stays shared, but the responsibility does not.

- The main agent coordinates.
- Worker subagents execute bounded slices.
- `SuperAgent` critiques from outside the local implementation momentum.

Do not turn subagents into a role-playing exercise. Use them because they increase search coverage, validation coverage, or delivery speed.

## Performance Model

Subagents can improve wall-clock performance, but they do not magically improve every task.

- They help when the board already has clean slices that can run in parallel.
- They help when those slices have low integration coupling.
- They help when each slice has a local acceptance surface instead of requiring full-system interpretation.
- They help when the main bottleneck is evidence gathering, validation, or bounded implementation.
- They usually do not help when the board is still vague, the mainline is unstable, or one architectural decision blocks everything else.

Think of subagents as widening the search frontier, not as increasing the intelligence of one move in isolation.

- Best case: faster convergence because multiple bounded checks happen at once.
- Normal case: better coverage because one worker implements while another validates and `SuperAgent` critiques.
- Worst case: slower overall progress because coordination noise exceeds the useful parallel work.

## Main Agent Responsibilities

The main agent remains responsible for the global loop:

- frame the board
- keep the selected line coherent
- decide when to delegate
- decide what evidence is strong enough to write back
- re-run `search show`, `board judge`, and `compact`
- decide whether the board is still contested or has converged

The main agent should usually be the only agent that:

- chooses or changes the mainline with `line select`
- decides whether a finding is narrow enough
- decides whether a proof is truly closed
- decides whether the final answer can be given

## Worker Subagents

Delegate only bounded work. A good subagent task should have:

- a narrow objective
- a clear deliverable
- a local acceptance check
- a clear relation back to the board

Good worker tasks:

- inspect one subsystem and return concrete findings
- validate one artifact or one acceptance slice
- implement one bounded patch
- explore one alternative path and report tradeoffs
- gather evidence for one proof target

Bad worker tasks:

- “finish the whole task”
- “decide the architecture for me”
- “just improve things”
- any task that silently changes global direction
- any task whose value only appears after a large, coupled integration pass
- any task whose acceptance can only be judged at full-system scope

## Delegation Gate

Before spawning subagents, the main agent should be able to answer "yes" to all three:

1. Is the work split into genuinely parallel slices?
2. Is the integration coupling low enough that the main agent can reconcile results cheaply?
3. Can each slice be accepted locally with concrete evidence?

If any answer is "no", stay single-agent.

This is the default rule:

- clear parallel slices
- low integration coupling
- localized acceptance

Without all three, delegation usually adds noise faster than it adds coverage.

## Shared Board Protocol

The board may be shared, but coordination must still be explicit.

- The main agent should tell each subagent which target the work maps to:
  - `goal/...`
  - `constraint/...`
  - `path/...`
  - `finding/...`
  - `proof` target
- The main agent should prefer stable ids before delegation.
- A subagent should not change the selected line unless explicitly told to do so.
- If multiple subagents may touch the board, each one should stay inside its assigned slice.
- When there is any conflict, the main agent reconciles it before continuing the loop.
- A worker should not "complete" a `line.structure-sweep` by attaching already-covered goals. If the board exposes explicit missing coverage, treat that list as exact.

In practice, the safest default is:

- workers may inspect freely
- workers may validate freely
- workers may propose board updates
- the main agent decides which updates become canonical

If the platform and workflow are stable enough to let workers write directly to the shared board, keep that write scope narrow and predeclared.

## SuperAgent

`SuperAgent` is special.

- It should read the board, compact, judge output, and maybe the task prompt.
- It should avoid deep immersion in the main implementation context.
- Its job is not to patch code first.
- Its job is to detect blind spots caused by local momentum.

Ask `SuperAgent` for:

- architectural alternatives
- hidden coupling
- overfitting to the current draft
- missing acceptance slices
- false convergence
- places where the board is too coarse or too vague

Do not let `SuperAgent` directly mutate the board by default.  
The main agent should translate useful critique into:

- a new `goal/...`
- a sharper `constraint/...`
- a narrower `finding/...`
- a competing `path/...`
- a proof challenge that must be closed

## Recommended Delegation Pattern

1. Main agent frames the board and selects a line.
2. Main agent inspects `search show` and `board judge`.
3. Main agent applies the delegation gate:
   - parallel slices are clear
   - integration coupling is low
   - acceptance is localizable
4. If yes:
   - send bounded implementation or validation slices to worker subagents
   - send a read-only reflection request to `SuperAgent`
5. Collect results.
6. Main agent writes back only the results that survive scrutiny.
7. Re-run `search show` and `board judge`.
8. Either repair, widen, or converge.

## What Subagents Should Return

Prefer concrete outputs over essays.

Good return payloads:

- specific finding ids to create or update
- exact proof targets that now have evidence
- artifact paths
- test or QA observations
- suggested board deltas
- one recommended next move with reason

Avoid returning:

- long generic summaries
- architecture opinions without relation to board atoms
- unverifiable claims of completion

## When Not To Use Subagents

Do not delegate just because the platform allows it.

Avoid subagents when:

- the task is already narrow
- the board is still too vague to split cleanly
- the bottleneck is a single critical design decision
- the slices are tightly coupled through one evolving integration surface
- the only meaningful acceptance is whole-system acceptance
- the extra coordination cost is higher than the likely gain

If delegation does not improve coverage, speed, or evidence quality, keep the loop single-agent.
