import { useEffect, useRef, type ReactNode } from 'react';
import { BubbleMenu, EditorContent, Extension, Node, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import type { EditFieldSpec, FieldRole } from '@scomposer/player';
import { useI18n } from '../i18n';

/*
 * Author text edited in place on the lesson canvas (pass 10). The player's views hand each field to
 * PlayerEnv.editField; the canvas renders one of these in its place. It is styled by the player's own
 * classes around it, so the text looks as the learner will see it.
 *   rich: TipTap with the panel's marks, and a small floating toolbar over a selection
 *   line: one paragraph of plain text (headings, titles, labels); Enter moves to the next field
 * Escape leaves the field (the block stays selected). Undo inside a field is TipTap's own, as in the panel.
 */

/** List buttons are drawn: a visible "1." would have to be part of the button's name (WCAG 2.5.3). */
function ListIcon({ numbered }: { numbered?: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true" focusable="false">
      <path d="M6.5 4h7M6.5 8h7M6.5 12h7" />
      {numbered ? <path d="M2.5 3l1-.6V6M2.2 9.2h1.8l-1.8 2.3h1.9" strokeWidth="1.2" /> : <path d="M3 4h.1M3 8h.1M3 12h.1" strokeWidth="2.2" />}
    </svg>
  );
}

/** A document of exactly one paragraph, for single-line fields. */
const OneLine = Node.create({ name: 'doc', topNode: true, content: 'paragraph' });

const escapeText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Focus the next in-place field of the same block, or leave the field when it is the last. */
function focusNext(from: HTMLElement) {
  const block = from.closest('.canvas-block, .canvas-cell');
  const fields = [...(block?.querySelectorAll<HTMLElement>('[data-edit-field]') ?? [])];
  const next = fields[fields.indexOf(from) + 1];
  if (next) next.focus();
  else from.blur();
}

export function InlineField({ spec, blockName, onChange }: { spec: EditFieldSpec; blockName: string; onChange: (value: string) => void }) {
  const { t } = useI18n();
  const line = spec.kind === 'line';
  const roleName: Record<FieldRole, string> = { heading: t.heading, text: t.text, caption: t.caption, attribution: t.attribution, label: t.label, title: t.title, item: t.itemField };
  const placeholder: Record<FieldRole, string> = { heading: t.phHeading, text: t.phText, caption: t.phCaption, attribution: t.phAttribution, label: t.phLabel, title: t.phTitle, item: t.phItem };
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const editor = useEditor({
    extensions: line
      ? [
          OneLine,
          StarterKit.configure({
            document: false, blockquote: false, bold: false, bulletList: false, code: false, codeBlock: false, hardBreak: false,
            heading: false, horizontalRule: false, italic: false, listItem: false, orderedList: false, strike: false,
          }),
          Extension.create({
            name: 'lineKeys',
            addKeyboardShortcuts() {
              return {
                Enter: ({ editor: e }) => (focusNext(e.view.dom), true),
                'Shift-Enter': () => true,
              };
            },
          }),
        ]
      : [
          StarterKit.configure(
            spec.minimal
              ? { heading: false, bulletList: false, orderedList: false, listItem: false, blockquote: false, codeBlock: false, horizontalRule: false }
              : { heading: { levels: [3, 4] }, codeBlock: false, horizontalRule: false },
          ),
          Link.configure({ openOnClick: false, HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' } }),
        ],
    content: line ? `<p>${escapeText(spec.value)}</p>` : spec.value,
    editorProps: {
      attributes: {
        class: 'canvas-edit-pm',
        role: 'textbox',
        'aria-multiline': line ? 'false' : 'true',
        'aria-label': `${roleName[spec.role]} (${blockName})`,
        'data-edit-field': '',
        'data-placeholder': placeholder[spec.role],
        spellcheck: 'true',
      },
      handleKeyDown: (view, event) => {
        if (event.key !== 'Escape') return false;
        // back to the block's ✎ button, so the keyboard carries on from the block
        const edit = view.dom.closest('.canvas-cell, .canvas-block')?.querySelector<HTMLElement>(':scope > .block-toolbar .edit-btn');
        if (edit) edit.focus();
        else view.dom.blur();
        return true;
      },
    },
    onCreate: ({ editor: e }) => e.view.dom.toggleAttribute('data-empty', e.isEmpty),
    onUpdate: ({ editor: e }) => {
      e.view.dom.toggleAttribute('data-empty', e.isEmpty);
      onChangeRef.current(line ? e.getText() : e.isEmpty ? '' : e.getHTML());
    },
  });

  // Keep in step with the panel, undo and other changes, but never while the author is typing here.
  useEffect(() => {
    if (!editor || editor.isFocused) return;
    const current = line ? editor.getText() : editor.isEmpty ? '' : editor.getHTML();
    if (current !== spec.value) {
      editor.commands.setContent(line ? `<p>${escapeText(spec.value)}</p>` : spec.value, false);
      editor.view.dom.toggleAttribute('data-empty', editor.isEmpty);
    }
  }, [editor, spec.value, line]);

  if (!editor) return null;

  const mark = (name: string, label: string, text: ReactNode, run: () => void) => (
    <button
      type="button"
      className={`rt-btn${editor.isActive(name) ? ' is-active' : ''}`}
      aria-pressed={editor.isActive(name)}
      aria-label={label}
      title={label}
      onMouseDown={(e) => e.preventDefault()}
      onClick={run}
    >
      {text}
    </button>
  );
  const setLink = () => {
    const prev = editor.getAttributes('link').href as string | undefined;
    const url = window.prompt('URL', prev ?? 'https://');
    if (url === null) return;
    if (url === '') editor.chain().focus().unsetLink().run();
    else if (/^(https?:|mailto:)/i.test(url)) editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
  };

  return (
    <>
      {!line && (
        // The holder matters: TipTap moves the menu's element to the page body, so when this field goes away
        // React must remove the holder, not the moved element (removing that one throws and blanks the app).
        <span className="canvas-bubble-holder" hidden>
        <BubbleMenu editor={editor} tippyOptions={{ duration: 120, placement: 'top', aria: { content: null, expanded: false } }} className="canvas-bubble">
          <div role="toolbar" aria-label={t.textFormat}>
            {mark('bold', t.fmtBold, 'B', () => editor.chain().focus().toggleBold().run())}
            {mark('italic', t.fmtItalic, 'I', () => editor.chain().focus().toggleItalic().run())}
            {mark('link', t.fmtLink, '🔗', setLink)}
            {!spec.minimal && mark('bulletList', t.fmtBullets, <ListIcon />, () => editor.chain().focus().toggleBulletList().run())}
            {!spec.minimal && mark('orderedList', t.fmtNumbers, <ListIcon numbered />, () => editor.chain().focus().toggleOrderedList().run())}
          </div>
        </BubbleMenu>
        </span>
      )}
      <EditorContent editor={editor} className={`canvas-edit${line ? ' is-line' : ''}`} />
    </>
  );
}
