---
name: emergent-thinking-v4
description: Experimental staged-production variant of emergent-thinking. Use the board to force prototype -> generator jobs -> assemble -> test loops instead of writing the final artifact too early.
---

# Emergent Thinking V4

This is an experimental A/B variant of `emergent-thinking`.

The goal is not to think longer. The goal is to change production order.

Do not rush from framing into the final artifact.
For non-trivial coding tasks, force this staged workflow:

0. Analyze the problem and acceptance targets.
1. Write a prototype.
2. Write generator jobs.
3. Run the generators.
4. Assemble the final artifact.
5. Test, record findings, and route back to the correct stage.

Canonical rule source:

- `references/board-protocol-rules.md`

## Why This Variant Exists

The normal board workflow improves explicit attention.
This variant additionally improves production reliability by lowering entropy in what gets written first.

The intended effect is:

- requirements become explicit before code
- structure appears before detail
- code generators appear before final code
- final files are assembled from lower-risk intermediate work
- defects route back to the correct stage instead of corrupting the final artifact directly

## When To Use

Use this variant when:

- the task is large enough to derail if the model writes the final artifact too early
- the final file would be expensive to untangle once it becomes chaotic
- the task naturally decomposes into UI shell, worker logic, engine logic, adapters, tests, or build steps
- subagents may help with bounded code generation or validation slices
- you want to compare staged production against direct implementation

Do not use this variant for tiny edits or one-function fixes.

## Core Discipline

- One board per project/session.
- Prefer one accumulating mainline.
- Default to `@tip` unless you intentionally want an older position.
- Treat active `goal/...` and `constraint/...` atoms as mandatory frontier.
- Treat external validation as higher quality than internal narration.
- Do not treat the final artifact as the first draft.
- Do not skip the prototype stage for non-trivial work.
- Do not skip the generator stage just because the model feels confident.
- The final artifact is not the working memory. The board, prototype files, and generator files are the working memory.
- The main agent owns line selection, acceptance interpretation, and final convergence decisions.

## Staged Production Loop

### Stage 0: Frame

Reduce the task into explicit atoms before writing implementation files.

At minimum, make these explicit on the board:

- `problem/...`
- `goal/...`
- `constraint/...`
- `path/...`
- `tool/...`
- `test/...` when the task clearly implies distinct validation slices

Also make the acceptance surface explicit:

- what must render
- what must execute
- what must remain isolated
- what must be validated externally

Do not begin implementation while the selected line still has structural debt.

### Stage 1: Prototype

Write a prototype artifact before writing formal implementation.

Use file names like:

- `index.prototype.html`
- `app.prototype.ts`
- `worker.prototype.ts`
- `engine.prototype.ts`

Prototype rules:

- prototypes may use pseudocode, placeholders, fake data, or simplified flow
- prototypes should express structure, flow, boundaries, and assembly plan
- prototypes should be readable by another agent later
- prototypes should reduce ambiguity, not pretend to be production-ready
- prototypes should describe how the system is assembled in process order

The prototype should answer:

- what are the major modules
- what inputs and outputs exist
- what runtime boundaries exist
- what gets generated versus hand-assembled
- what tests or browser checks must eventually pass

If the task is a single-file app, the prototype should still exist.
It can be a process-oriented outline inside `index.prototype.html` or `index.prototype.ts`.

### Stage 2: Generator Jobs

Do not jump straight from prototype to the final artifact.
For non-trivial tasks, generator jobs are mandatory.
Write bounded generator jobs that produce formal code.

Use file names like:

- `index.job-ui.gen.ts`
- `index.job-worker.gen.ts`
- `index.job-engine.gen.ts`
- `index.job-audio.gen.ts`
- `index.compose.gen.ts`

Generator rules:

- each job owns one bounded slice
- each job should have a narrow responsibility
- each job should read clear inputs and emit predictable outputs
- each job should be easy to rerun after a finding
- jobs may generate partial code, partial markup, data structures, or composed bundles
- jobs are allowed to emit final-language code; they are not the final answer themselves
- at least one `*.gen.*` file must exist before the final artifact is written
- for single-file deliverables, at least one generator must either emit the final file directly or emit formal fragments that are assembled later
- if the task is large, prefer several narrow jobs over one monolithic generator

Use subagents here only if the slices are clearly bounded and orthogonal.
The main agent must keep the board coherent.

### Stage 3: Generate

Run the generator jobs and produce formal artifacts.

Examples:

- generated partials
- generated source files
- generated sections for a final single-file app
- a direct generator for the final single-file app, such as `index.compose.gen.ts`

Generated files should be treated as machine-produced material that can be inspected, rerun, or replaced.

Do not hand-edit generated output immediately unless:

- the generator is obviously not worth fixing
- the assembly cost is lower than generator repair
- the issue is local and does not justify another generation pass

If no `*.gen.*` file exists yet, generation has not happened.

### Stage 4: Assemble

The main agent reads the prototype and generated outputs, then assembles the final artifact.

Examples:

- `index.html`
- `app.ts`
- `worker.ts`

Assembly rules:

- prefer assembly from generated slices over fresh free-writing
- if a compose generator already exists and is good enough, use it
- if manual assembly is cheaper and clearer, do it explicitly
- keep the board aware of which path produced the final artifact
- manual assembly is allowed only after at least one `*.gen.*` stage has already happened for the task

The final artifact should be the lowest-entropy version of the work, not the first place where the design became concrete.

### Stage 5: Validate And Route Back

Run tests, browser checks, runtime checks, or benchmark checks.
Record findings narrowly.
Then route the repair to the correct stage:

- requirement misunderstanding -> back to Stage 0
- structural ambiguity -> back to Stage 1
- code generation defect -> back to Stage 2
- generation output issue -> back to Stage 3
- assembly issue -> back to Stage 4
- new external defect -> record finding first, then route to the correct earlier stage

Do not repair everything directly in the final artifact by default.
Repair the stage that produced the defect when that is still economical.

## Board Expectations For This Variant

Treat the board as the production control plane.

Useful atom patterns:

- `prototype/main`
- `prototype/ui-shell`
- `prototype/worker-flow`
- `job/ui`
- `job/worker`
- `job/engine`
- `job/compose`
- `artifact/draft`
- `artifact/final`
- `test/browser`
- `test/runtime`
- `test/unit`

Useful relation patterns:

- `path/... supports prototype/...`
- `prototype/... informs job/...`
- `job/... generates artifact/...`
- `artifact/... supports goal/...`
- `test/... proves goal/...`
- `finding/... threatens job/...`
- `finding/... threatens artifact/...`
- `finding/... threatens path/...`

Use short stable ids.

## Minimal Loop For V4

1. Create the board:
   - `emergent-thinking board create -s <agent>/<run>`
2. Frame the task into explicit atoms and choose the mainline.
3. Write the prototype artifact.
4. Update the board so the prototype is explicit in the working memory.
5. Write bounded generator jobs.
6. Run those jobs to produce formal code.
7. Assemble the final artifact from generated slices.
8. Validate externally.
9. Record findings and proofs on the board.
10. Route the repair to the earliest economical stage.
11. Repeat until the board reaches `converged`.

## Hard Stop Rules

- For non-trivial tasks, do not write the final artifact before a prototype exists.
- For non-trivial tasks, do not let the final artifact be the first concrete implementation of the design.
- For non-trivial tasks, do not write the final artifact before at least one `*.gen.*` job exists and has been run.
- Do not skip directly from `framing` to `index.html`, `app.ts`, or equivalent final files.
- Do not skip directly from `*.prototype.*` to the final artifact.
- If a generator job created the broken output, prefer repairing the generator job over hand-patching the final file.
- If a prototype was too vague to prevent the defect, improve the prototype before generating again.
- After any external failure, create or preserve a narrow `finding/...` atom.
- Connect that `finding/...` back to the broken `job/...`, `artifact/...`, `goal/...`, or selected path.
- After a fix, rerun the same validation before closing the finding.
- Do not claim convergence while any blocking finding still threatens the selected line.
- Do not claim convergence while proof debt remains on evidenced goals or constraints.

## Subagent Policy

If subagents are available, they are allowed mainly in two places:

- Stage 2: bounded generator jobs
- Stage 5: bounded validation, critique, or narrow debugging

Do not delegate these responsibilities away from the main agent:

- final line selection
- prototype coherence
- final assembly decision
- proof closure
- convergence decision

The main agent remains the system integrator.

## Practical Heuristics

- If the task is a large single-file app, use a single prototype file plus several generator jobs.
- If the task is backend-heavy, the prototype should focus on request flow, state flow, and adapter boundaries.
- If the task is UI-heavy, the prototype should focus on visible regions, runtime ownership, interaction flow, and responsive structure.
- If the model is tempted to write final code immediately, force one process-oriented prototype pass first.
- If a stage already produced stable output, do not rewrite it from scratch without a concrete reason.
- If the cheapest repair is local manual assembly, do that and record why.
- If the cheapest repair is to rerun generation, do not manually patch around the generator defect.

## Anti-Patterns

- Treating the prototype as decorative instead of informative.
- Writing `*.prototype.*` files that are already pseudo-final and provide no structural reduction.
- Writing `*.gen.*` jobs that are really just final business logic disguised as generators.
- Skipping generation because the model feels confident.
- Dumping all implementation into one generator job when orthogonal slices exist.
- Using subagents for architecture ownership instead of bounded slices.
- Repairing repeated generator defects only in the final artifact.
- Ending on a clean-looking final file while the board still shows unresolved findings or proof debt.
