type Lang = 'da' | 'en';

/** Public product name, used on the landing page. */
export const PRODUCT = 'SCOmposer';

export interface BlockGroup {
  name: string;
  note: string;
  blocks: string[];
}

export interface Item {
  title: string;
  text: string;
}

export interface TrackRow {
  what: string;
  how: string;
  v12: string[];
  v2004: string[];
}

export interface MoodleCopy {
  title: string;
  eyebrow: string;
  intro: string;
  settingsTitle: string;
  navigation: string;
  navOptions: { free: string; restricted: string };
  completeWhen: string;
  modes: { lessons: string; quiz: string; both: string };
  share: string;
  version: string;
  learnerTitle: string;
  learnerHint: string;
  lessons: [string, string, string, string];
  lessonState: { done: string; open: string; failed: string; locked: string };
  finish: string;
  take: string;
  reset: string;
  lockedMsg: (i: number) => string;
  finishedMsg: (name: string) => string;
  alreadyDone: string;
  alreadyPassed: string;
  quizPassedMsg: (score: number) => string;
  quizFailedMsg: (score: number, mark: number) => string;
  moodleTitle: string;
  activityType: string;
  activityName: string;
  badgeDone: string;
  badgeTodo: string;
  conditionLabel: string;
  condition12: string;
  condition2004: string;
  factStatus: string;
  factGrade: string;
  factLessons: string;
  lessonsOf: (n: number, total: number) => string;
  status12: { incomplete: string; completed: string; passed: string; failed: string };
  status2004: { completion: { completed: string; incomplete: string }; success: { passed: string; failed: string; unknown: string } };
  dataLabel: string;
  summaryDone: string;
  summaryTodo: string;
  needLessons: (need: number, has: number) => string;
  needPass: string;
  needPassFailed: (best: number, mark: number) => string;
  setupTitle: string;
  setup: Item[];
  setupNote: string;
}

export interface LandingCopy {
  pageTitle: string;
  nav: { blocks: string; features: string; how: string; moodle: string; selfHost: string; main: string };
  signIn: string;
  openApp: string;
  source: string;
  hero: { title: [string, string]; lead: string; note: string };
  stage: { label: string; pause: string; play: string; lesson: string; blocks: [string, string, string, string, string]; lms: string; waiting: string; completed: string; score: string };
  showcase: { title: string; text: string; shotAlt: string };
  blocks: { title: string; intro: string; groups: BlockGroup[]; scenarioAlt: string; scenarioCaption: string };
  features: { title: string; intro: string; items: Item[]; mobileAlt: string; mobileCaption: string };
  how: { title: string; steps: Item[]; exportAlt: string; packageCaption: string; zipName: string };
  moodle: MoodleCopy;
  tracking: { title: string; intro: string; logTitle: string; replay: string; colWhat: string; col12: string; col2004: string; rows: TrackRow[]; note: string };
  selfHost: { title: string; paras: string[]; runs: string; codeLabel: string; copy: string; copied: string; placeholderRepo: string; folder: string };
  footer: { origin: string };
}

const en: LandingCopy = {
  pageTitle: `${PRODUCT}: build e-learning in blocks, export it as SCORM`,
  nav: { blocks: 'Blocks', features: 'Features', how: 'How it works', moodle: 'Moodle', selfHost: 'Self-hosting', main: 'Main' },
  signIn: 'Sign in',
  openApp: 'Open your courses',
  source: 'Source code on GitHub',
  hero: {
    title: ['Blocks in.', 'SCORM out.'],
    lead: `${PRODUCT} is an authoring tool for interactive online courses. You build lessons from ready-made blocks, preview them on any screen, and download a SCORM package that runs in Moodle, plan2learn or any other LMS.`,
    note: 'Free and open source. You run it on your own server.',
  },
  stage: {
    label: 'Animation: blocks drop into a lesson, the lesson is packed into a SCORM .zip file, and the LMS marks the course completed with a score of 92 %.',
    pause: 'Pause animation',
    play: 'Play animation',
    lesson: 'Lab safety basics',
    blocks: ['Heading', 'Image', 'Quiz', 'Flashcards', 'Scenario'],
    lms: 'Your LMS',
    waiting: 'Waiting for a package…',
    completed: 'Completed',
    score: 'Score',
  },
  showcase: {
    title: 'The editor, as it is',
    text: 'The outline on the left, the lesson in the middle, the settings for the selected block on the right. What you see is what learners get.',
    shotAlt: 'The editor: the course outline on the left, a lesson in the middle with one block selected, and that block’s settings on the right.',
  },
  blocks: {
    title: 'A lesson is a stack of blocks',
    intro: 'Pick a block from the menu, fill it in and drag it into place. The editor uses the same player as the finished course, so learners see what you see.',
    groups: [
      { name: 'Text and layout', note: '', blocks: ['Paragraph', 'Heading', 'Statement', 'Note', 'Quote', 'List', 'Table', 'Code snippet', 'Columns', 'Divider', 'Continue button'] },
      { name: 'Media', note: 'Video is uploaded or embedded from YouTube, Vimeo, Panopto or Kaltura.', blocks: ['Image', 'Image with text', 'Hero image', 'Gallery', 'Video', 'Audio', 'Chart', 'File download', 'Embedded tool'] },
      { name: 'Interactive', note: '', blocks: ['Accordion', 'Tabs', 'Flashcards', 'Labeled graphic', 'Process', 'Timeline', 'Interactive video', 'Branching scenario', 'Link buttons'] },
      { name: 'Questions', note: 'As knowledge checks in a lesson, or in graded quizzes with question banks.', blocks: ['Multiple choice', 'Multiple response', 'True/false', 'Fill in the blanks', 'Matching', 'Ordering', 'Drag and drop', 'Hotspot'] },
    ],
    scenarioAlt: 'The scenario editor: a map of scenes connected by choices, leading to three endings.',
    scenarioCaption: 'Branching scenarios are drawn as a map of scenes, choices and endings. Each choice can give points and feedback.',
  },
  features: {
    title: 'Made for course teams',
    intro: 'Writing the lessons is half the job. The rest is checking, reviewing and keeping track of changes.',
    items: [
      { title: 'Preview on any screen', text: 'See the course as a learner on desktop, tablet and phone before you export it.' },
      { title: 'Review links', text: 'Send a link to a subject expert. They comment on blocks without needing an account.' },
      { title: 'Accessibility check', text: 'Finds missing alt text, captions, headings and contrast problems, and takes you to the block.' },
      { title: 'Version history', text: 'Versions are kept while you work. Restore any of them, and undo the restore if needed.' },
      { title: 'One editor at a time', text: 'An edit lock stops two people from overwriting each other. Others follow the changes read-only.' },
      { title: 'Shared library', text: 'Save a block or a whole lesson, images included, and reuse it in other courses.' },
      { title: 'Themes', text: 'Fonts and accent colour per course. Admins can lock them to the organisation’s brand.' },
      { title: 'Danish and English', text: 'The editor works in both languages, and each course has its own language.' },
    ],
    mobileAlt: 'A lesson shown in the phone preview.',
    mobileCaption: 'The phone preview',
  },
  how: {
    title: 'From idea to LMS in four steps',
    steps: [
      { title: 'Write', text: 'Create a course, add lessons and build each lesson from blocks. Your work is saved as you go.' },
      { title: 'Check', text: 'Preview the course as a learner, run the accessibility check and share a review link.' },
      { title: 'Export', text: 'Choose SCORM 1.2 or SCORM 2004 and download the course as one .zip file.' },
      { title: 'Upload', text: 'Add the file as a SCORM activity in your LMS. Progress and scores are reported back.' },
    ],
    exportAlt: 'The export dialog with a choice between SCORM 1.2 and SCORM 2004 (4th edition).',
    packageCaption: 'What is in the package. It also opens straight from the file system, for a quick offline check.',
    zipName: 'lab-safety-basics.zip',
  },
  moodle: {
    eyebrow: 'Made at Aalborg University',
    title: 'Built around Moodle',
    intro: `${PRODUCT} was developed at Aalborg University, where teaching runs in Moodle. Every package is tested in Moodle’s SCORM player, and the progress settings line up with Moodle’s activity completion. The packages are still standard SCORM, so other LMSs work too.`,
    settingsTitle: 'Your course settings',
    navigation: 'Navigation',
    navOptions: { free: 'Free', restricted: 'Restricted' },
    completeWhen: 'The course is complete when …',
    modes: { lessons: 'a share of lessons is completed', quiz: 'all quizzes are passed', both: 'lessons are completed and quizzes passed' },
    share: 'Share of lessons',
    version: 'SCORM version',
    learnerTitle: 'A learner',
    learnerHint: 'Click the lessons to move the learner through the course.',
    lessons: ['Welcome', 'Hazard symbols', 'Protective gear', 'Final quiz'],
    lessonState: { done: 'Done', open: 'Open', failed: 'Not passed', locked: 'Locked' },
    finish: 'Finish',
    take: 'Take',
    reset: 'Start over',
    lockedMsg: (i) => `Locked. With restricted navigation, this lesson opens when lesson ${i} is done.`,
    finishedMsg: (name) => `“${name}” is done.`,
    alreadyDone: 'That lesson is already done.',
    alreadyPassed: 'The quiz is already passed. Moodle keeps the best score.',
    quizPassedMsg: (score) => `Second attempt: ${score} %. Passed.`,
    quizFailedMsg: (score, mark) => `First attempt: ${score} %. The pass mark is ${mark} %. Click again to retake it.`,
    moodleTitle: 'What Moodle records',
    activityType: 'SCORM package',
    activityName: 'Lab safety basics',
    badgeDone: 'Done',
    badgeTodo: 'To do',
    conditionLabel: 'Activity completion:',
    condition12: 'Require status Passed or Completed',
    condition2004: 'Require status Completed',
    factStatus: 'Status',
    factGrade: 'Grade',
    factLessons: 'Lessons',
    lessonsOf: (n, total) => `${n} of ${total}`,
    status12: { incomplete: 'Incomplete', completed: 'Completed', passed: 'Passed', failed: 'Failed' },
    status2004: { completion: { completed: 'Completed', incomplete: 'Incomplete' }, success: { passed: 'passed', failed: 'failed', unknown: 'no result yet' } },
    dataLabel: 'The SCORM values the course sends to Moodle',
    summaryDone: 'The course is complete, so Moodle ticks the activity and can count it towards course completion.',
    summaryTodo: 'Not complete yet.',
    needLessons: (need, has) => `The course needs ${need} % of the lessons, the learner has ${has} %.`,
    needPass: 'The quiz must be passed.',
    needPassFailed: (best, mark) => `The best quiz score is ${best} %, the pass mark is ${mark} %.`,
    setupTitle: 'The Moodle settings we test with',
    setup: [
      { title: 'Add an activity → SCORM package', text: 'Upload the .zip file. Moodle reads the title and the structure from the package.' },
      { title: 'Completion: Require status', text: 'Tick Completed. For SCORM 1.2, tick Passed as well. Moodle completes the activity when either status arrives, and the package only sends it once your rule is met.' },
      { title: 'Grading: Highest grade, out of 100', text: 'The quiz score becomes the learner’s grade in the gradebook.' },
      { title: 'Force new attempt: No', text: 'Learners return to where they left off, with their answers and quiz results.' },
      { title: 'Navigation lives in the package', text: 'Restricted navigation is handled by the course itself, so Moodle needs no extra setting.' },
    ],
    setupNote: 'Tested on Aalborg University’s Moodle test site with SCORM 1.2 and 2004, in the current window and in a new window.',
  },
  tracking: {
    title: 'What your LMS gets back',
    intro: 'The course reports to the LMS through the standard SCORM API. You pick the version when you export.',
    logTitle: 'One learner session, as the LMS sees it (SCORM 1.2)',
    replay: 'Replay',
    colWhat: 'Tracked',
    col12: 'SCORM 1.2',
    col2004: 'SCORM 2004',
    rows: [
      { what: 'Completion', how: 'Lessons finished, quizzes passed, or both. You choose per course.', v12: ['cmi.core.lesson_status'], v2004: ['cmi.completion_status'] },
      { what: 'Pass or fail', how: 'Set by the quiz score and the pass mark.', v12: ['cmi.core.lesson_status'], v2004: ['cmi.success_status'] },
      { what: 'Score', how: 'The average of the best attempt at each quiz.', v12: ['cmi.core.score.raw'], v2004: ['cmi.score.scaled', 'cmi.score.raw'] },
      { what: 'Resume', how: 'Learners continue where they left off, with their answers.', v12: ['cmi.suspend_data', 'cmi.core.lesson_location'], v2004: ['cmi.suspend_data', 'cmi.location'] },
      { what: 'Answers', how: 'Each graded question, with the learner’s response.', v12: ['cmi.interactions.n'], v2004: ['cmi.interactions.n'] },
    ],
    note: 'SCORM 1.2 works in almost every LMS. SCORM 2004 reports completion and pass/fail separately.',
  },
  selfHost: {
    title: 'Runs on your own server',
    paras: [
      `${PRODUCT} is not a cloud service. You install it on a server you control, so courses, media and accounts stay with you.`,
      'There is no public sign-up. The first admin is created when the server starts, and admins create the other accounts.',
    ],
    runs: 'It runs on Node.js with SQLite, in Docker, or on Cloudflare Workers with D1 and R2.',
    codeLabel: 'Run it locally (Node 22 and pnpm 10)',
    copy: 'Copy commands',
    copied: 'Copied',
    placeholderRepo: '<repository-url>',
    folder: 'scomposer',
  },
  footer: {
    origin: `${PRODUCT} was built at Aalborg University for its course teams, and is shared as open source so others can run their own.`,
  },
};

const da: LandingCopy = {
  pageTitle: `${PRODUCT}: byg e-læring af blokke, eksporter som SCORM`,
  nav: { blocks: 'Blokke', features: 'Funktioner', how: 'Sådan virker det', moodle: 'Moodle', selfHost: 'Selv-hosting', main: 'Hovedmenu' },
  signIn: 'Log ind',
  openApp: 'Åbn dine kurser',
  source: 'Kildekode på GitHub',
  hero: {
    title: ['Blokke ind.', 'SCORM ud.'],
    lead: `${PRODUCT} er et forfatterværktøj til interaktive onlinekurser. Du bygger lektioner af færdige blokke, forhåndsviser dem på alle skærme og henter en SCORM-pakke, der kører i Moodle, plan2learn og andre LMS’er.`,
    note: 'Gratis og open source. Du kører det på din egen server.',
  },
  stage: {
    label: 'Animation: blokke falder ned i en lektion, lektionen pakkes i en SCORM-zipfil, og LMS’et markerer kurset som gennemført med en score på 92 %.',
    pause: 'Sæt animationen på pause',
    play: 'Afspil animationen',
    lesson: 'Sikkerhed i laboratoriet',
    blocks: ['Overskrift', 'Billede', 'Quiz', 'Flashcards', 'Scenarie'],
    lms: 'Dit LMS',
    waiting: 'Venter på en pakke …',
    completed: 'Gennemført',
    score: 'Score',
  },
  showcase: {
    title: 'Editoren, som den er',
    text: 'Indholdet til venstre, lektionen i midten og indstillingerne for den valgte blok til højre. Det, du ser, er det, de studerende får.',
    shotAlt: 'Editoren: kursets indhold til venstre, en lektion i midten med en valgt blok, og blokkens indstillinger til højre.',
  },
  blocks: {
    title: 'En lektion er en stak blokke',
    intro: 'Vælg en blok i menuen, udfyld den, og træk den på plads. Editoren bruger samme afspiller som det færdige kursus, så de studerende ser det samme som dig.',
    groups: [
      { name: 'Tekst og layout', note: '', blocks: ['Afsnit', 'Overskrift', 'Udsagn', 'Note', 'Citat', 'Liste', 'Tabel', 'Kodestykke', 'Kolonner', 'Skillelinje', 'Fortsæt-knap'] },
      { name: 'Medier', note: 'Video uploades eller indlejres fra YouTube, Vimeo, Panopto eller Kaltura.', blocks: ['Billede', 'Billede med tekst', 'Forsidebillede', 'Galleri', 'Video', 'Lyd', 'Diagram', 'Fil til download', 'Indlejret værktøj'] },
      { name: 'Interaktivt', note: '', blocks: ['Harmonika', 'Faner', 'Flashcards', 'Billede med markører', 'Proces', 'Tidslinje', 'Interaktiv video', 'Forgrenet scenarie', 'Knapper med links'] },
      { name: 'Spørgsmål', note: 'Som videnstjek i en lektion eller i quizzer med karakter og spørgsmålsbanker.', blocks: ['Multiple choice', 'Flere svar', 'Sandt/falsk', 'Udfyld de tomme felter', 'Sæt sammen', 'Rækkefølge', 'Træk og slip', 'Find stedet'] },
    ],
    scenarioAlt: 'Scenarieeditoren: et kort over scener forbundet af valg, som fører til tre slutninger.',
    scenarioCaption: 'Forgrenede scenarier tegnes som et kort over scener, valg og slutninger. Hvert valg kan give point og feedback.',
  },
  features: {
    title: 'Lavet til kursusteams',
    intro: 'At skrive lektionerne er halvdelen af arbejdet. Resten er at tjekke, få feedback og holde styr på ændringer.',
    items: [
      { title: 'Forhåndsvisning på alle skærme', text: 'Se kurset som studerende på computer, tablet og mobil, før du eksporterer.' },
      { title: 'Reviewlinks', text: 'Send et link til en fagekspert. De kommenterer på blokkene uden at skulle have en konto.' },
      { title: 'Tilgængelighedstjek', text: 'Finder manglende alt-tekst, undertekster, overskrifter og kontrastproblemer og fører dig til blokken.' },
      { title: 'Versionshistorik', text: 'Versioner gemmes, mens du arbejder. Gendan en hvilken som helst, og fortryd gendannelsen, hvis det er nødvendigt.' },
      { title: 'Én redaktør ad gangen', text: 'En redigeringslås forhindrer, at to personer overskriver hinanden. Andre følger med i ændringerne.' },
      { title: 'Fælles bibliotek', text: 'Gem en blok eller en hel lektion med billeder, og genbrug den i andre kurser.' },
      { title: 'Temaer', text: 'Skrifttyper og accentfarve pr. kursus. Administratorer kan låse dem til organisationens design.' },
      { title: 'Dansk og engelsk', text: 'Editoren findes på begge sprog, og hvert kursus har sit eget sprog.' },
    ],
    mobileAlt: 'En lektion vist i mobilvisningen.',
    mobileCaption: 'Mobilvisningen',
  },
  how: {
    title: 'Fra idé til LMS i fire trin',
    steps: [
      { title: 'Skriv', text: 'Opret et kursus, tilføj lektioner, og byg hver lektion af blokke. Dit arbejde gemmes løbende.' },
      { title: 'Tjek', text: 'Forhåndsvis kurset som studerende, kør tilgængelighedstjekket, og del et reviewlink.' },
      { title: 'Eksporter', text: 'Vælg SCORM 1.2 eller SCORM 2004, og hent kurset som én .zip-fil.' },
      { title: 'Upload', text: 'Tilføj filen som en SCORM-aktivitet i dit LMS. Fremskridt og point rapporteres tilbage.' },
    ],
    exportAlt: 'Eksportdialogen med valget mellem SCORM 1.2 og SCORM 2004 (4. udgave).',
    packageCaption: 'Det er der i pakken. Den kan også åbnes direkte fra filsystemet til et hurtigt tjek uden LMS.',
    zipName: 'sikkerhed-i-laboratoriet.zip',
  },
  moodle: {
    eyebrow: 'Udviklet på Aalborg Universitet',
    title: 'Bygget til Moodle',
    intro: `${PRODUCT} er udviklet på Aalborg Universitet, hvor undervisningen kører i Moodle. Hver pakke testes i Moodles SCORM-afspiller, og indstillingerne for fremskridt passer til Moodles aktivitetsfuldførelse. Pakkerne er stadig almindelig SCORM, så de virker også i andre LMS’er.`,
    settingsTitle: 'Kursets indstillinger',
    navigation: 'Navigation',
    navOptions: { free: 'Fri', restricted: 'Begrænset' },
    completeWhen: 'Kurset er gennemført, når …',
    modes: { lessons: 'en andel af lektionerne er gennemført', quiz: 'alle quizzer er bestået', both: 'lektioner gennemført og quizzer bestået' },
    share: 'Andel af lektioner',
    version: 'SCORM-version',
    learnerTitle: 'En studerende',
    learnerHint: 'Klik på lektionerne for at føre den studerende gennem kurset.',
    lessons: ['Velkommen', 'Faresymboler', 'Værnemidler', 'Afsluttende quiz'],
    lessonState: { done: 'Færdig', open: 'Åben', failed: 'Ikke bestået', locked: 'Låst' },
    finish: 'Gennemfør',
    take: 'Tag',
    reset: 'Start forfra',
    lockedMsg: (i) => `Låst. Med begrænset navigation åbner lektionen, når lektion ${i} er færdig.`,
    finishedMsg: (name) => `“${name}” er færdig.`,
    alreadyDone: 'Lektionen er allerede færdig.',
    alreadyPassed: 'Quizzen er allerede bestået. Moodle gemmer den bedste score.',
    quizPassedMsg: (score) => `Andet forsøg: ${score} %. Bestået.`,
    quizFailedMsg: (score, mark) => `Første forsøg: ${score} %. Beståelsesgrænsen er ${mark} %. Klik igen for at tage den om.`,
    moodleTitle: 'Det registrerer Moodle',
    activityType: 'SCORM-pakke',
    activityName: 'Sikkerhed i laboratoriet',
    badgeDone: 'Færdig',
    badgeTodo: 'Mangler',
    conditionLabel: 'Aktivitetsfuldførelse:',
    condition12: 'Kræv status Bestået eller Gennemført',
    condition2004: 'Kræv status Gennemført',
    factStatus: 'Status',
    factGrade: 'Karakter',
    factLessons: 'Lektioner',
    lessonsOf: (n, total) => `${n} af ${total}`,
    status12: { incomplete: 'Ufuldstændig', completed: 'Gennemført', passed: 'Bestået', failed: 'Ikke bestået' },
    status2004: { completion: { completed: 'Gennemført', incomplete: 'Ufuldstændig' }, success: { passed: 'bestået', failed: 'ikke bestået', unknown: 'intet resultat endnu' } },
    dataLabel: 'De SCORM-værdier, kurset sender til Moodle',
    summaryDone: 'Kurset er gennemført, så Moodle markerer aktiviteten som færdig og kan tælle den med i kursusfuldførelsen.',
    summaryTodo: 'Ikke gennemført endnu.',
    needLessons: (need, has) => `Kurset kræver ${need} % af lektionerne, den studerende har ${has} %.`,
    needPass: 'Quizzen skal bestås.',
    needPassFailed: (best, mark) => `Den bedste quizscore er ${best} %, beståelsesgrænsen er ${mark} %.`,
    setupTitle: 'De Moodle-indstillinger, vi tester med',
    setup: [
      { title: 'Tilføj en aktivitet → SCORM-pakke', text: 'Upload .zip-filen. Moodle læser titlen og strukturen fra pakken.' },
      { title: 'Fuldførelse: Kræv status', text: 'Sæt flueben ved Gennemført, og ved SCORM 1.2 også ved Bestået. Moodle fuldfører aktiviteten, når en af dem kommer, og pakken sender den først, når din regel er opfyldt.' },
      { title: 'Karakter: Højeste karakter, ud af 100', text: 'Quizscoren bliver den studerendes karakter i karakterbogen.' },
      { title: 'Gennemtving nyt forsøg: Nej', text: 'De studerende vender tilbage, hvor de slap, med deres svar og quizresultater.' },
      { title: 'Navigationen ligger i pakken', text: 'Begrænset navigation styres af kurset selv, så Moodle ikke skal have en ekstra indstilling.' },
    ],
    setupNote: 'Testet på Aalborg Universitets Moodle-testsite med SCORM 1.2 og 2004, i det aktuelle vindue og i et nyt vindue.',
  },
  tracking: {
    title: 'Det får dit LMS at vide',
    intro: 'Kurset rapporterer til LMS’et gennem SCORM-standardens API. Du vælger version, når du eksporterer.',
    logTitle: 'Én studerendes session, som LMS’et ser den (SCORM 1.2)',
    replay: 'Afspil igen',
    colWhat: 'Registreres',
    col12: 'SCORM 1.2',
    col2004: 'SCORM 2004',
    rows: [
      { what: 'Gennemførelse', how: 'Lektioner gennemført, quizzer bestået eller begge dele. Du vælger pr. kursus.', v12: ['cmi.core.lesson_status'], v2004: ['cmi.completion_status'] },
      { what: 'Bestået', how: 'Afgøres af quizscoren og beståelsesgrænsen.', v12: ['cmi.core.lesson_status'], v2004: ['cmi.success_status'] },
      { what: 'Score', how: 'Gennemsnittet af det bedste forsøg i hver quiz.', v12: ['cmi.core.score.raw'], v2004: ['cmi.score.scaled', 'cmi.score.raw'] },
      { what: 'Genoptagelse', how: 'De studerende fortsætter, hvor de slap, med deres svar.', v12: ['cmi.suspend_data', 'cmi.core.lesson_location'], v2004: ['cmi.suspend_data', 'cmi.location'] },
      { what: 'Svar', how: 'Hvert spørgsmål med karakter og den studerendes svar.', v12: ['cmi.interactions.n'], v2004: ['cmi.interactions.n'] },
    ],
    note: 'SCORM 1.2 virker i næsten alle LMS’er. SCORM 2004 rapporterer gennemførelse og bestået hver for sig.',
  },
  selfHost: {
    title: 'Kører på din egen server',
    paras: [
      `${PRODUCT} er ikke en cloudtjeneste. Du installerer det på en server, du selv styrer, så kurser, medier og konti bliver hos dig.`,
      'Der er ingen åben tilmelding. Den første administrator oprettes, når serveren starter, og administratorer opretter de øvrige konti.',
    ],
    runs: 'Det kører på Node.js med SQLite, i Docker eller på Cloudflare Workers med D1 og R2.',
    codeLabel: 'Kør det lokalt (Node 22 og pnpm 10)',
    copy: 'Kopiér kommandoer',
    copied: 'Kopieret',
    placeholderRepo: '<repository-url>',
    folder: 'scomposer',
  },
  footer: {
    origin: `${PRODUCT} er udviklet på Aalborg Universitet til universitetets kursusteams og deles som open source, så andre kan køre deres egen.`,
  },
};

export const landingCopy: Record<Lang, LandingCopy> = { da, en };
