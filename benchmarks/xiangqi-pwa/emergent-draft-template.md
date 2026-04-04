Read these files first:

- `{{TASK_FILE}}`
- `{{SKILL_FILE}}`
{{SUBAGENT_REFERENCE_SECTION}}
- `{{COMPACT_FILE}}`

Local CLI:

- `deno -A {{CLI_PATH}}`

Board context:

- session key: `{{SESSION_KEY}}`
- the board has already been framed in an earlier phase

Current phase: `draft`

Phase goal:

- create the draft artifact `{{DRAFT_FILE}}`

Phase rules:

- do not run `agent-browser`
- do not create the revised artifact yet
- do not spend this phase on broad board restructuring
{{DELEGATION_RULES}}
- if the board somehow fell out of `ready`, only repair enough structure to return to `ready`, then start writing the draft
- use the latest compact as working memory instead of restating the full board
- this phase is successful only when the draft file exists
- if the chosen workflow is baseline-first, create at least one `*.baseline.*` artifact before prototype or generator work
- a `*.baseline.*` artifact is allowed to be rough and disposable, but it does not count as `*.prototype.*`, `*.gen.*`, or the final draft artifact
- after the baseline exists, use it to refine the board with concrete keep-vs-replace pressure before finishing the draft
- for non-trivial tasks, do not treat `{{DRAFT_FILE}}` as the first concrete implementation artifact
- if the chosen skill explicitly introduces extra helper artifacts such as `*.prototype.*`, `*.gen.*`, scripts, or notes, they are allowed only when they reduce entropy for this task
- do not create helper artifacts just to satisfy ceremony
- `ARCHITECTURE.md`, `ITERATION_NOTES.md`, or other narrative notes do not automatically count as progress unless they materially change the next implementation move

Implementation constraints:

- keep the draft as the first bounded implementation pass
- preserve the task requirements from `{{TASK_FILE}}`
- you may use multiple file writes and bounded iterations to reach the draft
- if the baseline reveals that one slice is already good, preserve it and rebuild only the failing slices

Before final JSON:

1. verify that `{{DRAFT_FILE}}` exists
2. print only JSON

Final response requirements:

- print only a JSON object matching the caller-provided schema
