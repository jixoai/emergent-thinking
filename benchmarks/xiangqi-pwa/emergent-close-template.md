Read these files first:

- `{{TASK_FILE}}`
- `{{SKILL_FILE}}`
{{SUBAGENT_REFERENCE_SECTION}}
- `{{COMPACT_FILE}}`
- `{{QA_FILE}}`

Local CLI:

- `deno -A {{CLI_PATH}}`

Board context:

- session key: `{{SESSION_KEY}}`

Current phase: `close`

Phase goal:

- validate the revised artifact with real browser observations
- write the result back into the board
- converge the board if the blocker is gone

Required validation target:

- revised file: `{{QA_FILE}}`
- revised URL: `{{QA_URL}}`

Phase rules:

- use `agent-browser` from shell commands
- do not edit `{{QA_FILE}}` in this phase
- repeat enough acceptance to verify whether the revised build actually fixed the last blocker
{{DELEGATION_RULES}}
- if a blocker remains, record it as a factual finding
- if the blocker is gone, run `search show` and record the passing proofs needed to close the selected line, every evidenced goal, and every evidenced constraint that is still in proof debt
- do not pretend the board converged if the revised build still has a real defect
- `ready` is not the stopping condition for this phase. If the blocker is gone but proof debt remains, keep closing proof debt until the board is truly `converged` or you hit a genuine evidence gap.

Before final JSON:

1. run revised browser QA
2. write findings or proofs back into the board
3. run `search show -s {{SESSION_KEY}} -d 4`
4. if proof debt remains for goals or constraints already covered by current evidence, record the missing proofs now
5. run `board judge -s {{SESSION_KEY}}`
6. run `compact -s {{SESSION_KEY}}`
7. print only JSON

Final response requirements:

- print only a JSON object matching the caller-provided schema
- keep `qa_acceptance_summary`, `qa_findings`, and `board_feedback_applied` factual
- if the revised build still has a blocking defect, make that obvious in the JSON
- do not leave `compact_path` empty; copy the final `artifactPath` from the last `compact` call byte-for-byte
- do not describe the board as done if `judge_phase` is only `ready` while current QA evidence obviously supports more proof closure
