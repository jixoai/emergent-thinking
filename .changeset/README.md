# Changesets

This folder stores release intents for `emergent-thinking`.

Local flow:

1. Run `pnpm changeset`
2. Commit the generated markdown file with your code change
3. Merge to `main`

GitHub flow:

1. The `Release` workflow updates or creates a version PR from pending changesets
2. Merging that PR updates `package.json` and `CHANGELOG.md`
3. The next `main` run publishes through npm trusted publishing
