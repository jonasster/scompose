import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { BlockOf } from '@scomposer/schema';
import { safeHtml } from '../context';

export function AccordionView({ block }: { block: BlockOf<'accordion'> }) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const uid = useId();
  return (
    <div className="sb-accordion">
      {block.items.map((item, i) => {
        const isOpen = !!open[item.id];
        const panelId = `${uid}-${item.id}`;
        return (
          <div key={item.id} className={`sb-acc-item${isOpen ? ' is-open' : ''}`}>
            <h3 className="sb-acc-heading">
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpen((o) => ({ ...o, [item.id]: !isOpen }))}
              >
                <span className="sb-acc-index" aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span className="sb-acc-title">{item.title}</span>
                <span className="sb-acc-icon" aria-hidden="true" />
              </button>
            </h3>
            {/* grid-rows trick animates height; visibility keeps closed panels out of the tab order */}
            <div id={panelId} className="sb-acc-panel" role="region" aria-label={item.title}>
              <div className="sb-acc-panel-inner">
                <div className="sb-rich sb-prose" dangerouslySetInnerHTML={safeHtml(item.html)} />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function TabsView({ block }: { block: BlockOf<'tabs'> }) {
  const [active, setActive] = useState(0);
  const uid = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [bar, setBar] = useState({ left: 0, width: 0 });
  const count = block.items.length;
  const current = Math.min(active, count - 1);

  // Slide the indicator under the active tab.
  useLayoutEffect(() => {
    const el = tabRefs.current[current];
    if (el) setBar({ left: el.offsetLeft, width: el.offsetWidth });
  }, [current, block.items]);

  const focusTab = (i: number) => {
    const next = (i + count) % count;
    setActive(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <div className="sb-tabs">
      <div role="tablist" className="sb-tablist">
        {block.items.map((item, i) => (
          <button
            key={item.id}
            ref={(el) => (tabRefs.current[i] = el)}
            role="tab"
            type="button"
            id={`${uid}-tab-${i}`}
            aria-selected={i === current}
            aria-controls={`${uid}-panel-${i}`}
            tabIndex={i === current ? 0 : -1}
            className="sb-tab"
            onClick={() => setActive(i)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') focusTab(i + 1);
              else if (e.key === 'ArrowLeft') focusTab(i - 1);
              else if (e.key === 'Home') focusTab(0);
              else if (e.key === 'End') focusTab(count - 1);
              else return;
              e.preventDefault();
            }}
          >
            {item.title}
          </button>
        ))}
        <span className="sb-tab-bar" aria-hidden="true" style={{ transform: `translateX(${bar.left}px) scaleX(${bar.width / 100})` }} />
      </div>
      {block.items.map((item, i) => (
        <div
          key={item.id}
          role="tabpanel"
          id={`${uid}-panel-${i}`}
          aria-labelledby={`${uid}-tab-${i}`}
          hidden={i !== current}
          tabIndex={0}
          className="sb-tabpanel sb-rich sb-prose"
          dangerouslySetInnerHTML={safeHtml(item.html)}
        />
      ))}
    </div>
  );
}
