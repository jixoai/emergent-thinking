Read these files first:

- `{{TASK_FILE}}`
- `{{SKILL_FILE}}`
{{SUBAGENT_REFERENCE_SECTION}}
- `{{COMPACT_FILE}}`
- `{{DRAFT_FILE}}`

Local CLI:

- `deno -A {{CLI_PATH}}`

Board context:

- session key: `{{SESSION_KEY}}`

Current phase: `draft-qa`

Phase goal:

- validate the draft artifact with real browser observations
- write that reality back into the board

Required validation target:

- draft file: `{{DRAFT_FILE}}`
- draft URL: `{{DRAFT_URL}}`

Phase rules:

- use `agent-browser` from shell commands
- do not edit the draft file in this phase
- do not create the revised artifact in this phase
{{DELEGATION_RULES}}
- treat browser observations as facts, not guesses
- if you observe a concrete defect, create or preserve a narrow `finding/...` and connect it back to the broken `goal/...` or `path/...`
- if a checked requirement passes, still record a concrete `proof` so the board advances
- this phase is successful only if you add real board evidence based on external validation

Minimum acceptance steps:

- open the page
- wait for startup
- inspect the title
- inspect console output
- inspect at least one interactive snapshot
- for Pixi or canvas surfaces, also collect a screenshot before deciding whether the board really rendered

Before final JSON:

1. run enough browser QA to produce factual evidence
2. write that evidence back into the board
3. print only JSON

Final response requirements:

- print only a JSON object matching the caller-provided schema
- keep `draft_acceptance_summary`, `qa_findings`, and `board_feedback_applied` factual
- if no blocking defect is found, say so plainly and record the passing evidence you wrote back into the board
