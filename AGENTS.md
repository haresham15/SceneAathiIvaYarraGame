# AGENTS.md

## Verification Commands (Single-File / Scoped)
- **Lint:** `npx prettier --check path/to/file.ts` (project has no ESLint; Prettier is the formatter)
- **Typecheck:** `npm run typecheck`
- **Single Test:** `npx vitest run tests/clash.test.ts`

## Golden Exemplars (Mimic These Patterns)
- **API / Handler:** `src/engine/ClashController.ts` (pure-TS engine module; no React in src/engine)
- **UI Component:** `src/components/PauseAndBossCurtain.tsx`
- **Test File:** `tests/clash.test.ts`

## Repo Rules
- Keep stack-specific rules in `.agents/rules/*.md` with `trigger: glob`.
- Use `graphify` / LSP before opening files; never edit lockfiles directly.
- Full gate before claiming done: `npm run build && npm test`.
