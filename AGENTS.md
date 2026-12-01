# AGENTS.md

## Verification Commands (Single-File / Scoped)
- **Lint:** `<e.g. npx eslint path/to/file.ts>`
- **Typecheck:** `<e.g. npx tsc --noEmit>`
- **Single Test:** `<e.g. npx vitest run path/to/file.test.ts>`

## Golden Exemplars (Mimic These Patterns)
- **API / Handler:** `<e.g. src/app/api/health/route.ts>`
- **UI Component:** `<e.g. src/components/Button.tsx>`
- **Test File:** `<e.g. tests/example.test.ts>`

## Repo Rules
- Keep stack-specific rules in `.agents/rules/*.md` with `trigger: glob`.
- Use `graphify` / LSP before opening files; never edit lockfiles directly.
