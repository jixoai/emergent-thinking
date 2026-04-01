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

## CI/CD

- CI runs on pushes and pull requests through `.github/workflows/ci.yml`.
- npm publish is wired through `.github/workflows/release.yml`.
- The publish workflow is designed for npm trusted publishing from GitHub Actions.
- In npm package settings, the trusted publisher workflow filename should be `release.yml`.
- The trusted publisher environment name should be `npm-release`.
- The publish workflow intentionally avoids `workflow_dispatch` and `workflow_call`, because npm validates the calling workflow identity for trusted publishing.
- The release tag should match `package.json#version`, either as `1.2.3` or `v1.2.3`.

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
