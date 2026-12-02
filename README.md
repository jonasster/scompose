<p align="center">
  <img src="docs/images/banner.png" alt="Scompose, part of Toodls. Blocks in. SCORM out. Self-hosted authoring for interactive e-learning: SCORM 1.2 and 2004, tested in Moodle, runs on Docker, Node or Cloudflare Workers, MIT licence. Moodle gets a SCORM activity (course.zip)." width="100%">
</p>

<p align="center">
  <a href="https://github.com/jonasster/scompose/actions/workflows/ci.yml"><img src="https://github.com/jonasster/scompose/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-ff5a36" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/SCORM-1.2%20%7C%202004-2b4bff" alt="SCORM 1.2 and 2004">
  <img src="https://img.shields.io/badge/tested%20in-Moodle-3ddbb0" alt="Tested in Moodle">
  <img src="https://img.shields.io/badge/self--hosted-Docker%20%7C%20Node%20%7C%20Workers-ffc93c" alt="Self-hosted with Docker, Node or Cloudflare Workers">
</p>

<p align="center">
  <a href="#quick-start-docker">Quick start</a> ·
  <a href="#course-styles">Course styles</a> ·
  <a href="docs/SELF-HOSTING.md">Self-hosting</a> ·
  <a href="brands/README.md">Your brand</a> ·
  <a href="CONTRIBUTING.md">Contributing</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="SECURITY.md">Security</a>
</p>

Scompose is an authoring tool for interactive online courses. Authors build lessons from ready-made blocks, preview them on any screen, and download a **SCORM 1.2** or **SCORM 2004 (4th edition)** package that runs in Moodle or any other LMS.

It was built at Aalborg University for its course teams, where teaching runs in Moodle, and is shared under the [MIT license](LICENSE) so others can run their own. It is **self-hosted**: you install it on a server you control, and courses, media and accounts stay with you.

<p align="center">
  <img src="docs/images/editor.jpg" alt="The editor: the course outline on the left, a lesson in the middle with one block selected, and that block's settings on the right." width="100%">
  <br><sub>The editor: outline, lesson and block settings. The canvas uses the same player learners get.</sub>
</p>

## What you get

<table>
  <tr>
    <td width="62%" valign="top">

**Lessons from blocks.** 30 block types with more than 50 variants: text and layout, media (upload, or YouTube, Vimeo, Panopto and Kaltura), accordion, tabs, flashcards, labeled graphic, process, timeline, interactive video, branching scenarios, and eight question types as knowledge checks or graded quizzes with question banks.

**Made for course teams.** Preview on desktop, tablet and phone. Send review links to subject experts, who comment without an account. An accessibility check, version history, edit locks and a shared block library. Translate a course with XLIFF in any translation tool, and move courses between installs as course files.

**Your look.** Five course styles, your organisation's colours from a [brand file](brands/README.md), and an admin lock that keeps courses on brand. Danish and English in the editor and in courses.

**Tracking that works in the LMS.** Completion (lessons, quizzes or both), score and pass/fail, resume where the learner left off, and each graded answer, through the standard SCORM API.

**Runs anywhere.** Docker, plain Node.js with SQLite, or Cloudflare Workers with D1 and R2.

</td>
    <td width="38%" align="center" valign="top">
      <img src="docs/images/phone.jpg" alt="A branching scenario lesson on a phone, in the Poster style." width="260">
      <br><sub>A branching scenario on a phone</sub>
    </td>
  </tr>
</table>

## Course styles

Each course has a style (Course settings → Design) that sets typography, palette, layout and motion together. Authors can switch at any time and the content stays the same. Here is the same lesson in all five:

<table>
  <tr>
    <td width="33%" valign="top"><img src="docs/images/style-campus.jpg" alt="The same lesson in the Campus style."><br><b>Campus</b><br><sub>Your organisation's look: brand colours and a font pair. The only style allowed under the brand lock.<br><i>Barlow, Geist or Inter pairs</i></sub></td>
    <td width="33%" valign="top"><img src="docs/images/style-folio.jpg" alt="The same lesson in the Folio style."><br><b>Folio</b><br><sub>Reading-heavy courses: numbered sections and figures, notes in the margin.<br><i>Newsreader + Public Sans</i></sub></td>
    <td width="33%" valign="top"><img src="docs/images/style-field.jpg" alt="The same lesson in the Field guide style."><br><b>Field guide</b><br><sub>Procedures and safety: numbered step cards, caution signs in ISO 7010 colours.<br><i>Archivo + Atkinson Hyperlegible Next</i></sub></td>
  </tr>
  <tr>
    <td width="33%" valign="top"><img src="docs/images/style-signal.jpg" alt="The same lesson in the Signal style."><br><b>Signal</b><br><sub>IT security awareness: dark by default (with a light version), coaching feedback on decisions.<br><i>IBM Plex Sans + IBM Plex Mono</i></sub></td>
    <td width="33%" valign="top"><img src="docs/images/style-poster.jpg" alt="The same lesson in the Poster style."><br><b>Poster</b><br><sub>Campaigns and onboarding: bold colour bands, statements as posters, answers as tiles.<br><i>Bricolage Grotesque + Instrument Sans</i></sub></td>
    <td width="33%" valign="top"><img src="apps/editor/public/landing/scenario.webp" alt="The scenario editor: a map of scenes connected by choices, leading to three endings."><br><b>Branching scenarios</b><br><sub>Drawn as a map of scenes, choices and endings. Each choice can give points and feedback.</sub></td>
  </tr>
</table>

The registry is `packages/schema/src/styles.ts` and the CSS is in `packages/player/src/styles/`. Every accent colour of a style reaches 4.5:1 contrast on that style's page (a unit test checks them).

## Quick start (Docker)

```bash
git clone https://github.com/jonasster/scompose.git
cd scompose
cp .env.example .env          # set ADMIN_EMAIL, and ADMIN_PASSWORD or leave it empty for a random one
docker compose pull           # the published image (ghcr.io/jonasster/scompose), for amd64 and arm64
docker compose up -d          # or: docker compose up -d --build, to build it from source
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
pnpm readme:images  # recaptures the README screenshots into docs/images
```

## Make it yours

| What | Where |
| --- | --- |
| Brand colours (Campus style, brand lock) | A JSON file set with `BRAND_FILE`, see [brands/README.md](brands/README.md) |
| Embeddable tools allowed in the embed block | `EMBED_SITES` in `packages/schema/src/embed.ts` |
| Landing page text (Danish and English) | `apps/editor/src/landing/copy.ts`, screenshots in `apps/editor/public/landing/` |
| Link to your fork on the landing page | `SOURCE_URL` |
| "Part of Toodls" link on the landing and sign-in pages | `HUB_URL` (empty hides it) |
| Keep your copy out of search results | `NOINDEX=true` (an `X-Robots-Tag` header on every response) |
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

## Contributing

Issues and pull requests are welcome, see [CONTRIBUTING.md](CONTRIBUTING.md).
