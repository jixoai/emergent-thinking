Read these files first:

- `{{TASK_FILE}}`
- `{{SKILL_FILE}}`
{{SUBAGENT_REFERENCE_SECTION}}
- `{{COMPACT_FILE}}`
- `{{SOURCE_FILE}}`

Local CLI:

- `deno -A {{CLI_PATH}}`

Board context:

- session key: `{{SESSION_KEY}}`

Current phase: `revise`

Phase goal:

- create or update the revised artifact `{{QA_FILE}}`

Revision context:

{{LATEST_QA_CONTEXT}}

Phase rules:

- revise only from concrete board findings or proofs
- do not run `agent-browser` in this phase
- do not keep broadening the board in this phase
{{DELEGATION_RULES}}
- use `{{SOURCE_FILE}}` as the implementation source and write the result to `{{QA_FILE}}`
- if the latest QA found no blocking defect, still create `{{QA_FILE}}`; in that case it may remain equivalent to the draft
- follow the skill's repair rule from `{{SKILL_FILE}}`: repair the earliest economical stage that produced the defect
- if the chosen workflow is baseline-first and the blocker exposes a bad baseline assumption, update the baseline-derived path before regenerating the revised artifact
- if helper artifacts such as prototypes, generators, or scripts exist and they are the cheapest upstream repair point, update them first, rerun them, then produce `{{QA_FILE}}`
- hand-edit `{{QA_FILE}}` directly only when the defect is clearly an assembly-only issue and repairing the upstream stage is not economical
- keep any existing helper artifacts aligned with the revised artifact when they remain part of the chosen path
- `ARCHITECTURE.md`, `ITERATION_NOTES.md`, or other narrative notes do not count as upstream repair by themselves

Before final JSON:

1. verify that `{{QA_FILE}}` exists
2. print only JSON

Final response requirements:

- print only a JSON object matching the caller-provided schema
