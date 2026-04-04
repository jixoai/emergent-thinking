Read these files first:

- `{{TASK_FILE}}`
- `{{SKILL_FILE}}`
{{SUBAGENT_REFERENCE_SECTION}}

Local CLI:

- `deno -A {{CLI_PATH}}`

Board context:

- session key: `{{SESSION_KEY}}`
- the board already exists
- dict aliases are already preloaded for `$TASK`, `$DRAFT`, `$QA`

Current phase: `frame`

Phase goal:

- turn the board into a usable working memory for this task
- stop only when the board is truly ready for implementation

Phase rules:

- do not create or edit any HTML artifacts
- do not run `agent-browser`
- do not try to finish the whole benchmark in this phase
- build one accumulating mainline
- use `@tip` for normal accumulation
{{DELEGATION_RULES}}
- reduce the task into explicit `problem`, `goal`, `constraint`, `path`, and `tool` atoms
- if the chosen workflow is baseline-first, it is valid to stop once the board is ready for one bounded baseline pass; do not force deep post-baseline decomposition yet
- if the selected path is baseline-first, make `artifact/baseline` explicit before leaving this phase
- if the selected path is staged production, make the staged control points explicit on the board before leaving this phase:
  - `prototype/...`
  - `job/...`
  - `artifact/draft`
  - `artifact/final`
- keep the chosen execution path explicit with `line select`
- when `search show` returns one obvious sequence, apply that whole sequence before re-evaluating
- do not keep broadening the board after `board judge` reaches `ready` with no threats and no line debt
- `ARCHITECTURE.md`, `ITERATION_NOTES.md`, or other narrative notes do not satisfy the staged-production protocol by themselves

Success condition for this phase:

- `board judge -s {{SESSION_KEY}}` is `ready`
- the report shows `threats=0`
- the report attention vector shows `lineDebt=0`
- `compact -s {{SESSION_KEY}}` succeeds

Before final JSON:

1. run `board judge -s {{SESSION_KEY}}`
2. run `compact -s {{SESSION_KEY}}`
3. print only JSON

Final response requirements:

- print only a JSON object matching the caller-provided schema
- do not claim success if the board is still `empty`, `framing`, or `contested`
