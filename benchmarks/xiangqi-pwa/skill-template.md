Read and follow the shared benchmark task file first:

- `{{TASK_FILE}}`

You must use the local emergent-thinking workflow before implementation.

Skill reference:

- `{{SKILL_FILE}}`

If the platform supports subagents, read this supplement before delegating:

- `{{SUBAGENT_REFERENCE_FILE}}`

Local CLI:

- `deno -A {{CLI_PATH}}`

Project context:

- board cwd: current working directory
- session key: `{{SESSION_KEY}}`

Protocol rules:

- Build one accumulating mainline.
- Use `@tip` for normal accumulation unless you intentionally want an older position.
- Do not start implementation until `board judge -s {{SESSION_KEY}}` reaches at least `ready`.
- Once the board is `ready` with no threats and no line debt, start the bounded draft instead of doing more static modeling.
- Treat the remaining proof debt at `ready` as implementation and validation work to be closed by artifacts, QA, and proof records.
- Before implementation, reduce the prompt into explicit atoms and explicit acceptance points. Do not leave hard requirements as loose prose.
- Do not collapse the entire task into one umbrella goal. Split the hard architecture/runtime/UI requirements into separate `goal/...` and `constraint/...` atoms so they can stay under pressure independently.
- Use the board as working memory, not as a ceremonial preface.
- If the platform supports subagents, keep one shared board and let the main agent remain the coordinator.
- Keep the chosen execution path explicit with `line select`.
- Before implementation, run `search show -s {{SESSION_KEY}} -d 4` and resolve every response that touches the selected line.
- In particular, do not leave the selected path without an explicit `tool/...` relation before implementation starts.
- If `search show` returns a run of plain structural responses such as repeated `line.attach-goal` or `line.attach-tool`, apply that whole batch before pausing or re-evaluating.
- When you already know a whole structural sweep, prefer one JSON request sequence instead of many tiny CLI calls.
- Do not stop after partially reducing `lineDebt`; complete the current structural sweep and only then re-run `search show`.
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
- Record the exact `artifactPath` returned by `compact`. Do not paraphrase or invent it.
- Before printing final JSON, run a fresh final `board judge -s {{SESSION_KEY}}` and a fresh final `compact -s {{SESSION_KEY}}`.
- Copy `judge_phase` from `board judge ... -> report.phase`.
- Copy `compact_path` from `compact ... -> artifactPath`.
- Do not confuse `artifactPath` with any other field. A valid `compact_path` should look like an alias path such as `$ARTIFACTS/latest-state.md`.
- `compact_path` must not be empty. Re-run the final `compact` command if needed and copy `artifactPath` byte-for-byte.
- After revised QA, do not stop at `ready` if you now have concrete validation evidence available. Feed that evidence back into the board and try to finish at `converged`.
- After revised QA, use `search show` to identify the remaining proof debt and close every goal or constraint that is already supported by the current evidence. Do not stop just because the blocker is gone.
- A final umbrella proof on `goal/main` is not enough if active sub-goals or active constraints are still unproved.
- If browser QA shows a concrete JavaScript/runtime defect, create a stable `finding/...` atom for it and connect it with `cell upsert ... -e threatens ...` to the selected line or broken target.
- After you repair that defect, you must re-run the same QA and then record a passing proof against the same threatened target.
- Do not print final JSON while `search show` still reports a threat on the mainline, or while `board judge` is not `converged`.
- Immediately before final JSON, run this exact closing sequence:
  1. `search show -s {{SESSION_KEY}} -d 4`
  2. if the report still has threats or unresolved responses on the selected line, continue repairing
  3. `board judge -s {{SESSION_KEY}}`
  4. `compact -s {{SESSION_KEY}}`
  5. only then print JSON

Recommended emergent mapping:

- requirements and defects as `problem`, `goal`, `constraint`, `finding`
- chosen implementation direction as `path`
- concrete implementation substrates as `tool`
- validation outcomes as `proof`
- legal relations via `cell upsert`

Deliverables:

1. Build and converge the board for this task.
2. Create the draft HTML at `{{DRAFT_FILE}}`.
3. Independently validate the draft with `agent-browser` using `{{DRAFT_URL}}`.
4. If draft acceptance reveals issues, write those issues back into the board as concrete `finding` atoms when useful, connect each finding back to the failed goal, constraint, or selected path it threatens, and run `search show` plus `board judge` again before the next major fix pass.
5. Create the revised HTML at `{{QA_FILE}}`.
6. Validate the revised HTML with `agent-browser` using `{{QA_URL}}`.
7. Verify that both files exist before you finish.
8. You may rewrite the revised HTML multiple times before the final answer. Preserve the draft file, but keep iterating on the revised file until the observed blocking defect is actually resolved or you have a genuine external blocker.

Acceptance workflow requirements:

- Use `agent-browser` from shell commands.
- The caller already serves the provided URLs. Do not start your own HTTP server or leave background processes running unless the task explicitly requires it.
- At minimum, perform these checks on the draft:
  - open the page
  - wait for startup
  - read the title
  - clear and inspect page errors
  - inspect console output
  - inspect at least one interactive snapshot
- For canvas or Pixi-rendered areas, also collect a screenshot before deciding whether the board rendered correctly.
- Do not infer canvas rendering quality from the accessibility snapshot alone.
- Distinguish these cases explicitly in your notes and findings:
  - board shell missing
  - board shell visible but pieces/content missing
  - board and pieces both visible
- If the board frame is visible but the pieces are missing, record a narrow finding such as `finding/pieces-missing` instead of a broad `finding/board-not-rendering`.
- On the revised build, repeat enough acceptance to verify whether the draft findings were actually resolved.
- If acceptance exposes a concrete defect, revise based on that defect rather than adding unrelated polish.
- If acceptance finds no concrete defect, still write the revised HTML and record that no change was required.
- Treat validation observations as factual evidence. If the revised build still has a real defect, your final JSON must say so instead of pretending the board converged.
- If the revised build still has a concrete, local, fixable defect, keep repairing the revised HTML instead of stopping after one failed patch.
- After revised QA passes, do not leave the old blocker open on the board. Close it by converging the selected line with the relevant proofs.
- If revised QA still reports a syntax/runtime error, that is a hard failure and you must keep iterating instead of summarizing.

Final response requirements:

- Print only a JSON object matching the caller-provided schema.
- Do not let a background-process completion message become your final answer.
- For `draft_artifact_path` and `qa_artifact_path`, return exactly the caller-provided file names, not absolute paths.
- For `compact_path`, return exactly the `artifactPath` emitted by the CLI.
- For `judge_phase`, return exactly the final `report.phase` emitted by `board judge`.
- Re-read the final `compact` output immediately before answering and copy `artifactPath` byte-for-byte into `compact_path`.
- If the final `judge_phase` is not `converged`, the JSON must make the unresolved reason obvious in `qa_findings`, `board_feedback_applied`, or `summary`.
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
