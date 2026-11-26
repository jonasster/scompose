import { useEffect, useRef, useState } from 'react';
import { blockCatalog, familyLabels, type Block, type BlockFamily } from '@scomposer/schema';
import type { LibraryItem } from '../api';
import { LayoutIcon } from './LayoutPicker';
import { LibraryList } from './Library';
import { useI18n } from '../i18n';

const order: BlockFamily[] = ['layout', 'text', 'media', 'interactive', 'knowledge', 'divider'];

export function InsertMenu({
  onPick,
  onPickLibrary,
  onClose,
  contentLang,
  inColumn = false,
}: {
  onPick: (b: Block) => void;
  /** when given, a Library tab lists saved blocks to insert */
  onPickLibrary?: (item: LibraryItem) => Promise<void>;
  onClose: () => void;
  contentLang: 'da' | 'en';
  /** inside a column: no nested columns and no continue gates */
  inColumn?: boolean;
}) {
  const { t, lang } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<'blocks' | 'library'>('blocks');

  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('.insert-item, .tab-btn')?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const onClick = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onClose();
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [onClose]);

  return (
    <div className="insert-menu" ref={ref} role="dialog" aria-label="Blocks">
      {onPickLibrary && (
        <div className="tabs-nav insert-tabs" role="tablist">
          <button type="button" role="tab" className="tab-btn" aria-selected={tab === 'blocks'} onClick={() => setTab('blocks')}>
            {t.blocksTab}
          </button>
          <button type="button" role="tab" className="tab-btn" aria-selected={tab === 'library'} onClick={() => setTab('library')}>
            {t.library}
          </button>
        </div>
      )}
      {tab === 'library' && onPickLibrary ? (
        <LibraryList kind="blocks" onPick={onPickLibrary} />
      ) : (
        order
          .filter((family) => !(inColumn && family === 'layout'))
          .map((family) => (
            <div key={family} className="insert-family">
              <h3>{familyLabels[family][lang]}</h3>
              <div className="insert-grid">
                {blockCatalog
                  .filter((e) => e.family === family && !(inColumn && (e.type === 'continue' || e.type === 'scenario')))
                  .map((e) => (
                    <button key={e.key} type="button" className="insert-item" onClick={() => onPick(e.create(contentLang))}>
                      {e.layout ? <LayoutIcon layout={e.layout} /> : <span className={`insert-icon fam-${family}`} aria-hidden="true" />}
                      {e.label[lang]}
                    </button>
                  ))}
              </div>
            </div>
          ))
      )}
    </div>
  );
}
