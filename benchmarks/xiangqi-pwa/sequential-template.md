Read and follow the shared benchmark task file first:

- `{{TASK_FILE}}`

You must use the local sequential-thinking workflow before implementation.

Skill reference:

- `{{SKILL_FILE}}`

Local CLI:

- `deno -A {{CLI_PATH}}`

Project context:

- session cwd: current working directory
- session key: `{{SESSION_KEY}}`

Protocol rules:

- Create the session once, then keep appending thoughts to the same session.
- Use sequential thoughts as your working memory for the loop, not as a ceremonial preface.
- Capture the architecture spine, hard constraints, main risks, and the current implementation hypothesis in the session.
- Turn hard requirements into explicit, verifiable checks before implementation. Do not treat them as vague reminders.
- If you discover that an earlier thought is wrong, add a revision thought instead of silently replacing it.
- If you want an alternative line of reasoning, add a branch thought instead of mixing alternatives together.
- Do not start implementation until `session judge -s {{SESSION_KEY}}` reports `readyForExecution: true`.
- Treat development as an explicit loop:
  - frame in the session
  - extend the thought sequence until the checks and path are coherent
  - implement a bounded draft
  - validate externally
  - add more thoughts or revisions from real findings, explicitly tied to failed checks or broken paths
  - re-judge
  - revise
- Run `compact -s {{SESSION_KEY}}` before the draft implementation pass.
- Record the exact `artifactPath` returned by `compact`. Do not paraphrase or invent it.
- Before printing final JSON, run a fresh final `session judge -s {{SESSION_KEY}}` and a fresh final `compact -s {{SESSION_KEY}}`.
- Copy `judge_phase` from `session judge ... -> protocol.phase`.
- Copy `compact_path` from `compact ... -> artifactPath`.
- Do not confuse `artifactPath` with any other field. A valid `compact_path` should look like an alias path such as `$ARTIFACTS/latest-state.md`.

Deliverables:

1. Build and complete the sequential thought session for this task.
2. Create the draft HTML at `{{DRAFT_FILE}}`.
3. Independently validate the draft with `agent-browser` using `{{DRAFT_URL}}`.
4. If draft acceptance reveals issues, add those findings back into the session as new thoughts, revisions, or branches before the next major fix pass, and state which requirement check each finding invalidated.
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
  - clear and inspect page errors
  - inspect console output
  - inspect at least one interactive snapshot
- On the revised build, repeat enough acceptance to verify whether the draft findings were actually resolved.
- If acceptance exposes a concrete defect, revise based on that defect rather than adding unrelated polish.
- If acceptance finds no concrete defect, still write the revised HTML and record that no change was required.

Final response requirements:

- Print only a JSON object matching the caller-provided schema.
- Do not let a background-process completion message become your final answer.
- For `draft_artifact_path` and `qa_artifact_path`, return exactly the caller-provided file names, not absolute paths.
- For `compact_path`, return exactly the `artifactPath` emitted by the CLI.
- For `judge_phase`, return exactly the final `protocol.phase` emitted by `session judge`.
- The JSON must describe:
  - the draft artifact path
  - the revised artifact path
  - the session key
  - the compact artifact path
  - the final judge phase
  - the draft acceptance summary
  - the revised acceptance summary
  - which thought feedback was applied after acceptance
  - the acceptance findings that drove revisions
  - a concise summary
