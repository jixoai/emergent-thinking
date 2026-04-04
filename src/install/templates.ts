import type { KnownCommandAgentId } from "./types.js";

const COMMAND_MARKER = "<!-- emergent-thinking:managed-command -->";
const COMMAND_DESCRIPTION = "Force emergent-thinking workflow for the given task";

export function getManagedCommandMarker() {
  return COMMAND_MARKER;
}

export function renderManagedCommand(agentId: KnownCommandAgentId) {
  const toolLine =
    agentId === "claude-code"
      ? "Use the installed `emergent-thinking` skill together with the local `emergent-thinking` CLI."
      : "Use the installed `emergent-thinking` skill and the local `emergent-thinking` CLI.";

  return `---
description: ${COMMAND_DESCRIPTION}
argument-hint: [task]
---
${COMMAND_MARKER}

${toolLine}

Task:
$ARGUMENTS

Requirements:
1. Do not solve the task freehand. Use emergent-thinking as the working protocol.
2. Frame or reuse a board in the current project before substantial edits.
3. Write the key problem, goal, path, tool choice, findings, and proof debt onto the board.
4. Let validation results drive the next move. Record failed checks as findings and passed checks as proof.
5. Iterate until the task converges or you hit a real blocker.
6. If the task argument is empty, ask for it before proceeding.

Start by restating the task, then enter the emergent-thinking workflow and keep the board updated while you work.
`;
}

export function renderGlobalPromptBlock() {
  return `<emergent-thinking>
For coding and repository work, default to the installed emergent-thinking skill plus the local emergent-thinking CLI instead of freeform implementation.

Required workflow:
1. Frame or reuse a board before major edits.
2. Write down the current problem, the goal, and one bounded path.
3. Validate early, record failures as findings, and record successful checks as proof.
4. Repair the cheapest meaningful stage, then loop until the board converges.

If the task is trivial or purely conversational, you may answer directly.
</emergent-thinking>
`;
}
