import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

/*
 * A menu button (WAI-ARIA menu button pattern), shared by the top bar, the block toolbar and the
 * outline. Enter, Space or ↓ on the button opens it with the first item focused (↑ the last);
 * ↑/↓ move, Home/End jump, a letter jumps to the next item starting with it, Escape closes and
 * returns to the button, Tab closes. Picking an item closes the menu first, then runs it, so an
 * item that opens a dialog gets the focus cleanly.
 */

export interface MenuItem {
  label: string;
  onSelect: () => void;
  /** a number or short note after the label, e.g. open comments */
  badge?: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  /** a line above this item */
  separator?: boolean;
  /** for showing an item only in some layouts (e.g. narrow columns) */
  className?: string;
}

export function Menu({
  label,
  children,
  items,
  className = 'btn btn-small btn-ghost',
  align = 'start',
  title,
}: {
  /** the button's accessible name when its content is only an icon */
  label?: string;
  /** what the button shows */
  children: ReactNode;
  items: (MenuItem | false | null | undefined)[];
  className?: string;
  /** which edge of the button the menu lines up with */
  align?: 'start' | 'end';
  title?: string;
}) {
  const [open, setOpen] = useState<false | 'first' | 'last'>(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const buttonId = useId();
  const list = items.filter((i): i is MenuItem => !!i);

  const entries = () => [...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([disabled])') ?? [])];
  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) buttonRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const all = entries();
    (open === 'last' ? all[all.length - 1] : all[0])?.focus();
    const onDown = (e: MouseEvent) => rootRef.current && !rootRef.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const onButtonKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(e.key === 'ArrowUp' ? 'last' : 'first');
    }
  };

  const onMenuKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const all = entries();
    const i = all.indexOf(document.activeElement as HTMLButtonElement);
    const go = (n: number) => {
      e.preventDefault();
      all[(n + all.length) % all.length]?.focus();
    };
    if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(all.length - 1);
    else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation(); // the menu, not the dialog or picker around it
      close();
    } else if (e.key === 'Tab') setOpen(false);
    else if (e.key.length === 1 && /\S/.test(e.key)) {
      const k = e.key.toLowerCase();
      const order = [...all.slice(i + 1), ...all.slice(0, i + 1)];
      const hit = order.find((b) => (b.textContent ?? '').trim().toLowerCase().startsWith(k));
      if (hit) {
        e.preventDefault();
        hit.focus();
      }
    }
  };

  return (
    <div className={`menu${open ? ' is-open' : ''}`} ref={rootRef}>
      <button
        ref={buttonRef}
        id={buttonId}
        type="button"
        className={className}
        aria-haspopup="menu"
        aria-expanded={!!open}
        aria-controls={open ? menuId : undefined}
        aria-label={label}
        title={title}
        onClick={() => (open ? close(false) : setOpen('first'))}
        onKeyDown={onButtonKey}
      >
        {children}
      </button>
      {open && (
        <div className={`menu-list align-${align}`} role="menu" id={menuId} ref={menuRef} aria-labelledby={buttonId} onKeyDown={onMenuKey}>
          {list.map((item, n) => (
            <div key={`${n}-${item.label}`} className={[item.separator && 'menu-sep', item.className].filter(Boolean).join(' ') || undefined} role="none">
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                className={`menu-item${item.danger ? ' is-danger' : ''}`}
                disabled={item.disabled}
                onClick={() => {
                  close();
                  item.onSelect();
                }}
              >
                <span>{item.label}</span>
                {item.badge != null && <span className="menu-badge">{item.badge}</span>}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
