# SCOmposer

An authoring tool for interactive online courses. Authors build lessons from ready-made blocks, preview them on any screen, and download a **SCORM 1.2** or **SCORM 2004 (4th edition)** package that runs in Moodle or any other LMS.

SCOmposer was built at Aalborg University for its course teams, where teaching runs in Moodle, and is shared under the [MIT license](LICENSE) so others can run their own. It is **self-hosted**: you install it on a server you control, and courses, media and accounts stay with you.

- 30 block types, with more than 50 variants in the insert menu: text and layout, media (upload or YouTube, Vimeo, Panopto, Kaltura), interactive blocks (accordion, tabs, flashcards, labeled graphic, process, timeline, interactive video, branching scenarios) and eight question types, as knowledge checks or graded quizzes with question banks.
- Preview on desktop, tablet and phone. What authors see in the editor is what learners get.
- Review links for subject experts (comments without an account), an accessibility check, version history, edit locks, a shared block library.
- Course styles, an organisation brand with an optional admin lock, and Danish and English in the editor and in courses.
- Tracking: completion, score and pass/fail, resume, and each graded answer, through the standard SCORM API.

## Quick start (Docker)

```bash
git clone <this repository> scomposer
cd scomposer
cp .env.example .env          # set ADMIN_EMAIL, and ADMIN_PASSWORD or leave it empty for a random one
docker compose up -d --build
```

Open http://localhost:3311 and sign in at `/login`. There is no public sign-up: admins create the other accounts under **Users**. See [docs/SELF-HOSTING.md](docs/SELF-HOSTING.md) for HTTPS, backups, updates, Node without Docker, and Cloudflare Workers.

## Develop

Requires Node 22+ and pnpm 10.

```bash
pnpm install
cp apps/server/.env.example apps/server/.env
pnpm dev          # builds the player, then starts the API (:3001) and the editor (:5173)
```

Open http://localhost:5173. If `ADMIN_PASSWORD` is empty, a random password is printed once to the server console on first start.

```bash
pnpm test         # unit and API tests
pnpm typecheck
pnpm e2e          # end-to-end tests in a browser (see e2e/README.md)
```

## Make it yours

| What | Where |
| --- | --- |
| Brand colours (Campus style, brand lock) | A JSON file set with `BRAND_FILE`, see [brands/README.md](brands/README.md) |
| Embeddable tools allowed in the embed block | `EMBED_SITES` in `packages/schema/src/embed.ts` |
| Landing page text (Danish and English) | `apps/editor/src/landing/copy.ts`, screenshots in `apps/editor/public/landing/` |
| Link to your fork on the landing page | `SOURCE_URL` |
| Font pairs | `packages/fonts/src/index.ts` (self-hosted from Fontsource, OFL) |

## How it fits together

A course is **one versioned JSON document** (`packages/schema`). The same React **player** renders it in the editor canvas, in preview and inside exported packages.

| Path | What |
| --- | --- |
| `packages/fonts` | The typefaces, self-hosted from Fontsource under the OFL. Exports embed only the fonts a course uses |
| `packages/schema` | Zod schemas for courses, lessons and blocks; the block catalogue; migrations; course styles; brand; embed allow-list |
| `packages/scorm` | LMS adapters (1.2, 2004, local), suspend-data encoding, manifest generator, zip packager |
| `packages/player` | Learner runtime: outline, progress, continue gates, quiz engine, resume, labels. `pnpm build:player` produces `dist/player.js` and `player.css`, which go into every package |
| `apps/server` | Hono API with Drizzle: accounts, courses, media uploads, sharing, review links, streamed SCORM export. Runs on Node (SQLite and disk) and on Cloudflare Workers (D1 and R2) |
| `apps/editor` | React editor and the public landing page |

### What the LMS receives

- **Completion:** a share of lessons finished, all quizzes passed, or both (chosen per course).
- **Score and pass/fail:** the average of the best attempt at each quiz.
- **Resume:** `suspend_data` (compressed, kept under the 4096-character SCORM 1.2 limit) and the lesson location.
- **Answers:** each graded question in `cmi.interactions.n`.

Testing in Moodle: [docs/MOODLE-TEST.md](docs/MOODLE-TEST.md) has a checklist and the activity settings that work.

## Course styles

Each course has a style (Course settings → Design) that sets typography, palette, layout and motion together. Authors can switch at any time; the content stays the same.

| Style | For | Typefaces |
| --- | --- | --- |
| **Campus** | Your organisation's look: brand colours and a font pair. The only style allowed under the brand lock | Barlow, Geist, Inter pairs |
| **Folio** | Reading-heavy courses: numbered sections and figures, notes in the margin | Newsreader + Public Sans |
| **Field guide** | Procedures and safety: numbered step cards, caution signs (ISO 7010 colours) | Archivo + Atkinson Hyperlegible Next |
| **Signal** | IT security awareness: dark by default, coaching feedback on decisions | IBM Plex Sans + IBM Plex Mono |
| **Poster** | Campaigns and onboarding: bold colour bands, answers as tiles | Bricolage Grotesque + Instrument Sans |

The registry is `packages/schema/src/styles.ts` and the CSS is in `packages/player/src/styles/`. Every accent colour of a style reaches 4.5:1 contrast on that style's page (a unit test checks them).

## Contributing

Issues and pull requests are welcome, see [CONTRIBUTING.md](CONTRIBUTING.md).
