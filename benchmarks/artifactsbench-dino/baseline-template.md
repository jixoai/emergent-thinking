Read and follow the shared benchmark task file first:

- `{{TASK_FILE}}`

Additional execution rules for this baseline variant:

- Do not use `emergent-thinking`, board search, or any reasoning ledger tool.
- You may use normal file-editing tools and shell tools.
- You may iterate in multiple passes, and you should.
- Before writing the draft HTML, externalize a short working model in any local scratch form you want:
  - architecture spine
  - main risks
  - draft acceptance checklist
  - a short list of verifiable checks derived from the hard requirements
- Treat the task as an explicit loop:
  - frame
  - reduce the prompt into executable checks
  - build a bounded first complete implementation
  - validate externally
  - extract concrete findings and map them back to failed checks
  - revise only against those findings
  - validate again
- Preserve the first implementation as the draft artifact, even if acceptance later reveals defects.

Deliverables:

1. Create the draft HTML at `{{DRAFT_FILE}}`.
2. Independently validate the draft with `agent-browser` using `{{DRAFT_URL}}`.
3. Write down the concrete findings from draft acceptance before revising.
4. Based only on concrete acceptance findings, create the revised HTML at `{{QA_FILE}}`.
5. Validate the revised HTML with `agent-browser` using `{{QA_URL}}`.
6. Verify that both files exist before you finish.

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
  - verify that the game can start and respond to input
- On the revised build, repeat enough acceptance to verify whether the concrete draft findings were actually resolved.
- If you find real issues, fix them in the revised HTML.
- If you do not find real issues, still write the revised HTML and report that no concrete fixes were necessary.

Final response requirements:

- Print only a JSON object matching the caller-provided schema.
- Do not let a background-process completion message become your final answer.
- For `draft_artifact_path` and `qa_artifact_path`, return exactly the caller-provided file names, not absolute paths.
- The JSON must describe:
  - the draft artifact path
  - the revised artifact path
  - the draft acceptance summary
  - the revised acceptance summary
  - the acceptance findings that drove revisions
  - the iteration notes that explain how you moved from framing to revision
  - a concise summary
