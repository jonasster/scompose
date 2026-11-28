import { useRef, useState } from 'react';
import { formatTime, newId, newQuestion, parseTime, type BlockOf } from '@scomposer/schema';
import { resolveMedia } from '../api';
import { fmt, useI18n } from '../i18n';
import { A11ySection, hasText, TextInput } from './fields';
import { MediaField } from './MediaField';
import { QuestionEditor } from './QuestionEditor';
import { RichText } from './RichText';

type Block = BlockOf<'interactive-video'>;

interface Props {
  courseId: string;
  block: Block;
  change: (fn: (b: Block) => void, key?: string) => void;
  contentLang?: 'da' | 'en';
}

/** Time field that accepts "1:23" or "83" and only commits a valid value. */
function TimeInput({ value, onChange, label }: { value: number; onChange: (s: number) => void; label: string }) {
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? formatTime(value, { precise: true });
  const bad = text !== null && parseTime(text) === null;
  return (
    <input
      className={`input input-time${bad ? ' is-invalid' : ''}`}
      value={shown}
      aria-label={label}
      aria-invalid={bad}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        const s = text === null ? null : parseTime(text);
        if (s !== null) onChange(Math.round(s * 10) / 10);
        setText(null);
      }}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  );
}

export function InteractiveVideoForm({ courseId, block, change, contentLang = 'da' }: Props) {
  const { t } = useI18n();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [now, setNow] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const k = (f: string) => `${block.id}-${f}`;
  const cues = [...block.items].sort((a, b) => a.time - b.time);

  const add = (kind: 'note' | 'question') => {
    const id = newId();
    const time = Math.round((videoRef.current?.currentTime ?? 0) * 10) / 10;
    change((b) =>
      void b.items.push({ id, time, kind, title: '', html: '', question: kind === 'question' ? newQuestion('single', contentLang) : undefined }),
    );
    setOpen(id);
  };

  const edit = (id: string, fn: (c: Block['items'][number]) => void, key?: string) =>
    change((b) => {
      const c = b.items.find((x) => x.id === id);
      if (c) fn(c);
    }, key);

  return (
    <>
      <MediaField courseId={courseId} kind="video" accept="video/mp4,video/webm" label={t.videoFile} value={block.src} onChange={(v) => change((b) => void (b.src = v))} />
      <p className="field-help">{t.ivideoUploadOnly}</p>
      <MediaField courseId={courseId} kind="image" accept="image/*" label={t.poster} value={block.poster} onChange={(v) => change((b) => void (b.poster = v))} />
      <TextInput label={t.title} value={block.title} onChange={(v) => change((b) => void (b.title = v), k('title'))} />

      <fieldset className="field">
        <legend className="field-label">{t.ivideoCues}</legend>
        {block.src ? (
          <>
            <video ref={videoRef} className="ivideo-preview" src={resolveMedia(block.src)} controls preload="metadata" onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)} />
            <div className="row">
              <button type="button" className="btn btn-small" onClick={() => add('question')}>
                + {fmt(t.addQuestionAt, { time: formatTime(now, { precise: true }) })}
              </button>
              <button type="button" className="btn btn-small btn-ghost" onClick={() => add('note')}>
                + {fmt(t.addNoteAt, { time: formatTime(now, { precise: true }) })}
              </button>
            </div>
            <p className="field-help">{t.ivideoHelp}</p>
          </>
        ) : (
          <p className="field-help">{t.ivideoNeedsVideo}</p>
        )}
        {cues.map((c) => (
          <div className={`panel-item cue-item${open === c.id ? ' is-active' : ''}`} key={c.id}>
            <div className="choice-row">
              <TimeInput value={c.time} label={t.cueTime} onChange={(s) => edit(c.id, (d) => void (d.time = s))} />
              <button type="button" className="cue-toggle" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}>
                <span className={`cue-kind is-${c.kind}`}>{c.kind === 'question' ? t.question : t.note}</span>
                <span className="cue-title">{c.title || (c.kind === 'question' ? c.question?.prompt.replace(/<[^>]+>/g, '') : c.html.replace(/<[^>]+>/g, '')) || '…'}</span>
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label={t.cueJump}
                title={t.cueJump}
                onClick={() => {
                  if (videoRef.current) videoRef.current.currentTime = c.time;
                }}
              >
                ▶
              </button>
              <button type="button" className="icon-btn danger" aria-label={t.remove} title={t.remove} onClick={() => change((b) => void b.items.splice(b.items.findIndex((x) => x.id === c.id), 1))}>
                ✕
              </button>
            </div>
            {open === c.id && (
              <div className="cue-body">
                <TextInput label={t.title} value={c.title} onChange={(v) => edit(c.id, (d) => void (d.title = v), k(`ct-${c.id}`))} />
                {c.kind === 'question' && c.question ? (
                  <QuestionEditor
                    courseId={courseId}
                    contentLang={contentLang}
                    question={c.question}
                    change={(fn, key) => edit(c.id, (d) => d.question && fn(d.question), key)}
                  />
                ) : (
                  <div className="field">
                    <span className="field-label">{t.text}</span>
                    <RichText label={t.text} value={c.html} onChange={(v) => edit(c.id, (d) => void (d.html = v), k(`ch-${c.id}`))} />
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </fieldset>

      <A11ySection done={block.captions.some((x) => x.src) || hasText(block.transcript)}>
        <MediaField
          courseId={courseId}
          kind="file"
          accept=".vtt,text/vtt"
          label={t.captions}
          value={block.captions[0]?.src ?? ''}
          onChange={(v) => change((b) => void (b.captions = v ? [{ src: v, lang: contentLang, label: contentLang === 'da' ? 'Dansk' : 'English' }] : []))}
        />
        <div className="field">
          <span className="field-label">{t.transcript}</span>
          <RichText label={t.transcript} value={block.transcript} onChange={(v) => change((b) => void (b.transcript = v), k('tr'))} />
        </div>
      </A11ySection>
    </>
  );
}
