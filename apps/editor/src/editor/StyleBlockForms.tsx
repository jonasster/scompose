import { newId, type BlockOf, type MessageFlag } from '@scomposer/schema';
import { useI18n } from '../i18n';
import { ItemTools, move, RadioGroup, Select, TextArea, TextInput } from './fields';
import { RichText } from './RichText';

type Change<T> = (fn: (b: T) => void, key?: string) => void;

export function SidenoteForm({ block, change }: { block: BlockOf<'sidenote'>; change: Change<BlockOf<'sidenote'>> }) {
  const { t } = useI18n();
  const k = (f: string) => `${block.id}-${f}`;
  return (
    <>
      <RadioGroup
        label={t.sidenoteKind}
        value={block.kind}
        onChange={(v) => change((b) => void (b.kind = v))}
        options={[
          ['note', t.sidenoteNote],
          ['reference', t.sidenoteReference],
          ['term', t.sidenoteTerm],
        ]}
      />
      <TextInput
        label={block.kind === 'term' ? t.sidenoteTermLabel : t.sidenoteTitle}
        help={block.kind === 'term' ? undefined : t.sidenoteTitleHelp}
        value={block.title}
        onChange={(v) => change((b) => void (b.title = v), k('title'))}
      />
      <RichText label={block.kind === 'term' ? t.sidenoteDefinition : t.text} value={block.html} minimal onChange={(v) => change((b) => void (b.html = v), k('html'))} />
      <p className="field-help">{t.sidenoteHelp}</p>
    </>
  );
}

export function GlanceForm({ block, change }: { block: BlockOf<'glance'>; change: Change<BlockOf<'glance'>> }) {
  const { t } = useI18n();
  const toolLabels = { up: t.moveUp, down: t.moveDown, remove: t.remove };
  const k = (f: string) => `${block.id}-${f}`;
  return (
    <>
      <TextArea label={t.glanceObjective} value={block.objective} onChange={(v) => change((b) => void (b.objective = v), k('obj'))} />
      <TextInput label={t.glanceTime} placeholder="10 min" value={block.duration} onChange={(v) => change((b) => void (b.duration = v), k('time'))} />
      <Select
        label={t.glanceRisk}
        value={block.risk}
        onChange={(v) => change((b) => void (b.risk = v))}
        options={[
          ['none', t.riskNone],
          ['low', t.riskLow],
          ['medium', t.riskMedium],
          ['high', t.riskHigh],
        ]}
      />
      <TextInput label={t.glanceNeeds} value={block.needs} onChange={(v) => change((b) => void (b.needs = v), k('needs'))} />
      <fieldset className="field">
        <legend className="field-label">{t.glanceMore}</legend>
        {block.items.map((it, i) => (
          <div className="panel-item" key={it.id}>
            <div className="choice-row">
              <input className="input" value={it.label} placeholder={t.glanceItemLabel} aria-label={`${t.glanceItemLabel} ${i + 1}`} onChange={(e) => change((b) => void (b.items[i].label = e.target.value), k(`gl-${it.id}`))} />
              <ItemTools index={i} count={block.items.length} labels={toolLabels} onMove={(to) => change((b) => move(b.items, i, to))} onRemove={() => change((b) => void b.items.splice(i, 1))} />
            </div>
            <input className="input" value={it.value} placeholder={t.glanceItemValue} aria-label={`${t.glanceItemValue} ${i + 1}`} onChange={(e) => change((b) => void (b.items[i].value = e.target.value), k(`gv-${it.id}`))} />
          </div>
        ))}
        <button type="button" className="btn btn-small btn-ghost" onClick={() => change((b) => void b.items.push({ id: newId(), label: '', value: '' }))}>
          + {t.glanceAddItem}
        </button>
        <p className="field-help">{t.glanceHelp}</p>
      </fieldset>
    </>
  );
}

export function MessageForm({ block, change }: { block: BlockOf<'message'>; change: Change<BlockOf<'message'>> }) {
  const { t } = useI18n();
  const toolLabels = { up: t.moveUp, down: t.moveDown, remove: t.remove };
  const k = (f: string) => `${block.id}-${f}`;
  const email = block.channel === 'email';
  const parts: [MessageFlag['part'], string][] = [
    ['sender', t.msgPartSender],
    ...(email ? ([['subject', t.msgPartSubject]] as [MessageFlag['part'], string][]) : []),
    ['body', t.msgPartBody],
    ['link', t.msgPartLink],
    ...(email ? ([['attachment', t.msgPartAttachment]] as [MessageFlag['part'], string][]) : []),
  ];
  return (
    <>
      <RadioGroup
        label={t.msgChannel}
        value={block.channel}
        onChange={(v) => change((b) => void (b.channel = v))}
        options={[
          ['email', t.msgEmail],
          ['sms', t.msgSms],
        ]}
      />
      <TextInput label={t.msgPrompt} value={block.prompt} onChange={(v) => change((b) => void (b.prompt = v), k('prompt'))} />
      <TextInput label={t.msgSenderName} value={block.senderName} onChange={(v) => change((b) => void (b.senderName = v), k('sn'))} />
      <TextInput label={email ? t.msgSenderAddress : t.msgSenderNumber} value={block.senderAddress} onChange={(v) => change((b) => void (b.senderAddress = v), k('sa'))} />
      {email && <TextInput label={t.msgSubject} value={block.subject} onChange={(v) => change((b) => void (b.subject = v), k('subj'))} />}
      <RichText label={t.msgBody} value={block.html} minimal onChange={(v) => change((b) => void (b.html = v), k('body'))} />
      <TextInput label={t.msgLinkLabel} value={block.linkLabel} onChange={(v) => change((b) => void (b.linkLabel = v), k('ll'))} />
      <TextInput label={t.msgLinkUrl} help={t.msgLinkUrlHelp} value={block.linkUrl} onChange={(v) => change((b) => void (b.linkUrl = v), k('lu'))} />
      {email && <TextInput label={t.msgAttachment} placeholder="Invoice_0425.pdf.exe" value={block.attachment} onChange={(v) => change((b) => void (b.attachment = v), k('att'))} />}
      <fieldset className="field">
        <legend className="field-label">{t.msgFlags}</legend>
        <p className="field-help">{t.msgFlagsHelp}</p>
        {block.flags.map((f, i) => (
          <div className="panel-item" key={f.id}>
            <div className="choice-row">
              <select className="input" value={f.part} aria-label={`${t.msgFlagPart} ${i + 1}`} onChange={(e) => change((b) => void (b.flags[i].part = e.target.value as MessageFlag['part']))}>
                {parts.map(([v, label]) => (
                  <option key={v} value={v}>
                    {label}
                  </option>
                ))}
              </select>
              <ItemTools index={i} count={block.flags.length} labels={toolLabels} onMove={(to) => change((b) => move(b.flags, i, to))} onRemove={() => change((b) => void b.flags.splice(i, 1))} />
            </div>
            <textarea className="input" rows={2} value={f.text} placeholder={t.msgFlagText} aria-label={`${t.msgFlagText} ${i + 1}`} onChange={(e) => change((b) => void (b.flags[i].text = e.target.value), k(`ft-${f.id}`))} />
          </div>
        ))}
        <button type="button" className="btn btn-small btn-ghost" onClick={() => change((b) => void b.flags.push({ id: newId(), part: 'body', text: '' }))}>
          + {t.msgAddFlag}
        </button>
      </fieldset>
    </>
  );
}
