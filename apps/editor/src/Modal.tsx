import { useEffect, useRef, type ReactNode } from 'react';
import { useI18n } from './i18n';

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    if (!d.open) d.showModal();
    // showModal focuses the close button; start in the first form control instead.
    d.querySelector<HTMLElement>('.modal-body input, .modal-body select, .modal-body textarea, .modal-body button')?.focus();
    return () => previouslyFocused?.focus?.();
  }, []);

  return (
    <dialog
      ref={ref}
      className={`modal${wide ? ' modal-wide' : ''}`}
      aria-labelledby="modal-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <header className="modal-head">
        <h2 id="modal-title">{title}</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label={t.close}>
          ✕
        </button>
      </header>
      <div className="modal-body">{children}</div>
    </dialog>
  );
}
