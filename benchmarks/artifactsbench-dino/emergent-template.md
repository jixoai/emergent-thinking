Read and follow the shared benchmark task file first:

- `{{TASK_FILE}}`

You must use the local emergent-thinking workflow before implementation.

Skill reference:

- `{{SKILL_FILE}}`

{{SUBAGENT_REFERENCE_SECTION}}

Local CLI:

- `deno -A {{CLI_PATH}}`

Project context:

- board cwd: current working directory
- session key: `{{SESSION_KEY}}`

Protocol rules:

- If the board does not exist yet, create it first.
- Build one accumulating mainline.
- Use `@tip` for normal accumulation unless you intentionally want an older position.
{{DELEGATION_RULES}}
- Before implementation, reduce the prompt into explicit atoms and explicit acceptance points.
- Split the hard mechanics, rendering, progression, robustness, and UX requirements into separate `goal/...` and `constraint/...` atoms.
- Keep the chosen execution path explicit with `line select`.
- Before implementation, run `search show -s {{SESSION_KEY}} -d 4` and resolve every response that touches the selected line.
- Once the board is `ready` with no threats and no line debt, stop framing and start the bounded draft.
- Treat the remaining proof debt at `ready` as implementation and validation work to be closed by artifacts, QA, and proof records.
- Treat development as an explicit loop:
  - frame the board
  - choose the line
  - inspect threats and proof debt
  - implement a bounded draft
  - validate externally
  - feed concrete findings back into the board
  - re-judge
  - revise
- Run `compact -s {{SESSION_KEY}}` before the draft implementation pass.
- Before printing final JSON, run a fresh final `board judge -s {{SESSION_KEY}}` and a fresh final `compact -s {{SESSION_KEY}}`.
- Copy `judge_phase` from `board judge ... -> report.phase`.
- Copy `compact_path` from `compact ... -> artifactPath`.
- `compact_path` must be copied byte-for-byte from the final `compact` result. An empty string is invalid.
- If validation finds a real defect, create or preserve a narrow `finding/...` atom and connect it with `cell upsert ... -e threatens ...` to the broken path or target.
- After fixing a defect, re-run the same validation and then record a passing proof against the previously threatened target.
- Do not print final JSON while `search show` still reports a threat on the mainline, or while `board judge` is not `converged`.

Deliverables:

1. Build and converge the board for this task.
2. Create the draft HTML at `{{DRAFT_FILE}}`.
3. Independently validate the draft with `agent-browser` using `{{DRAFT_URL}}`.
4. Feed the concrete draft findings back into the board before the next major implementation pass.
5. Create the revised HTML at `{{QA_FILE}}`.
6. Validate the revised HTML with `agent-browser` using `{{QA_URL}}`.
7. Verify that both files exist before you finish.

Acceptance workflow requirements:

- Use `agent-browser` from shell commands.
- The caller already serves the provided URLs. Do not start your own HTTP server or leave background processes running unless the task explicitly requires it.
- At minimum, perform these checks on the draft:
  - open the page
  - wait for startup
  - read the title
  - inspect console output
  - inspect at least one interactive snapshot
  - capture at least one screenshot
  - verify that the game can actually start and respond to input
- Distinguish these cases explicitly in your notes and findings:
  - shell/UI visible but game loop not running
  - game loop running but controls broken
  - controls work but obstacles/score/progression missing
  - core loop is actually playable
- On the revised build, repeat enough acceptance to verify whether the draft findings were actually resolved.
- If acceptance exposes a concrete defect, revise based on that defect rather than adding unrelated polish.
- If acceptance finds no concrete defect, still write the revised HTML and record that no change was required.
- If revised QA still reports a runtime, gameplay, or input defect, keep iterating instead of pretending the board converged.

Final response requirements:

- Print only a JSON object matching the caller-provided schema.
- Do not let a background-process completion message become your final answer.
- For `draft_artifact_path` and `qa_artifact_path`, return exactly the caller-provided file names, not absolute paths.
- For `compact_path`, return exactly the `artifactPath` emitted by the CLI.
- For `judge_phase`, return exactly the final `report.phase` emitted by `board judge`.
- Immediately before final JSON, re-read the final `compact` output and paste `artifactPath` into `compact_path` without paraphrasing.
- If the final `judge_phase` is not `converged`, make the unresolved blocker obvious in `qa_findings`, `board_feedback_applied`, or `summary`.
- The JSON must describe:
  - the draft artifact path
  - the revised artifact path
  - the board session key
  - the compact artifact path
  - the final board judge phase
  - the draft acceptance summary
  - the revised acceptance summary
  - which board feedback was applied after acceptance
  - the acceptance findings that drove revisions
  - a concise summary
