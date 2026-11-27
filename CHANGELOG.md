# Changelog

What changed in each release of SCOmposer. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/): until 1.0, a minor version (0.x) may change things you rely on, and those changes are listed under **Changed**.

Each release is published as a Docker image, `ghcr.io/jonasster/scomposer:<version>`. Database changes are applied when the server starts, so updating is: back up, pull the new image, start it (see [docs/SELF-HOSTING.md](docs/SELF-HOSTING.md#update)).

## [Unreleased]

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
- Course files: download a course with its media as one file and import it into another SCOmposer install.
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

[Unreleased]: https://github.com/jonasster/scomposer/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/jonasster/scomposer/releases/tag/v0.1.0
