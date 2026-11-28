import { useState } from 'react';
import { blanksOf, newId, newQuestion, type ChoiceQuestion, type Question } from '@scomposer/schema';
import { fmt, useI18n } from '../i18n';
import { ItemTools, move, RadioGroup, Section, TextArea, TextInput, Toggle, VariantTiles } from './fields';
import { questionArt } from './variantArt';
import { DragDropForm } from './DragDropForm';
import { MediaField } from './MediaField';
import { RectCanvas } from './RectCanvas';
import { RichText } from './RichText';

interface Props {
  question: Question;
  /** mutate a draft of the question */
  change: (fn: (q: Question) => void, key?: string) => void;
  /** language for starter content when switching question type */
  contentLang?: 'da' | 'en';
  /** needed for image uploads (hotspot) */
  courseId: string;
}

const isChoice = (k: Question['kind']) => k === 'single' || k === 'multiple' || k === 'truefalse';

export function QuestionEditor({ question: q, change, contentLang = 'da', courseId }: Props) {
  const { t } = useI18n();

  const setKind = (kind: Question['kind']) =>
    change((d) => {
      if (isChoice(kind) && isChoice(d.kind)) {
        const c = d as ChoiceQuestion;
        c.kind = kind as ChoiceQuestion['kind'];
        if (kind === 'truefalse') {
          const correctFirst = c.choices[0]?.correct ?? true;
          c.choices = [
            { id: c.choices[0]?.id ?? newId(), text: c.choices[0]?.text || 'Sandt', correct: correctFirst, feedback: c.choices[0]?.feedback ?? '' },
            { id: c.choices[1]?.id ?? newId(), text: c.choices[1]?.text || 'Falsk', correct: !correctFirst, feedback: c.choices[1]?.feedback ?? '' },
          ];
        } else if (kind === 'single') {
          let seen = false;
          c.choices.forEach((x) => {
            if (x.correct && !seen) seen = true;
            else x.correct = false;
          });
          if (!seen && c.choices[0]) c.choices[0].correct = true;
        }
        return;
      }
      // Different family: start from the starter content but keep the id, prompt and feedback.
      const fresh = newQuestion(kind, contentLang);
      const keep = { id: d.id, prompt: d.prompt, feedbackCorrect: d.feedbackCorrect, feedbackIncorrect: d.feedbackIncorrect };
      const target = d as Record<string, unknown>;
      for (const key of Object.keys(target)) delete target[key];
      Object.assign(target, fresh, keep);
    });

  const kindName: Record<Question['kind'], string> = {
    single: t.single,
    multiple: t.multiple,
    truefalse: t.truefalse,
    blanks: t.blanks,
    matching: t.matching,
    ordering: t.ordering,
    hotspot: t.hotspot,
    dragdrop: t.dragDropQuestion,
  };

  return (
    <div className="question-editor">
      <Section title={t.questionType} summary={kindName[q.kind]}>
      <VariantTiles
        hideLabel
        label={t.questionType}
        value={q.kind}
        onChange={setKind}
        options={[
          { value: 'single', label: t.single, art: questionArt.single },
          { value: 'multiple', label: t.multiple, art: questionArt.multiple },
          { value: 'truefalse', label: t.truefalse, art: questionArt.truefalse },
          { value: 'blanks', label: t.blanks, art: questionArt.blanks },
          { value: 'matching', label: t.matching, art: questionArt.matching },
          { value: 'ordering', label: t.ordering, art: questionArt.ordering },
          { value: 'hotspot', label: t.hotspot, art: questionArt.hotspot },
          { value: 'dragdrop', label: t.dragDropQuestion, art: questionArt.dragdrop },
        ]}
      />
      </Section>
      <div className="field">
        <span className="field-label">{t.question}</span>
        <RichText key={q.id} label={t.question} value={q.prompt} minimal onChange={(html) => change((d) => void (d.prompt = html), `prompt-${q.id}`)} />
      </div>
      {isChoice(q.kind) && <ChoiceFields q={q as ChoiceQuestion} change={change} />}
      {q.kind === 'blanks' && <BlanksFields q={q} change={change} />}
      {q.kind === 'matching' && <MatchingFields q={q} change={change} />}
      {q.kind === 'ordering' && <OrderingFields q={q} change={change} />}
      {q.kind === 'hotspot' && <HotspotFields q={q} change={change} courseId={courseId} />}
      {q.kind === 'dragdrop' && (
        <DragDropForm
          boardOnly
          courseId={courseId}
          block={q}
          change={(fn, key) =>
            change((d) => {
              if (d.kind === 'dragdrop') fn(d);
            }, key)
          }
        />
      )}
      <TextArea label={t.feedbackCorrect} value={q.feedbackCorrect} onChange={(v) => change((d) => void (d.feedbackCorrect = v), `fc-${q.id}`)} />
      <TextArea label={t.feedbackIncorrect} value={q.feedbackIncorrect} onChange={(v) => change((d) => void (d.feedbackIncorrect = v), `fi-${q.id}`)} />
    </div>
  );
}

type Fields<K extends Question['kind']> = { q: Extract<Question, { kind: K }>; change: Props['change'] };

/** Narrows a draft to one kind before mutating it. */
function on<K extends Question['kind']>(change: Props['change'], kind: K) {
  return (fn: (d: Extract<Question, { kind: K }>) => void, key?: string) =>
    change((d) => {
      if (d.kind === kind) fn(d as Extract<Question, { kind: K }>);
    }, key);
}

function ChoiceFields({ q, change }: { q: ChoiceQuestion; change: Props['change'] }) {
  const [showPerAnswer, setShowPerAnswer] = useState(false);
  const { t } = useI18n();
  const toolLabels = { up: t.moveUp, down: t.moveDown, remove: t.remove };
  const c = (fn: (d: ChoiceQuestion) => void, key?: string) => change((d) => void (isChoice(d.kind) && fn(d as ChoiceQuestion)), key);
  const setCorrect = (index: number, value: boolean) =>
    c((d) => {
      if (d.kind === 'multiple') d.choices[index].correct = value;
      else d.choices.forEach((x, i) => (x.correct = i === index));
    });

  const perAnswer = showPerAnswer || q.choices.some((x) => x.feedback?.trim());

  return (
    <fieldset className="field">
      <legend className="field-label">{t.choices}</legend>
      {q.choices.map((ch, i) => (
        <div key={ch.id} className={perAnswer ? 'choice-with-feedback' : undefined}>
        <div className="choice-row">
          <input
            type={q.kind === 'multiple' ? 'checkbox' : 'radio'}
            name={`correct-${q.id}`}
            checked={ch.correct}
            onChange={(e) => setCorrect(i, e.target.checked)}
            aria-label={`${t.correct}: ${ch.text}`}
            title={t.correct}
          />
          <input className="input" value={ch.text} aria-label={`${t.choices} ${i + 1}`} onChange={(e) => c((d) => void (d.choices[i].text = e.target.value), `choice-${ch.id}`)} />
          {q.kind !== 'truefalse' && (
            <ItemTools
              index={i}
              count={q.choices.length}
              labels={toolLabels}
              onMove={(to) => c((d) => move(d.choices, i, to))}
              onRemove={
                q.choices.length > 2
                  ? () =>
                      c((d) => {
                        const removedCorrect = d.choices[i].correct;
                        d.choices.splice(i, 1);
                        if (removedCorrect && !d.choices.some((x) => x.correct)) d.choices[0].correct = true;
                      })
                  : undefined
              }
            />
          )}
        </div>
        {perAnswer && (
          <input
            className="input choice-feedback"
            value={ch.feedback ?? ''}
            placeholder={t.choiceFeedbackPlaceholder}
            aria-label={`${t.choiceFeedbackPlaceholder}: ${ch.text}`}
            onChange={(e) => c((d) => void (d.choices[i].feedback = e.target.value), `cfb-${ch.id}`)}
          />
        )}
        </div>
      ))}
      <Toggle label={t.perAnswerFeedback} checked={perAnswer} onChange={(v) => {
        setShowPerAnswer(v);
        if (!v) c((d) => d.choices.forEach((x) => (x.feedback = '')));
      }} />
      {q.kind !== 'truefalse' && (
        <button type="button" className="btn btn-small btn-ghost" onClick={() => c((d) => void d.choices.push({ id: newId(), text: '', correct: false, feedback: '' }))}>
          + {t.addChoice}
        </button>
      )}
      {q.kind === 'multiple' && q.choices.filter((x) => x.correct).length === 0 && <p className="error">{t.correct}?</p>}
    </fieldset>
  );
}

function BlanksFields({ q, change }: Fields<'blanks'>) {
  const { t } = useI18n();
  const c = on(change, 'blanks');
  const blanks = blanksOf(q);
  return (
    <>
      <div className="field">
        <label className="field-label" htmlFor={`blanks-${q.id}`}>
          {t.blanksText}
        </label>
        <textarea id={`blanks-${q.id}`} className="input input-mono" rows={5} value={q.text} onChange={(e) => c((d) => void (d.text = e.target.value), `bt-${q.id}`)} />
        <p className="field-help">{t.blanksHelp}</p>
        {blanks.length ? (
          <p className="blank-chips">
            {fmt(t.blanksFound, { n: blanks.length, list: '' })}
            {blanks.map((answers, i) => (
              <span key={i} className="blank-chip">
                {i + 1}. {answers.join(' / ')}
              </span>
            ))}
          </p>
        ) : (
          <p className="error">{t.blanksNone}</p>
        )}
      </div>
      <RadioGroup
        label={t.blanksMode}
        value={q.mode}
        onChange={(v) => c((d) => void (d.mode = v))}
        options={[
          ['type', t.blanksModeType],
          ['select', t.blanksModeSelect],
        ]}
      />
      {q.mode === 'type' && <Toggle label={t.caseSensitive} checked={q.caseSensitive} onChange={(v) => c((d) => void (d.caseSensitive = v))} />}
      {q.mode === 'select' && (
        <TextInput
          label={t.distractors}
          value={q.distractors.join(', ')}
          onChange={(v) => c((d) => void (d.distractors = v.split(',').map((x) => x.trim()).filter(Boolean)), `bd-${q.id}`)}
        />
      )}
    </>
  );
}

function MatchingFields({ q, change }: Fields<'matching'>) {
  const { t } = useI18n();
  const c = on(change, 'matching');
  const toolLabels = { up: t.moveUp, down: t.moveDown, remove: t.remove };
  return (
    <fieldset className="field">
      <legend className="field-label">{t.pairs}</legend>
      {q.pairs.map((p, i) => (
        <div className="pair-row" key={p.id}>
          <input className="input" value={p.left} placeholder={t.pairLeft} aria-label={`${t.pairLeft} ${i + 1}`} onChange={(e) => c((d) => void (d.pairs[i].left = e.target.value), `pl-${p.id}`)} />
          <span className="pair-arrow" aria-hidden="true">
            →
          </span>
          <input className="input" value={p.right} placeholder={t.pairRight} aria-label={`${t.pairRight} ${i + 1}`} onChange={(e) => c((d) => void (d.pairs[i].right = e.target.value), `pr-${p.id}`)} />
          <ItemTools index={i} count={q.pairs.length} labels={toolLabels} onMove={(to) => c((d) => move(d.pairs, i, to))} onRemove={q.pairs.length > 2 ? () => c((d) => void d.pairs.splice(i, 1)) : undefined} />
        </div>
      ))}
      <button type="button" className="btn btn-small btn-ghost" onClick={() => c((d) => void d.pairs.push({ id: newId(), left: '', right: '' }))}>
        + {t.addPair}
      </button>
    </fieldset>
  );
}

function OrderingFields({ q, change }: Fields<'ordering'>) {
  const { t } = useI18n();
  const c = on(change, 'ordering');
  const toolLabels = { up: t.moveUp, down: t.moveDown, remove: t.remove };
  return (
    <fieldset className="field">
      <legend className="field-label">{t.orderItems}</legend>
      <p className="field-help">{t.orderHelp}</p>
      {q.items.map((it, i) => (
        <div className="choice-row" key={it.id}>
          <span className="zone-swatch" aria-hidden="true">
            {i + 1}
          </span>
          <input className="input" value={it.text} aria-label={`${t.orderItems} ${i + 1}`} onChange={(e) => c((d) => void (d.items[i].text = e.target.value), `oi-${it.id}`)} />
          <ItemTools index={i} count={q.items.length} labels={toolLabels} onMove={(to) => c((d) => move(d.items, i, to))} onRemove={q.items.length > 2 ? () => c((d) => void d.items.splice(i, 1)) : undefined} />
        </div>
      ))}
      <button type="button" className="btn btn-small btn-ghost" onClick={() => c((d) => void d.items.push({ id: newId(), text: '' }))}>
        + {t.addItem}
      </button>
    </fieldset>
  );
}

function HotspotFields({ q, change, courseId }: Fields<'hotspot'> & { courseId: string }) {
  const { t } = useI18n();
  const c = on(change, 'hotspot');
  const name = (a: { label: string }, i: number) => a.label || `${t.hotspotAreas} ${i + 1}`;
  return (
    <>
      <MediaField courseId={courseId} kind="image" accept="image/*" label={t.image} value={q.image} onChange={(v) => c((d) => void (d.image = v))} />
      {q.image && <TextInput label={t.altText} help={t.altHelp} value={q.alt} onChange={(v) => c((d) => void (d.alt = v), `ha-${q.id}`)} />}
      <fieldset className="field">
        <legend className="field-label">{t.hotspotAreas}</legend>
        {q.image ? (
          <RectCanvas
            image={q.image}
            rects={q.areas}
            label={name}
            help={t.hotspotAreaHelp}
            rectClass={(a) => (a.correct ? 'is-correct' : 'is-wrong')}
            onRect={(id, patch, key) =>
              c((d) => {
                const a = d.areas.find((x) => x.id === id);
                if (a) Object.assign(a, patch);
              }, key)
            }
          />
        ) : (
          <p className="field-help">{t.hotspotNeedsImage}</p>
        )}
        {q.areas.map((a, i) => (
          <div className="choice-row" key={a.id}>
            <input type="checkbox" checked={a.correct} title={t.areaCorrect} aria-label={`${t.areaCorrect}: ${name(a, i)}`} onChange={(e) => c((d) => void (d.areas[i].correct = e.target.checked))} />
            <input className="input" value={a.label} placeholder={name(a, i)} aria-label={`${t.areaName} ${i + 1}`} onChange={(e) => c((d) => void (d.areas[i].label = e.target.value), `hl-${a.id}`)} />
            <ItemTools index={i} count={q.areas.length} labels={{ up: t.moveUp, down: t.moveDown, remove: t.remove }} onMove={(to) => c((d) => move(d.areas, i, to))} onRemove={q.areas.length > 1 ? () => c((d) => void d.areas.splice(i, 1)) : undefined} />
          </div>
        ))}
        <button type="button" className="btn btn-small btn-ghost" onClick={() => c((d) => void d.areas.push({ id: newId(), label: '', correct: true, x: 10 + d.areas.length * 5, y: 10 + d.areas.length * 5, w: 25, h: 25 }))}>
          + {t.addArea}
        </button>
        {!q.areas.some((a) => a.correct) && <p className="error">{t.hotspotNoCorrect}</p>}
      </fieldset>
    </>
  );
}
