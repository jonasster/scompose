import { Fragment, useId, useState } from 'react';
import type { BlockOf, MessageFlag } from '@scomposer/schema';
import { lineField, richField, safeHtml, showField, usePlayerEnv } from '../context';
import { fmt } from '../labels';

/** A margin note. Styles decide where it sits: Folio moves it into the margin on wide screens. */
export function SidenoteView({ block }: { block: BlockOf<'sidenote'> }) {
  const env = usePlayerEnv();
  const { labels } = env;
  const kindLabel = { note: labels.sidenoteNote, reference: labels.sidenoteReference, term: labels.sidenoteTerm }[block.kind];
  return (
    <aside className={`sb-sidenote sb-sidenote-${block.kind}`} aria-label={block.kind === 'term' && block.title ? `${kindLabel}: ${block.title}` : kindLabel}>
      <p className="sb-sidenote-label">{env.editField ? lineField(env, { blockId: block.id, path: ['title'], value: block.title, role: 'title' }) : block.title || kindLabel}</p>
      <div className="sb-rich sb-prose" {...richField(env, { blockId: block.id, path: ['html'], value: block.html, role: 'text', minimal: true })} />
    </aside>
  );
}

/** Lesson at a glance: the objective gets the biggest cell; empty facts are left out. */
export function GlanceView({ block }: { block: BlockOf<'glance'> }) {
  const { labels } = usePlayerEnv();
  const risk = block.risk === 'none' ? null : { low: labels.riskLow, medium: labels.riskMedium, high: labels.riskHigh }[block.risk];
  const facts: { key: string; label: string; value: string; className?: string }[] = [
    ...(block.duration.trim() ? [{ key: 'time', label: labels.glanceTime, value: block.duration, className: 'is-time' }] : []),
    ...(risk ? [{ key: 'risk', label: labels.glanceRisk, value: risk, className: `is-risk is-risk-${block.risk}` }] : []),
    ...(block.needs.trim() ? [{ key: 'needs', label: labels.glanceNeeds, value: block.needs, className: 'is-needs' }] : []),
    ...block.items.filter((i) => i.label.trim() || i.value.trim()).map((i) => ({ key: i.id, label: i.label, value: i.value })),
  ];
  return (
    <section className="sb-glance" aria-label={labels.glanceTitle}>
      {block.objective.trim() && (
        <div className="sb-glance-cell sb-glance-goal">
          <p className="sb-glance-label">{labels.glanceObjective}</p>
          <p className="sb-glance-objective">{block.objective}</p>
        </div>
      )}
      {facts.length > 0 && (
        <dl className="sb-glance-facts">
          {facts.map((f) => (
            <div key={f.key} className={`sb-glance-cell${f.className ? ` ${f.className}` : ''}`}>
              <dt className="sb-glance-label">{f.label}</dt>
              <dd className="sb-glance-value">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

/** Numbered flag markers for one part of a message (shown once the learner reveals them). */
function Flags({ part, numbered, shown }: { part: MessageFlag['part']; numbered: (MessageFlag & { n: number })[]; shown: boolean }) {
  if (!shown) return null;
  return (
    <>
      {numbered
        .filter((f) => f.part === part)
        .map((f) => (
          <span key={f.id} className="sb-msg-flag" aria-hidden="true" style={{ ['--n' as string]: f.n }}>
            {f.n}
          </span>
        ))}
    </>
  );
}

/**
 * A realistic email or text message to inspect. Learners reveal numbered red flags next to the part
 * they are about, with an explanation list. Links and attachments are inert text, never real links.
 */
export function MessageView({ block }: { block: BlockOf<'message'> }) {
  const { labels } = usePlayerEnv();
  const [shown, setShown] = useState(false);
  const listId = useId();
  const flags = block.flags.filter((f) => f.text.trim());
  const numbered = flags.map((f, i) => ({ ...f, n: i + 1 }));
  const email = block.channel === 'email';
  const showFlags = shown && flags.length > 0;

  const link = block.linkLabel.trim() ? (
    <span className="sb-msg-linkwrap">
      <span className={email ? 'sb-msg-button' : 'sb-msg-link'}>{block.linkLabel}</span>
      <Flags part="link" numbered={numbered} shown={showFlags} />
      {shown && block.linkUrl.trim() && (
        <span className="sb-msg-target">
          {labels.messageGoesTo} <code translate="no">{block.linkUrl}</code>
        </span>
      )}
    </span>
  ) : null;

  return (
    <figure className={`sb-msg sb-msg-${block.channel}${showFlags ? ' is-revealed' : ''}`}>
      {block.prompt.trim() && <figcaption className="sb-msg-prompt">{block.prompt}</figcaption>}
      <div className="sb-msg-frame" role="group" aria-label={email ? labels.messageEmail : labels.messageSms}>
        {email ? (
          <>
            <div className="sb-msg-head">
              <p className="sb-msg-row">
                <span className="sb-msg-key">{labels.messageFrom}</span>
                <span className="sb-msg-sender">
                  <strong>{block.senderName}</strong> {block.senderAddress && <span translate="no">&lt;{block.senderAddress}&gt;</span>}
                </span>
                <Flags part="sender" numbered={numbered} shown={showFlags} />
              </p>
              {block.subject.trim() && (
                <p className="sb-msg-row">
                  <span className="sb-msg-key">{labels.messageSubject}</span>
                  <span className="sb-msg-subject">{block.subject}</span>
                  <Flags part="subject" numbered={numbered} shown={showFlags} />
                </p>
              )}
            </div>
            <div className="sb-msg-body">
              <div className="sb-rich sb-prose" dangerouslySetInnerHTML={safeHtml(block.html)} />
              <Flags part="body" numbered={numbered} shown={showFlags} />
              {link}
              {block.attachment.trim() && (
                <p className="sb-msg-attachment">
                  <span className="sb-sr-only">{labels.messageAttachment}: </span>
                  <span className="sb-msg-file" translate="no">
                    {block.attachment}
                  </span>
                  <Flags part="attachment" numbered={numbered} shown={showFlags} />
                </p>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="sb-msg-head">
              <span className="sb-msg-avatar" aria-hidden="true">
                {(block.senderName || block.senderAddress || '?').trim().charAt(0).toUpperCase()}
              </span>
              <p className="sb-msg-sender">
                <strong>{block.senderName || block.senderAddress}</strong>
                {block.senderName && block.senderAddress && <span translate="no">{block.senderAddress}</span>}
              </p>
              <Flags part="sender" numbered={numbered} shown={showFlags} />
            </div>
            <div className="sb-msg-bubble">
              <div className="sb-rich sb-prose" dangerouslySetInnerHTML={safeHtml(block.html)} />
              <Flags part="body" numbered={numbered} shown={showFlags} />
              {link}
            </div>
          </>
        )}
      </div>
      <p className="sb-msg-note">{labels.messageExample}</p>
      {flags.length > 0 && (
        <div className="sb-msg-inspect">
          <button type="button" className="sb-btn sb-btn-ghost" aria-expanded={shown} aria-controls={listId} onClick={() => setShown((s) => !s)}>
            {shown ? labels.messageHideFlags : fmt(labels.messageShowFlags, { n: flags.length })}
          </button>
          <div id={listId} hidden={!shown}>
            {shown && (
              <>
                <p className="sb-msg-flags-title">{labels.messageFlags}</p>
                <ol className="sb-msg-flags">
                  {numbered.map((f) => (
                    <Fragment key={f.id}>
                      <li style={{ ['--n' as string]: f.n }}>
                        <span className="sb-msg-flag" aria-hidden="true">
                          {f.n}
                        </span>
                        <span>
                          <span className="sb-sr-only">{fmt(labels.messageFlag, { n: f.n })}: </span>
                          {f.text}
                        </span>
                      </li>
                    </Fragment>
                  ))}
                </ol>
              </>
            )}
          </div>
        </div>
      )}
    </figure>
  );
}
