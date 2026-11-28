import type { Block, BlockOf, BlockType, ColumnLayout, ContentBlock, Question } from './blocks';
import type { Course, Lesson, Section } from './course';
import { CURRENT_SCHEMA_VERSION } from './course';
import { DEFAULT_FONTS } from '@scomposer/fonts';
import { DEFAULT_ACCENT } from './brand';
import { newId } from './ids';
import { newColumns } from './tree';

export type BlockFamily = 'layout' | 'text' | 'media' | 'interactive' | 'knowledge' | 'divider';

export interface Localized {
  da: string;
  en: string;
}

export interface CatalogEntry {
  key: string;
  type: BlockType;
  family: BlockFamily;
  label: Localized;
  /** for column layouts: which preset this entry creates */
  layout?: ColumnLayout;
  create: (lang?: Lang) => Block;
}

export const familyLabels: Record<BlockFamily, Localized> = {
  layout: { da: 'Kolonner', en: 'Columns' },
  text: { da: 'Tekst', en: 'Text' },
  media: { da: 'Billeder og medier', en: 'Images & media' },
  interactive: { da: 'Interaktivt', en: 'Interactive' },
  knowledge: { da: 'Videnstjek', en: 'Knowledge check' },
  divider: { da: 'Skillelinjer og fremdrift', en: 'Dividers & progress' },
};

const QPH = {
  da: {
    blanksPrompt: '<p>Udfyld de tomme felter.</p>',
    blanksText: 'Aalborg Universitet blev grundlagt i *1974*. Universitetet ligger i *Aalborg*, *København* og Esbjerg.',
    matchPrompt: '<p>Sæt hvert begreb sammen med den rigtige forklaring.</p>',
    orderPrompt: '<p>Sæt trinene i den rigtige rækkefølge.</p>',
    term: 'Begreb', meaning: 'Forklaring', step: 'Trin',
    hotspotPrompt: '<p>Klik på det rigtige sted på billedet.</p>', hotspotArea: 'Rigtigt område',
  },
  en: {
    blanksPrompt: '<p>Fill in the blanks.</p>',
    blanksText: 'Aalborg University was founded in *1974*. It has campuses in *Aalborg*, *Copenhagen* and Esbjerg.',
    matchPrompt: '<p>Match each term with the right explanation.</p>',
    orderPrompt: '<p>Put the steps in the right order.</p>',
    term: 'Term', meaning: 'Explanation', step: 'Step',
    hotspotPrompt: '<p>Click the right spot on the image.</p>', hotspotArea: 'Correct area',
  },
};

export function newQuestion(kind: Question['kind'] = 'single', lang: Lang = 'da'): Question {
  const p = PH[lang];
  const q = QPH[lang];
  const base = { id: newId(), feedbackCorrect: '', feedbackIncorrect: '' };
  switch (kind) {
    case 'truefalse':
      return {
        ...base,
        kind,
        prompt: p.statementQ,
        choices: [
          { id: newId(), text: p.true, correct: true, feedback: '' },
          { id: newId(), text: p.false, correct: false, feedback: '' },
        ],
      };
    case 'blanks':
      return { ...base, kind, prompt: q.blanksPrompt, text: q.blanksText, mode: 'type', caseSensitive: false, distractors: [] };
    case 'matching':
      return {
        ...base,
        kind,
        prompt: q.matchPrompt,
        pairs: [1, 2, 3].map((n) => ({ id: newId(), left: `${q.term} ${n}`, right: `${q.meaning} ${n}` })),
      };
    case 'ordering':
      return { ...base, kind, prompt: q.orderPrompt, items: [1, 2, 3, 4].map((n) => ({ id: newId(), text: `${q.step} ${n}` })) };
    case 'dragdrop': {
      const dd = newDragDrop(lang);
      return { ...base, kind, prompt: dd.prompt, image: '', alt: '', showZoneLabels: true, zones: dd.zones, items: dd.items };
    }
    case 'hotspot':
      return {
        ...base,
        kind,
        prompt: q.hotspotPrompt,
        image: '',
        alt: '',
        areas: [{ id: newId(), label: q.hotspotArea, correct: true, x: 35, y: 30, w: 30, h: 40 }],
      };
    case 'single':
    case 'multiple':
      return {
        ...base,
        kind,
        prompt: p.question,
        choices: [
          { id: newId(), text: `${p.answer} A`, correct: true, feedback: '' },
          { id: newId(), text: `${p.answer} B`, correct: kind === 'multiple', feedback: '' },
          { id: newId(), text: `${p.answer} C`, correct: false, feedback: '' },
        ],
      };
  }
}

/** Gives a question and its parts fresh ids (matching responses refer to pair ids, so those change together). */
export function cloneQuestion(question: Question): Question {
  const q = structuredClone(question);
  q.id = newId();
  if (q.kind === 'single' || q.kind === 'multiple' || q.kind === 'truefalse') q.choices = q.choices.map((c) => ({ ...c, id: newId() }));
  if (q.kind === 'matching') q.pairs = q.pairs.map((x) => ({ ...x, id: newId() }));
  if (q.kind === 'ordering') q.items = q.items.map((x) => ({ ...x, id: newId() }));
  if (q.kind === 'hotspot') q.areas = q.areas.map((x) => ({ ...x, id: newId() }));
  if (q.kind === 'dragdrop') {
    const zoneIds = new Map(q.zones.map((z) => [z.id, newId()]));
    q.zones = q.zones.map((z) => ({ ...z, id: zoneIds.get(z.id)! }));
    q.items = q.items.map((i) => ({ ...i, id: newId(), zoneId: i.zoneId ? (zoneIds.get(i.zoneId) ?? null) : null }));
  }
  return q;
}

type Lang = 'da' | 'en';
const PH = {
  da: { lorem: '<p>Skriv din tekst her. Fremhæv det vigtigste, og hold afsnittene korte, så de er lette at læse på mobilen.</p>',
    heading: 'Overskrift', subheading: 'Underoverskrift', statement: '<p>Et vigtigt budskab.</p>', note: '<p>Husk at …</p>',
    quote: '<p>Citat …</p>', name: 'Navn', item: 'Punkt', panel: 'Overskrift', content: '<p>Indhold …</p>',
    question: '<p>Spørgsmål …</p>', statementQ: '<p>Udsagn …</p>', answer: 'Svar', true: 'Sandt', false: 'Falsk',
    short: '<p>Kort tekst til kolonnen.</p>', colHeading: 'Kolonne',
    ddPrompt: '<p>Træk hvert element hen til den rigtige kategori.</p>', zone: 'Kategori', ddItem: 'Element',
    scTitle: 'Scenarie', scCharacter: 'Kollega', scStart: 'Start', scIntro: '<p>Hvad gør du nu?</p>',
    scChoice: 'Valgmulighed', scGood: 'Godt udfald', scBad: 'Dårligt udfald',
    scGoodText: '<p>Det gik godt. Godt valg!</p>', scBadText: '<p>Det gik ikke helt som planlagt. Prøv igen.</p>' },
  en: { lorem: '<p>Write your text here. Lead with what matters most and keep paragraphs short so they read well on a phone.</p>',
    heading: 'Heading', subheading: 'Subheading', statement: '<p>An important message.</p>', note: '<p>Remember to …</p>',
    quote: '<p>Quote …</p>', name: 'Name', item: 'Item', panel: 'Heading', content: '<p>Content …</p>',
    question: '<p>Question …</p>', statementQ: '<p>Statement …</p>', answer: 'Answer', true: 'True', false: 'False',
    short: '<p>Short text for this column.</p>', colHeading: 'Column',
    ddPrompt: '<p>Drag each item to the right category.</p>', zone: 'Category', ddItem: 'Item',
    scTitle: 'Scenario', scCharacter: 'Colleague', scStart: 'Start', scIntro: '<p>What do you do now?</p>',
    scChoice: 'Choice', scGood: 'Good outcome', scBad: 'Poor outcome',
    scGoodText: '<p>That went well. Good choice!</p>', scBadText: '<p>That did not go as planned. Try again.</p>' },
};

/** A column filled with a subheading and short paragraph, so a new layout is visible straight away. */
const columnFill = (l: Lang) => (i: number): ContentBlock[] => [
  { id: newId(), type: 'text', variant: 'subheading', heading: `${PH[l].colHeading} ${i + 1}`, html: '' },
  { id: newId(), type: 'text', variant: 'paragraph', heading: '', html: PH[l].short },
];

const layoutEntry = (layout: ColumnLayout, label: string): CatalogEntry => ({
  key: `columns-${layout}`,
  type: 'columns',
  family: 'layout',
  label: { da: label, en: label },
  layout,
  create: (l: Lang = 'da') => newColumns(layout, columnFill(l)),
});

export function newDragDrop(l: Lang = 'da'): BlockOf<'drag-drop'> {
  const p = PH[l];
  const zones = [
    { id: newId(), label: `${p.zone} A`, x: 6, y: 12, w: 40, h: 76 },
    { id: newId(), label: `${p.zone} B`, x: 54, y: 12, w: 40, h: 76 },
  ];
  return {
    id: newId(),
    type: 'drag-drop',
    prompt: p.ddPrompt,
    image: '',
    alt: '',
    showZoneLabels: true,
    zones,
    items: [1, 2, 3, 4].map((n) => ({ id: newId(), text: `${p.ddItem} ${n}`, image: '', alt: '', zoneId: zones[(n - 1) % 2].id })),
    feedbackCorrect: '',
    feedbackIncorrect: '',
  };
}

export function newScene(kind: 'scene' | 'ending', l: Lang = 'da', pos = { x: 0, y: 0 }): BlockOf<'scenario'>['scenes'][number] {
  return {
    id: newId(),
    kind,
    title: '',
    background: '',
    characterId: null,
    html: '',
    choices: kind === 'scene' ? [{ id: newId(), text: '', feedback: '', next: null, points: 0 }] : [],
    outcome: 'neutral',
    pos,
  };
}

export function newScenario(l: Lang = 'da'): BlockOf<'scenario'> {
  const p = PH[l];
  const character = { id: newId(), name: p.scCharacter, image: '' };
  const good = { ...newScene('ending', l, { x: 380, y: 0 }), title: p.scGood, html: p.scGoodText, outcome: 'success' as const };
  const bad = { ...newScene('ending', l, { x: 380, y: 200 }), title: p.scBad, html: p.scBadText, outcome: 'failure' as const };
  const start = {
    ...newScene('scene', l, { x: 0, y: 80 }),
    title: p.scStart,
    characterId: character.id,
    html: p.scIntro,
    choices: [
      { id: newId(), text: `${p.scChoice} A`, feedback: '', next: good.id, points: 1 },
      { id: newId(), text: `${p.scChoice} B`, feedback: '', next: bad.id, points: 0 },
    ],
  };
  return {
    id: newId(),
    type: 'scenario',
    title: p.scTitle,
    characters: [character],
    startSceneId: start.id,
    scenes: [start, good, bad],
    requireSuccess: false,
    showScore: false,
  };
}

const panel = (n: number, l: Lang) => ({ id: newId(), title: `${PH[l].panel} ${n}`, html: PH[l].content });

export const blockCatalog: CatalogEntry[] = [
  layoutEntry('50-50', '50 / 50'),
  layoutEntry('33-67', '33 / 67'),
  layoutEntry('67-33', '67 / 33'),
  layoutEntry('25-75', '25 / 75'),
  layoutEntry('75-25', '75 / 25'),
  layoutEntry('33-33-33', '33 / 33 / 33'),
  layoutEntry('50-25-25', '50 / 25 / 25'),
  layoutEntry('25-50-25', '25 / 50 / 25'),
  layoutEntry('25-25-50', '25 / 25 / 50'),

  { key: 'paragraph', type: 'text', family: 'text', label: { da: 'Afsnit', en: 'Paragraph' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'text', variant: 'paragraph', heading: '', html: PH[l].lorem }) },
  { key: 'heading', type: 'text', family: 'text', label: { da: 'Overskrift', en: 'Heading' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'text', variant: 'heading', heading: PH[l].heading, html: '' }) },
  { key: 'subheading', type: 'text', family: 'text', label: { da: 'Underoverskrift', en: 'Subheading' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'text', variant: 'subheading', heading: PH[l].subheading, html: '' }) },
  { key: 'heading-paragraph', type: 'text', family: 'text', label: { da: 'Overskrift med afsnit', en: 'Heading + paragraph' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'text', variant: 'heading-paragraph', heading: PH[l].heading, html: PH[l].lorem }) },
  { key: 'statement', type: 'statement', family: 'text', label: { da: 'Udsagn', en: 'Statement' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'statement', variant: 'bordered', html: PH[l].statement }) },
  { key: 'note', type: 'statement', family: 'text', label: { da: 'Note', en: 'Note' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'statement', variant: 'note', html: PH[l].note }) },
  { key: 'quote', type: 'quote', family: 'text', label: { da: 'Citat', en: 'Quote' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'quote', variant: 'centered', html: PH[l].quote, attribution: PH[l].name }) },
  { key: 'list', type: 'list', family: 'text', label: { da: 'Liste', en: 'List' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'list', variant: 'bulleted',
      items: [{ id: newId(), html: `${PH[l].item} 1` }, { id: newId(), html: `${PH[l].item} 2` }] }) },

  { key: 'table', type: 'table', family: 'text', label: { da: 'Tabel', en: 'Table' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'table', caption: '', headerRow: true, headerColumn: false,
      rows: l === 'da' ? [['Emne', 'Beskrivelse'], ['', ''], ['', '']] : [['Topic', 'Description'], ['', ''], ['', '']] }) },
  { key: 'bar-chart', type: 'chart', family: 'media', label: { da: 'Søjlediagram', en: 'Bar chart' },
    create: (l: Lang = 'da') => newChart('bar-chart', l) },
  { key: 'line-chart', type: 'chart', family: 'media', label: { da: 'Kurvediagram', en: 'Line chart' },
    create: (l: Lang = 'da') => newChart('line-chart', l) },
  { key: 'pie-chart', type: 'chart', family: 'media', label: { da: 'Cirkeldiagram', en: 'Pie chart' },
    create: (l: Lang = 'da') => newChart('pie-chart', l) },
  { key: 'code', type: 'code', family: 'text', label: { da: 'Kode', en: 'Code snippet' },
    create: () => ({ id: newId(), type: 'code', language: 'Python', code: 'print("Hello, world")', caption: '' }) },
  { key: 'embed', type: 'embed', family: 'media', label: { da: 'Indlejret værktøj', en: 'Embedded tool' },
    create: () => ({ id: newId(), type: 'embed', url: '', title: '', height: 480 }) },

  { key: 'sidenote', type: 'sidenote', family: 'text', label: { da: 'Margennote', en: 'Margin note' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'sidenote', kind: 'note', title: '',
      html: l === 'da' ? '<p>En kort bemærkning ved siden af teksten.</p>' : '<p>A short remark beside the text.</p>' }) },
  { key: 'sidenote-reference', type: 'sidenote', family: 'text', label: { da: 'Kilde i margenen', en: 'Reference in the margin' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'sidenote', kind: 'reference', title: '',
      html: '<p>Sweller, J. (1988). Cognitive load during problem solving. <em>Cognitive Science</em>, 12(2), 257–285.</p>' }) },
  { key: 'sidenote-term', type: 'sidenote', family: 'text', label: { da: 'Nøglebegreb', en: 'Key term' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'sidenote', kind: 'term', title: l === 'da' ? 'Begreb' : 'Term',
      html: l === 'da' ? '<p>En kort forklaring af begrebet.</p>' : '<p>A short explanation of the term.</p>' }) },
  { key: 'glance', type: 'glance', family: 'text', label: { da: 'Lektionen kort', en: 'Lesson at a glance' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'glance',
      objective: l === 'da' ? 'Forklare de tre vigtigste regler og bruge dem i laboratoriet.' : 'Explain the three most important rules and use them in the lab.',
      duration: '10 min', risk: 'low', needs: l === 'da' ? 'Sikkerhedsbriller, kittel' : 'Safety goggles, lab coat', items: [] }) },
  { key: 'message', type: 'message', family: 'interactive', label: { da: 'Besked til inspektion', en: 'Message to inspect' },
    create: (l: Lang = 'da') => l === 'da'
      ? { id: newId(), type: 'message', channel: 'email', prompt: 'Find de røde flag, før du beslutter, hvad du gør.',
          senderName: 'IT-support', senderAddress: 'support@uni-mail-hjaelp.com', subject: 'Din adgangskode udløber om 2 timer',
          html: '<p>Din konto bliver låst i dag. Bekræft din adgangskode nu for at beholde adgangen til mail og Moodle.</p>',
          linkLabel: 'Behold min adgangskode', linkUrl: 'http://uni-mail-hjaelp.com/login', attachment: '',
          flags: [
            { id: newId(), part: 'sender', text: 'Afsenderens domæne er ikke universitetets eget.' },
            { id: newId(), part: 'subject', text: 'En frist på få timer er et forsøg på at presse dig.' },
            { id: newId(), part: 'link', text: 'Knappen fører til en anden side end universitetets login.' },
          ] }
      : { id: newId(), type: 'message', channel: 'email', prompt: 'Find the red flags before you decide what to do.',
          senderName: 'IT Helpdesk', senderAddress: 'support@uni-mail-help.com', subject: 'Your password expires in 2 hours',
          html: '<p>Your account will be locked today. Confirm your password now to keep access to email and Moodle.</p>',
          linkLabel: 'Keep my password', linkUrl: 'http://uni-mail-help.com/login', attachment: '',
          flags: [
            { id: newId(), part: 'sender', text: 'The sender’s domain is not the university’s own.' },
            { id: newId(), part: 'subject', text: 'A deadline in hours is a pressure tactic.' },
            { id: newId(), part: 'link', text: 'The button leads somewhere other than the university login.' },
          ] } },
  { key: 'image', type: 'image', family: 'media', label: { da: 'Billede', en: 'Image' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'image', variant: 'centered', src: '', alt: '', decorative: false, caption: '', html: '' }) },
  { key: 'image-text', type: 'image', family: 'media', label: { da: 'Billede med tekst', en: 'Image + text' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'image', variant: 'text-left', src: '', alt: '', decorative: false, caption: '', html: PH[l].lorem }) },
  { key: 'video', type: 'video', family: 'media', label: { da: 'Video', en: 'Video' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'video', source: 'upload', src: '', embedUrl: '', title: '', poster: '',
      captions: [], caption: '', transcript: '', requiredPercent: 0 }) },
  { key: 'hero', type: 'image', family: 'media', label: { da: 'Billede med tekst ovenpå', en: 'Hero image' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'image', variant: 'hero', src: '', alt: '', decorative: true, caption: '',
      html: l === 'da' ? '<h2>Overskrift</h2><p>En kort introduktion.</p>' : '<h2>Heading</h2><p>A short introduction.</p>' }) },
  { key: 'gallery', type: 'gallery', family: 'media', label: { da: 'Galleri', en: 'Gallery' },
    create: () => ({ id: newId(), type: 'gallery', variant: 'grid', items: [1, 2, 3].map(() => ({ id: newId(), src: '', alt: '', caption: '' })) }) },
  { key: 'carousel', type: 'gallery', family: 'media', label: { da: 'Billedkarrusel', en: 'Image carousel' },
    create: () => ({ id: newId(), type: 'gallery', variant: 'carousel', items: [1, 2, 3].map(() => ({ id: newId(), src: '', alt: '', caption: '' })) }) },
  { key: 'attachment', type: 'attachment', family: 'media', label: { da: 'Fil til download', en: 'File download' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'attachment', src: '', title: l === 'da' ? 'Materiale' : 'Handout', description: '', fileInfo: '' }) },
  { key: 'interactive-video', type: 'interactive-video', family: 'media', label: { da: 'Interaktiv video', en: 'Interactive video' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'interactive-video', src: '', poster: '', title: '', captions: [], transcript: '', items: [] }) },
  { key: 'audio', type: 'audio', family: 'media', label: { da: 'Lyd', en: 'Audio' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'audio', src: '', caption: '', transcript: '' }) },

  { key: 'accordion', type: 'accordion', family: 'interactive', label: { da: 'Harmonika', en: 'Accordion' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'accordion', items: [panel(1, l), panel(2, l), panel(3, l)] }) },
  { key: 'tabs', type: 'tabs', family: 'interactive', label: { da: 'Faner', en: 'Tabs' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'tabs', items: [panel(1, l), panel(2, l), panel(3, l)] }) },

  { key: 'flashcards', type: 'flashcards', family: 'interactive', label: { da: 'Flashcards', en: 'Flashcards' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'flashcards', variant: 'grid', items: [1, 2, 3].map((n) => ({
      id: newId(), front: `${l === 'da' ? 'Begreb' : 'Term'} ${n}`, frontImage: '', frontAlt: '',
      back: l === 'da' ? '<p>Forklaring på bagsiden.</p>' : '<p>Explanation on the back.</p>', backImage: '', backAlt: '' })) }) },
  { key: 'flashcards-stack', type: 'flashcards', family: 'interactive', label: { da: 'Flashcards (bunke)', en: 'Flashcard stack' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'flashcards', variant: 'stack', items: [1, 2, 3].map((n) => ({
      id: newId(), front: `${l === 'da' ? 'Begreb' : 'Term'} ${n}`, frontImage: '', frontAlt: '',
      back: l === 'da' ? '<p>Forklaring på bagsiden.</p>' : '<p>Explanation on the back.</p>', backImage: '', backAlt: '' })) }) },
  { key: 'labeled-graphic', type: 'labeled-graphic', family: 'interactive', label: { da: 'Billede med markører', en: 'Labeled graphic' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'labeled-graphic', image: '', alt: '', markerStyle: 'number', items: [
      { id: newId(), x: 30, y: 40, title: l === 'da' ? 'Markør 1' : 'Marker 1', html: l === 'da' ? '<p>Kort forklaring.</p>' : '<p>Short explanation.</p>' },
      { id: newId(), x: 65, y: 60, title: l === 'da' ? 'Markør 2' : 'Marker 2', html: l === 'da' ? '<p>Kort forklaring.</p>' : '<p>Short explanation.</p>' },
    ] }) },
  { key: 'buttons', type: 'buttons', family: 'interactive', label: { da: 'Knapper med links', en: 'Buttons' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'buttons', variant: 'row', items: [
      { id: newId(), label: l === 'da' ? 'Læs mere' : 'Read more', url: 'https://example.org', description: '' },
    ] }) },
  { key: 'process', type: 'process', family: 'interactive', label: { da: 'Proces (trin for trin)', en: 'Process' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'process', items: [1, 2, 3].map((n) => ({
      id: newId(), title: `${l === 'da' ? 'Trin' : 'Step'} ${n}`, html: l === 'da' ? '<p>Beskriv trinnet kort.</p>' : '<p>Describe the step briefly.</p>', image: '', alt: '' })) }) },
  { key: 'timeline', type: 'timeline', family: 'interactive', label: { da: 'Tidslinje', en: 'Timeline' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'timeline', items: [1974, 1994, 2024].map((y, i) => ({
      id: newId(), date: String(y), title: `${l === 'da' ? 'Begivenhed' : 'Event'} ${i + 1}`, html: l === 'da' ? '<p>Hvad skete der?</p>' : '<p>What happened?</p>', image: '', alt: '' })) }) },
  { key: 'scenario', type: 'scenario', family: 'interactive', label: { da: 'Forgrenet scenarie', en: 'Branching scenario' },
    create: (l: Lang = 'da') => newScenario(l) },

  { key: 'kc-single', type: 'knowledge-check', family: 'knowledge', label: { da: 'Multiple choice', en: 'Multiple choice' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'knowledge-check', question: newQuestion('single', l) }) },
  { key: 'kc-multiple', type: 'knowledge-check', family: 'knowledge', label: { da: 'Flere svar', en: 'Multiple response' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'knowledge-check', question: newQuestion('multiple', l) }) },
  { key: 'kc-truefalse', type: 'knowledge-check', family: 'knowledge', label: { da: 'Sandt/falsk', en: 'True/false' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'knowledge-check', question: newQuestion('truefalse', l) }) },
  { key: 'kc-blanks', type: 'knowledge-check', family: 'knowledge', label: { da: 'Udfyld de tomme felter', en: 'Fill in the blanks' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'knowledge-check', question: newQuestion('blanks', l) }) },
  { key: 'kc-matching', type: 'knowledge-check', family: 'knowledge', label: { da: 'Sæt sammen', en: 'Matching' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'knowledge-check', question: newQuestion('matching', l) }) },
  { key: 'kc-ordering', type: 'knowledge-check', family: 'knowledge', label: { da: 'Rækkefølge', en: 'Ordering' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'knowledge-check', question: newQuestion('ordering', l) }) },
  { key: 'kc-hotspot', type: 'knowledge-check', family: 'knowledge', label: { da: 'Find stedet', en: 'Hotspot' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'knowledge-check', question: newQuestion('hotspot', l) }) },
  { key: 'drag-drop', type: 'drag-drop', family: 'knowledge', label: { da: 'Træk og slip', en: 'Drag and drop' },
    create: (l: Lang = 'da') => newDragDrop(l) },

  { key: 'continue', type: 'continue', family: 'divider', label: { da: 'Fortsæt-knap', en: 'Continue button' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'continue', mode: 'button', label: '' }) },
  { key: 'divider', type: 'divider', family: 'divider', label: { da: 'Skillelinje', en: 'Divider' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'divider', variant: 'line', label: '' }) },
  { key: 'numbered-divider', type: 'divider', family: 'divider', label: { da: 'Nummereret skillelinje', en: 'Numbered divider' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'divider', variant: 'numbered', label: '' }) },
  { key: 'spacer', type: 'divider', family: 'divider', label: { da: 'Afstand', en: 'Spacer' },
    create: (l: Lang = 'da') => ({ id: newId(), type: 'divider', variant: 'spacer', label: '' }) },
];

export function newSection(title = 'Nyt afsnit'): Section {
  return { id: newId(), kind: 'section', title };
}

export function newBlocksLesson(title = 'Ny lektion'): Lesson {
  return { id: newId(), kind: 'lesson', lessonType: 'blocks', title, blocks: [] };
}

export function newQuizLesson(title = 'Quiz', lang: Lang = 'da'): Lesson {
  return {
    id: newId(),
    kind: 'lesson',
    lessonType: 'quiz',
    title,
    quiz: { questions: [newQuestion('single', lang)], passPercent: 80, attempts: 0, shuffle: false, revealAnswers: true, drawCount: 0, partialCredit: false },
  };
}

export function newCourse(title: string, language: 'da' | 'en' = 'da', accent: string = DEFAULT_ACCENT): Course {
  const first = newBlocksLesson(language === 'da' ? 'Introduktion' : 'Introduction');
  if (first.lessonType === 'blocks') {
    first.blocks.push(blockCatalog.find((e) => e.key === 'heading-paragraph')!.create(language));
  }
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: newId(),
    title,
    description: '',
    author: '',
    language,
    theme: { accent, fonts: { ...DEFAULT_FONTS }, shape: 'soft', coverImage: '', style: 'campus' },
    settings: { navigation: 'free', completion: { mode: 'lessons', lessonPercent: 100 }, scormVersion: '1.2' },
    outline: [first],
  };
}

/** Deep-copies a block and gives it (and its nested items) fresh ids. */
export function cloneBlock<T extends Block>(block: T): T {
  const copy = structuredClone(block) as Block;
  copy.id = newId();
  if (copy.type === 'columns') {
    copy.columns = copy.columns.map((c) => ({ id: newId(), blocks: c.blocks.map((b) => cloneBlock(b)) }));
    return copy as T;
  }
  if ('items' in copy) copy.items = copy.items.map((i: { id: string }) => ({ ...i, id: newId() })) as never;
  if (copy.type === 'drag-drop') {
    const zoneIds = new Map(copy.zones.map((z) => [z.id, newId()]));
    copy.zones = copy.zones.map((z) => ({ ...z, id: zoneIds.get(z.id)! }));
    copy.items = copy.items.map((i) => ({ ...i, id: newId(), zoneId: i.zoneId ? (zoneIds.get(i.zoneId) ?? null) : null }));
    return copy as T;
  }
  if (copy.type === 'scenario') {
    const sceneIds = new Map(copy.scenes.map((s) => [s.id, newId()]));
    const charIds = new Map(copy.characters.map((c) => [c.id, newId()]));
    copy.characters = copy.characters.map((c) => ({ ...c, id: charIds.get(c.id)! }));
    copy.startSceneId = sceneIds.get(copy.startSceneId) ?? copy.startSceneId;
    copy.scenes = copy.scenes.map((s) => ({
      ...s,
      id: sceneIds.get(s.id)!,
      characterId: s.characterId ? (charIds.get(s.characterId) ?? null) : null,
      choices: s.choices.map((c) => ({ ...c, id: newId(), next: c.next ? (sceneIds.get(c.next) ?? null) : null })),
    }));
    return copy as T;
  }
  if (copy.type === 'knowledge-check') {
    copy.question = cloneQuestion(copy.question);
  }
  return copy as T;
}

function newChart(variant: 'bar-chart' | 'line-chart' | 'pie-chart', l: Lang) {
  const da = l === 'da';
  const labels = variant === 'pie-chart' ? (da ? ['Forelæsning', 'Gruppearbejde', 'Selvstudie'] : ['Lectures', 'Group work', 'Self-study']) : ['2022', '2023', '2024', '2025'];
  const series =
    variant === 'pie-chart'
      ? [{ id: newId(), name: da ? 'Timer' : 'Hours', values: [30, 45, 25] }]
      : [
          { id: newId(), name: da ? 'Serie 1' : 'Series 1', values: [12, 18, 15, 22] },
          { id: newId(), name: da ? 'Serie 2' : 'Series 2', values: [8, 11, 16, 19] },
        ];
  return { id: newId(), type: 'chart' as const, variant, title: da ? 'Diagramtitel' : 'Chart title', description: '', unit: '', labels, series, showValues: true };
}
