# Contributing

Thanks for helping. Bug reports, fixes, new blocks and translations are all welcome.

## Before you open a pull request

```bash
pnpm install
pnpm typecheck
pnpm test
pnpm e2e        # optional, needs Playwright's Chromium: npx playwright install chromium
```

- Keep the editor and the player in Danish and English: user-facing text lives in `apps/editor/src/i18n.tsx` and `packages/player/src/labels.ts`.
- A new block type needs a schema (`packages/schema/src/blocks.ts`), an entry in the block catalogue (`catalog.ts`), a form in the editor and a view in the player. The end-to-end test inserts every block in the catalogue, so it covers new blocks automatically.
- Changes to the course format need a migration in `packages/schema`, so existing courses keep opening.
- If a change alters how the editor or a course style looks, run `pnpm readme:images` to refresh the README screenshots and the landing page's pictures of the editor (the demo course is in `docs/readme/fixture`).
- Exported packages must keep working offline and inside an LMS iframe: no requests to outside servers from the player.

## Reporting a security problem

Please do not open a public issue. See [SECURITY.md](SECURITY.md) for how to report it privately.
