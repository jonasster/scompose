## What this changes

<!-- What and why, in a few sentences. Link the issue if there is one. -->

## How it was checked

- [ ] `pnpm typecheck` and `pnpm test` pass
- [ ] `pnpm e2e` passes (CI runs it too)
- [ ] Text that users see is in Danish and English (`apps/editor/src/i18n.tsx`, `packages/player/src/labels.ts`)
- [ ] If the course format changed: a migration in `packages/schema`, so existing courses still open
- [ ] If the look changed: `pnpm readme:images` refreshed the README and landing page screenshots
- [ ] Exported packages still make no requests to outside servers

## Screenshots

<!-- For changes you can see: before and after. -->
