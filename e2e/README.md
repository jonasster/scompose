# End-to-end tests (Playwright)

These tests drive the real editor in a browser against a real server with an empty database. They complement the unit tests (`pnpm test`).

| Test | What it checks |
| --- | --- |
| `a11y.spec.ts` | Automated accessibility scan (axe-core, WCAG 2.2 A and AA) with reduced motion: every lesson of the README demo course in each course style (and Signal light), a course with every block and question type, each before and after opening expanders and answering, and the editor's main screens and dialogs. `A11Y_REPORT=1 npx playwright test e2e/a11y.spec.ts` writes `test-results/a11y-report.txt` instead of failing. |
| `keyboard.spec.ts` | Keyboard: Tab through every lesson of a course with every block and question type, and the started quiz. Every stop must be visible, outside hidden content and show a focus indicator, and Tab must reach every control. |
| `every-block.spec.ts` | The whole flow: sign in, create a course, insert **every block in the insert menu**, autosave, preview (every block renders), export SCORM 1.2 and 2004 through the export dialog (including the accessibility gate). Each package then runs in a fake LMS page that records the SCORM API calls; the test fails on any browser error. |
| `fixes.spec.ts` | The edit lock between two tabs of one author (banner and take-over), deleting a comment thread on a removed block, and labeled-graphic cards (empty markers hidden, a card near the edge stays inside the image). |
| `landing.spec.ts` | The public landing page: sign-in links, language switch, the hero animation's pause button, the reduced-motion version, the Moodle progress simulator (locks, failed and passed quiz, SCORM 1.2 and 2004 values), and deep links while signed out. |
| `portability.spec.ts` | Moving courses: download a course file from the dashboard, import it as a new course (file, alt text and bytes match, the image shows), a file that is not a zip is refused without leaving a course behind, and a duplicated course owns its files. |
| `translate.spec.ts` | Translation: download XLIFF from the Translate dialog (rich text as placeholders, no links in the file), load a translated file, and check the translated copy (language, title, tags and links back in place) while the original is unchanged; a file from another course is refused without creating anything. |
| `styles.spec.ts` | Course styles: switch a course to Signal (light) in Course settings, check the editor canvas, the learner preview and the accent swap, that the package holds only the style's fonts, and switch back to Campus. A message to inspect reveals its red flags, and its link is never a real link. |

## Run

```bash
pnpm e2e            # builds the player and editor, then runs the tests
npx playwright test # runs the tests against the last build
npx playwright show-report
```

- **Browser:** Playwright's own Chromium. Install it once with `npx playwright install chromium`. To use another Chromium build instead, set `PW_CHROMIUM` to its executable. On the Windows development PC that is the headless shell already in `%LOCALAPPDATA%\ms-playwright`.
- **Server:** Playwright starts its own server on port 3398, with data in `e2e/.data` (emptied before each run, git-ignored). The test admin account is defined in `playwright.config.ts`.
- **Failures:** each failure leaves a trace in `test-results/`. Open it with `npx playwright show-trace <path>`.

New block types are covered automatically, because the main test walks the block catalogue (`packages/schema/src/catalog.ts`).
