# emergent-thinking

`emergent-thinking` is a CLI-first, project-local thinking ledger for multi-agent architecture work.

## Install

```bash
pnpm add -D emergent-thinking
```

## Publish Readiness

- Package version is initialized at `0.0.0`.
- `npm publish` will build automatically through `prepack`.
- Package contents are limited by the `files` field in `package.json`.

## Core Commands

```bash
emergent-thinking context show
emergent-thinking session ensure --session-key codex/run-1
emergent-thinking thought append --session-key codex/run-1 < payload.json
emergent-thinking compact --session-key codex/run-1
```

## Skills

This repository includes installable skills under `skills/`.

```bash
npx skills add jixoai/emergent-thinking -a codex -a claude-code
```
