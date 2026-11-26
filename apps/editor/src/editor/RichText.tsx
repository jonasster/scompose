import { useEffect } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';

interface Props {
  value: string;
  onChange: (html: string) => void;
  label: string;
  minimal?: boolean;
}

/** Rich text field backed by TipTap. Stores HTML; the player sanitizes it on render. */
export function RichText({ value, onChange, label, minimal }: Props) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [3, 4] }, codeBlock: false }),
      Link.configure({ openOnClick: false, HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' } }),
    ],
    content: value,
    editorProps: { attributes: { class: 'rt-content', 'aria-label': label, role: 'textbox', 'aria-multiline': 'true' } },
    onUpdate: ({ editor }) => onChange(editor.isEmpty ? '' : editor.getHTML()),
  });

  // Keep in sync when the value changes from outside (undo, switching blocks).
  useEffect(() => {
    if (editor && !editor.isFocused && editor.getHTML() !== value) editor.commands.setContent(value, false);
  }, [editor, value]);

  if (!editor) return null;

  const btn = (name: string, text: string, run: () => void, active = editor.isActive(name)) => (
    <button
      type="button"
      className={`rt-btn${active ? ' is-active' : ''}`}
      aria-pressed={active}
      onMouseDown={(e) => e.preventDefault()}
      onClick={run}
      title={name}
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
    <div className="rt">
      <div className="rt-toolbar" role="toolbar" aria-label={label}>
        {btn('bold', 'B', () => editor.chain().focus().toggleBold().run())}
        {btn('italic', 'I', () => editor.chain().focus().toggleItalic().run())}
        {btn('link', '🔗', setLink)}
        {!minimal && (
          <>
            {btn('bulletList', '•', () => editor.chain().focus().toggleBulletList().run())}
            {btn('orderedList', '1.', () => editor.chain().focus().toggleOrderedList().run())}
            {btn('heading', 'H', () => editor.chain().focus().toggleHeading({ level: 3 }).run(), editor.isActive('heading', { level: 3 }))}
            {btn('blockquote', '❝', () => editor.chain().focus().toggleBlockquote().run())}
          </>
        )}
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
