# Moodle test round

A checklist for testing exported SCORM packages on a Moodle test site. It covers what the builder cannot check by itself: how Moodle records completion, scores, resume and answers, and whether every block works inside Moodle's SCORM player.

Build a test course with every block type and every question type: insert each one from the insert menu and keep its starter content. With the course language set to Danish, the starter questions have the right answers listed below, so the results in Moodle can be compared with what should happen.

Record results in the table at the end, and report problems as issues on the repository.

---

## 1. Export and upload

1. In the builder, open the test course → **Export**. Export twice: once as **SCORM 1.2**, once as **SCORM 2004**.
   - The accessibility check may show warnings (for example heading order in starter columns). Fix any errors first, or the export asks you to confirm.
   - iPhones and iPads cannot play WebM. Use MP4 in the video blocks if you test on iOS.
2. In Moodle: **Add an activity → SCORM package**. Create two activities, one per package.
3. Settings to use (and to vary in step 6):
   - **Display package:** "Current window" first, later "New window".
   - **Grading method:** Highest grade. **Maximum grade:** 100.
   - **Number of attempts:** Unlimited. **Force completed:** No. **Force new attempt:** No.
   - **Completion tracking:** "Show activity as complete when conditions are met" → *Require status* = Completed, and for the SCORM 1.2 package also Passed. Moodle completes the activity when any ticked status arrives. With SCORM 2004 and the "lessons and quiz" rule, Passed can arrive before the lessons are done, so tick only Completed there.

## 2. What the test course should report

Course completion settings in the builder: **lessons and quiz** ("both"), 100 % of lessons, quiz pass mark 80 %.

| Learner does | Expected in Moodle |
| --- | --- |
| Opens the course, reads lesson 1 only, closes | Status *incomplete*. Reopening resumes at lesson 1 (or where they left off). |
| Finishes all block lessons, fails the quiz (below 80 %) | 1.2: *failed* · 2004: completion *incomplete*, success *failed*. Score = the quiz %. |
| Retakes and passes the quiz | 1.2: *passed* · 2004: *completed* + *passed*. Score = best quiz %. |
| Answers every quiz question correctly | Score 100. |

Quiz questions and right answers (a quiz lesson with one question of each type, starter content in Danish):

1. Multiple choice: **Svar A**
2. Multiple response: **Svar A** and **Svar B**
3. True/false: **Sandt**
4. Fill in the blanks: **1974**, **Aalborg**, **København**
5. Matching: each **Begreb n** → **Forklaring n**
6. Ordering: **Trin 1, 2, 3, 4**
7. Hotspot: the green rectangle in the middle of the image (the starter "Rigtigt område")
8. Drag and drop: items 1 and 3 → **Kategori A**, items 2 and 4 → **Kategori B**

Getting 6 of 8 right = 75 % → *failed*. 7 of 8 = 88 % → *passed*.

## 3. Checks per area

### Completion, score and status
- [ ] Status and score in **Reports → Basic report** match the table above, for both packages.
- [ ] The activity's completion tick appears only when expected.
- [ ] Gradebook shows the quiz score (best attempt).

### Resume
- [ ] Close the window in the middle of lesson 2, reopen: the course opens at lesson 2 with lesson 1 ticked.
- [ ] A passed continue gate stays open after reopening.
- [ ] A branching scenario in the middle of the story resumes at the same scene, with its points.
- [ ] Quiz attempts and best score survive closing and reopening.

### Answers (interactions)
- [ ] **Reports → Interactions report** lists one row per quiz question with the learner's answer and right/wrong.
- [ ] Fill in the blanks shows the typed words; matching, ordering and drag and drop show readable patterns (for example `1.a,2.b`).
- [ ] Knowledge checks in block lessons do **not** appear (by design: only graded quiz questions are reported).

### Blocks inside Moodle's player
- [ ] Every block in the block lessons displays and works in "Current window" and in "New window".
- [ ] Drag and drop works with a mouse **and on a phone or tablet** (touch).
- [ ] Interactive video: questions pause the video. The video's own fullscreen button puts video and question together in fullscreen. If Moodle's iframe blocks fullscreen, note it.
- [ ] Embedded tool (PhET simulation) loads inside Moodle.
- [ ] File download opens or saves the PDF.
- [ ] Link buttons open in a new tab.
- [ ] Fonts load: headings in heavy Barlow Black, body text in Geist. If everything looks like Arial, the packaged fonts did not load.

### Course styles
- [ ] Duplicate the test course once per course style (Course settings → Design) and export each. In Moodle, each shows its own fonts and colours, as in the builder's preview. Check Signal in both its dark and light version.

### Partial credit
- [ ] Make a quiz with **Partial credit** switched on (quiz settings) and a multiple-response, an ordering and a matching question. Answer each partly right (for example one of two right options; two of four steps in place; one of three pairs).
- [ ] The course shows "Partly right" with the share of points, and the score is the average of the questions' points.
- [ ] Moodle's score matches. In the **Interactions report**, partly right answers have a number as their result (`0.5`, `0.3333`) instead of right/wrong: note how Moodle shows it.

### Moodle app (optional)
- [ ] Open the course in the Moodle mobile app, online and after downloading for offline use.

## 4. Results

| Check | SCORM 1.2 | SCORM 2004 | Notes |
| --- | --- | --- | --- |
| Completion/status | | | |
| Score | | | |
| Resume | | | |
| Interactions | | | |
| Blocks (current window) | | | |
| Blocks (new window) | | | |
| Touch drag and drop | | | |
| Video fullscreen | | | |
| Embed | | | |
| Fonts | | | |
| Course styles | | | |
| Partial credit (score and interactions) | | | |
