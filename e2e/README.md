# End-to-end tests (Playwright)

These tests drive the real editor in a browser against a real server with an empty database. They complement the unit tests (`pnpm test`).

| Test | What it checks |
| --- | --- |
| `a11y.spec.ts` | Automated accessibility scan (axe-core, WCAG 2.2 A and AA) with reduced motion: every lesson of the README demo course in each course style (and Signal light), a course with every block and question type, each before and after opening expanders and answering, and the editor's main screens, its open Review and Course menus, its dialogs (each settings tab), the scenario editor (diagram and list), and the canvas while text is being edited. `A11Y_REPORT=1 npx playwright test e2e/a11y.spec.ts` writes `test-results/a11y-report.txt` instead of failing. |
| `keyboard.spec.ts` | Keyboard: Tab through every lesson of a course with every block and question type, and the started quiz. Every stop must be visible, outside hidden content and show a focus indicator, and Tab must reach every control. |
| `every-block.spec.ts` | The whole flow: sign in, create a course, insert **every block in the insert menu** (each found through its search, the layouts through the Columns step), autosave, preview (every block renders), export SCORM 1.2 and 2004 through the export dialog (including the accessibility gate). Each package then runs in a fake LMS page that records the SCORM API calls; the test fails on any browser error. |
| `fixes.spec.ts` | The edit lock between two tabs of one author (banner and take-over), deleting a comment thread on a removed block, and labeled-graphic cards (empty markers hidden, a card near the edge stays inside the image). |
| `landing.spec.ts` | The public landing page: sign-in links, language switch, the hero animation's pause button, the reduced-motion version, the Moodle progress simulator (locks, failed and passed quiz, SCORM 1.2 and 2004 values), and deep links while signed out. |
| `portability.spec.ts` | Moving courses: download a course file from the dashboard, import it as a new course (file, alt text and bytes match, the image shows), a file that is not a zip is refused without leaving a course behind, and a duplicated course owns its files. |
| `field-kit.spec.ts` | The editor's form controls: variant tiles, segments and swatches are radio groups (arrow keys move the choice, the visible part shows focus), the decorative switch hides the alt text field, and the edits save; an open block picker covers the insert buttons below it; the settings panel names the block, its Accessibility section says "Needs attention" until the alt text is in and doesn't close itself, and question type tiles change the question; the block picker's search (Danish names too), Enter, Escape, recently used, arrow keys and Columns step. |
| `menus.spec.ts` | The editor's menus: Review and Course in the top bar from the keyboard (arrows, wrap, Escape back to the button), a block's "⋯" (put in columns; move or copy opens with the lesson list focused and Escape returns to "⋯"), the outline's + Add menu (a new quiz's name is selected so typing replaces it), a lesson's "⋯" (duplicate with fresh ids, delete asks first), and folding a section. |
| `editor-rest.spec.ts` | Course settings (the Course menu opens each tab; navigation, completion and SCORM version as segments with the chosen sentence as help, the share stepper only for lessons, corner tiles, the role segment, all saved), the scenario editor (named scenes in the diagram, choice cards, a new choice linked to a new ending in one go, outcome segment, the scene "⋯" menu), and blocks inside columns ("⋯" menu, take out of the columns, a narrow cell keeps only edit and "⋯"). |
| `inline-edit.spec.ts` | Typing on the lesson canvas: click a heading to select the block and type, Enter to the text below, the floating toolbar (bold), Escape back to ✎, placeholders in empty optional fields, a list item and an image caption, all saved and shown in the panel; the learner view has nothing editable. A pasted Word snippet keeps only allowed formatting; Ctrl+Z inside a field. A variant change that removes a field and a read-only second tab, without any page error. |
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
