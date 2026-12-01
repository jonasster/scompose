# Changelog

What changed in each release of Scompose (called Scoob in 0.3.0 and SCOmposer up to 0.2.0). The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/): until 1.0, a minor version (0.x) may change things you rely on, and those changes are listed under **Changed**.

Each release is published as a Docker image, `ghcr.io/jonasster/scompose:<version>` (0.3.0: `ghcr.io/jonasster/scoob`; up to 0.2.0: `ghcr.io/jonasster/scomposer`). Database changes are applied when the server starts, so updating is: back up, pull the new image, start it (see [docs/SELF-HOSTING.md](docs/SELF-HOSTING.md#update)).

## [Unreleased]

### Changed

- New logo: the Scompose mark from toodls.dev, a small course workshop, replaces the three stacked blocks in the app bar, on the sign-in and landing pages, as the favicon and in the README banner.

## [0.4.0] - 2026-12-01

A new name again: Scoob is now Scompose, with a new repository and Docker image.

### Changed

- Scoob is now called **Scompose**. The app, the landing page, the docs and the packages (`@scompose/*`) use the new name.
- The repository moved to https://github.com/jonasster/scompose (the old addresses redirect), and from 0.4.0 the Docker image is `ghcr.io/jonasster/scompose`. The images `ghcr.io/jonasster/scoob` and `ghcr.io/jonasster/scomposer` stay up but get no new versions: take the new `docker-compose.yml`, or change `image:` in yours, to keep getting updates.
- Course files are now named `*.scompose.zip` (format `scompose-course`), and XLIFF exports name the course `scompose:course:<id>`. Files made under Scoob or SCOmposer still import.
- Docker Compose: the project is called `scompose` and the pin is `SCOMPOSE_VERSION` (`SCOOB_VERSION` and `SCOMPOSER_VERSION` still work). The data volume keeps its name, `scomposer_scomposer-data`. Because the project name changed again, stop the old container once before you start the new one: `docker compose -p scoob down` (or `-p scomposer` if you skipped 0.3.0; this keeps the volume), then `docker compose up -d`.

## [0.3.0] - 2026-11-30

A new name: SCOmposer is now Scoob, with a new repository and Docker image.

### Changed

- SCOmposer is now called **Scoob**, one of the Toodls tools for Moodle (https://toodls.dev). The app, the landing page, the docs and the packages (`@scoob/*`) use the new name.
- The repository moved to https://github.com/jonasster/scoob (the old address redirects), and from 0.3.0 the Docker image is `ghcr.io/jonasster/scoob`. The old image, `ghcr.io/jonasster/scomposer`, stays up but gets no new versions: take the new `docker-compose.yml`, or change `image:` in yours, to keep getting updates.
- Course files are now named `*.scoob.zip`, and XLIFF exports name the course `scoob:course:<id>`. Course files and translations made before the rename still import.
- Docker Compose: the project is called `scoob` and the pin is `SCOOB_VERSION` (`SCOMPOSER_VERSION` still works). The data volume keeps its old name, `scomposer_scomposer-data`, so your courses stay where they are. Because the project name changed, stop the old container once before you start the new one: `docker compose -p scomposer down` (this keeps the volume), then `docker compose up -d`.

## [0.2.0] - 2026-11-28

A new editor: the Scompose look, text typed straight onto the lesson, and settings that fit the choice.

### Added

- **Edit text on the canvas.** Type headings, paragraphs, statements, quotes, list items, captions, labels, margin notes and process and timeline steps where they are, in the course's own style. A small toolbar appears over selected text; Enter moves from a heading to its text, Escape leaves the text. The side panel keeps every field.
- **Partial credit** for quiz questions (an option per quiz): a partly right answer counts for part of the points and is reported to the LMS as a decimal result in SCORM 1.2 and 2004.
- **A block picker with search** (Danish and English names, Enter inserts the first match), arrow keys, an icon per block, the blocks you used last, and one Columns entry that asks for the widths next.
- **Duplicate a lesson** from its menu in the outline, and **fold sections** of the outline away.
- **Take a block out of the columns** it sits in.
- The Course menu opens each part of Course settings directly (details, design, progress and LMS, sharing), and a course owner can change a co-author's role in place.

### Changed

- The editor uses the Scompose brand: ink on chalk, the stacked-blocks logo, Instrument Sans, and the tomato button for the main action of a screen.
- Fewer buttons on screen. In the top bar, Comments and History are under **Review**, and Settings, Media and Translate under **Course**. Blocks and lessons have a "⋯" menu for less frequent actions. The outline has one **+ Add** menu.
- Block settings use controls that fit the choice: picture tiles for layouts and question types, segments for short choices, switches for on/off, steppers with units for numbers, and an Accessibility section that says when alt text, captions or a transcript are missing.
- The scenario editor's scene form: an outcome in its colours, choices as cards you can drag, and New scene / New ending buttons beside "Goes to".

### Fixed

- An open block picker showed the insert buttons below it through its list.
- In a new lesson or quiz, typing a name added to "Lesson" or "Quiz" instead of replacing it.

## [0.1.0] - 2026-11-27

The first public release.

### Authoring

- Lessons built from 30 block types with more than 50 variants: text and layout (headings, statements, quotes, lists, columns, tables, code), media (images, galleries, video by upload or from YouTube, Vimeo, Panopto and Kaltura, audio with transcripts, file downloads, embeds from an approved list of tools), and interactive blocks (accordion, tabs, flashcards, labeled graphic, process, timeline, charts, interactive video, branching scenarios, margin notes, lesson at a glance, a message to inspect).
- Eight question types, as ungraded knowledge checks or in graded quizzes: single and multiple choice, true/false, fill in the blanks, matching, ordering, hotspot, and drag and drop. Feedback per answer, question banks, attempts and a pass mark.
- Preview on desktop, tablet and phone, undo and redo, autosave, and moving or copying blocks between lessons and courses.
- An accessibility check for alt text, captions, heading order, contrast, labels and titles, with a warning before export.

### Course teams

- Sharing with other authors as editor or viewer, edit locks with take-over, version history with restore.
- Review links: subject experts open the course without an account and comment on blocks; authors reply and resolve.
- A shared block library for blocks and whole lessons, with their media.
- Course files: download a course with its media as one file and import it into another Scompose install.
- Translation with XLIFF 1.2: download the course's text for any translation tool and load the translation back as a copy of the course.

### Look

- Five course styles (Campus, Folio, Field guide, Signal with a light version, Poster), each with its own fonts and accent palette.
- Your organisation's colours from a brand file, and an admin lock that keeps courses on brand.
- Editor and courses in Danish and English.

### LMS

- SCORM 1.2 and SCORM 2004 (4th edition) packages, chosen per export, that also open offline.
- Completion (lessons, quizzes or both), score and pass/fail, resume, and each graded answer as a SCORM interaction. Tested in Moodle.

### Running it

- One Node.js server with SQLite and a media folder: Docker image for amd64 and arm64, plain Node.js, or Cloudflare Workers with D1 and R2.
- Accounts created by admins only (no public sign-up), sign-in throttling, and password change and reset.
- Tested with unit tests and end-to-end browser tests, including an automated accessibility scan (WCAG 2.2 A and AA) of every block in every course style and a keyboard pass.

[Unreleased]: https://github.com/jonasster/scompose/compare/v0.4.0...HEAD
[0.4.0]: https://github.com/jonasster/scompose/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/jonasster/scompose/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/jonasster/scompose/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/jonasster/scompose/releases/tag/v0.1.0
