import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { blockCatalog, familyLabels, type Block, type BlockFamily, type BlockType, type CatalogEntry, type Localized } from '@scompose/schema';
import type { LibraryItem } from '../api';
import { BlockIcon } from './blockIcons';
import { LayoutIcon } from './LayoutPicker';
import { LibraryList } from './Library';
import { fmt, useI18n } from '../i18n';

const ORDER: BlockFamily[] = ['layout', 'text', 'media', 'interactive', 'knowledge', 'divider'];

/** One button in the picker: a catalog entry, or the single Columns entry that leads on to the layouts. */
interface Item {
  key: string;
  type: BlockType;
  family: BlockFamily;
  label: Localized;
  entry?: CatalogEntry;
}

const COLUMNS: Item = { key: 'columns', type: 'columns', family: 'layout', label: { da: 'Kolonner', en: 'Columns' } };

/** The last blocks this browser inserted, newest first (catalog keys, or "columns"). */
const RECENT_KEY = 'scompose.recentBlocks';
/** keys from earlier names (Scoob, SCOmposer), read while the new one is empty */
const OLD_RECENT_KEYS = ['scoob.recentBlocks', 'scomposer.recentBlocks'];
const RECENT_MAX = 6;
const readRecent = (): string[] => {
  try {
    const v = JSON.parse([RECENT_KEY, ...OLD_RECENT_KEYS].map((k) => localStorage.getItem(k)).find((v) => v != null) ?? '[]');
    return Array.isArray(v) ? v.filter((k) => typeof k === 'string') : [];
  } catch {
    return [];
  }
};
const remember = (key: string) => {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([key, ...readRecent().filter((k) => k !== key)].slice(0, RECENT_MAX)));
  } catch {
    /* private mode: no memory, no harm */
  }
};

/** Lower case without accents, so "Overskrift" matches "overskr" and "Æ" matches "ae". */
const fold = (s: string) =>
  s
    .toLowerCase()
    .replace(/æ/g, 'ae')
    .replace(/ø/g, 'o')
    .replace(/å/g, 'a')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

/** Every word of the query must be found in the block's name (either language) or its group's name. */
const matches = (item: Item, words: string[]) => {
  const hay = fold(`${item.label.da} ${item.label.en} ${familyLabels[item.family].da} ${familyLabels[item.family].en} ${item.type}`);
  return words.every((w) => hay.includes(w));
};

/**
 * Arrow keys over a grid of buttons: left and right go to the previous and next button, up and
 * down to the nearest button in the row above or below (by position, so it works for any number
 * of columns and across sections).
 */
function moveFocus(e: KeyboardEvent<HTMLElement>, container: HTMLElement | null, onTop?: () => void) {
  if (!container) return false;
  const items = [...container.querySelectorAll<HTMLButtonElement>('.insert-item')];
  const i = items.indexOf(document.activeElement as HTMLButtonElement);
  if (i < 0) return false;
  let next: HTMLButtonElement | undefined;
  if (e.key === 'ArrowRight') next = items[i + 1];
  else if (e.key === 'ArrowLeft') next = items[i - 1];
  else if (e.key === 'Home') next = items[0];
  else if (e.key === 'End') next = items[items.length - 1];
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const here = items[i].getBoundingClientRect();
    const down = e.key === 'ArrowDown';
    const rows = items.filter((b) => {
      const r = b.getBoundingClientRect();
      return down ? r.top > here.top + 4 : r.top < here.top - 4;
    });
    if (!rows.length) {
      if (!down && onTop) {
        e.preventDefault();
        onTop();
        return true;
      }
      return false;
    }
    const rowTop = down ? Math.min(...rows.map((b) => b.getBoundingClientRect().top)) : Math.max(...rows.map((b) => b.getBoundingClientRect().top));
    const row = rows.filter((b) => Math.abs(b.getBoundingClientRect().top - rowTop) < 4);
    next = row.reduce((best, b) => (Math.abs(b.getBoundingClientRect().left - here.left) < Math.abs(best.getBoundingClientRect().left - here.left) ? b : best));
  } else return false;
  if (!next) return false;
  e.preventDefault();
  next.focus();
  next.scrollIntoView({ block: 'nearest' });
  return true;
}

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
  /** inside a column: no nested columns, no continue gates and no scenarios */
  inColumn?: boolean;
}) {
  const { t, lang } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const resultsId = useId();
  const [tab, setTab] = useState<'blocks' | 'library'>('blocks');
  const [view, setView] = useState<'blocks' | 'columns'>('blocks');
  const [query, setQuery] = useState('');
  const [active, setActive] = useState<string>('');
  const [recentKeys] = useState(readRecent);

  // what may be inserted here: every catalog entry, with the column layouts behind one Columns entry
  const items = useMemo<Item[]>(() => {
    const blocks = blockCatalog
      .filter((e) => e.family !== 'layout' && !(inColumn && (e.type === 'continue' || e.type === 'scenario')))
      .map((e) => ({ key: e.key, type: e.type, family: e.family, label: e.label, entry: e }));
    return inColumn ? blocks : [COLUMNS, ...blocks];
  }, [inColumn]);
  const layouts = blockCatalog.filter((e) => e.family === 'layout');

  const words = fold(query).split(/\s+/).filter(Boolean);
  const results = words.length ? items.filter((it) => matches(it, words)) : [];
  const recent = recentKeys.map((k) => items.find((it) => it.key === k)).filter((it): it is Item => !!it);
  const groups = [
    ...(recent.length ? [{ id: 'recent', title: t.recentlyUsed, items: recent }] : []),
    ...ORDER.map((f) => ({ id: f, title: familyLabels[f][lang], items: items.filter((it) => it.family === f) })).filter((g) => g.items.length),
  ];

  useEffect(() => {
    searchRef.current?.focus();
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && onClose();
    const onClick = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onClose();
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [onClose]);

  // focus follows the view: the first layout when the layouts open, the search box when back
  useEffect(() => {
    if (view === 'columns') ref.current?.querySelector<HTMLButtonElement>('.insert-layouts .insert-item')?.focus();
    else searchRef.current?.focus();
  }, [view]);

  const pick = (item: Item) => {
    if (!item.entry) return setView('columns');
    remember(item.key);
    onPick(item.entry.create(contentLang));
  };
  const pickLayout = (entry: CatalogEntry) => {
    remember(COLUMNS.key);
    onPick(entry.create(contentLang));
  };

  const button = (item: Item, where: string) => (
    <button key={`${where}-${item.key}`} type="button" className="insert-item" onClick={() => pick(item)} aria-haspopup={item.entry ? undefined : 'true'}>
      <BlockIcon entry={item} />
      <span className="insert-item-label">{item.label[lang]}</span>
      {!item.entry && (
        <span className="insert-item-more" aria-hidden="true">
          ›
        </span>
      )}
    </button>
  );

  // the group whose heading is nearest the top of the list, for the rail
  const onScroll = () => {
    const list = listRef.current;
    if (!list) return;
    const top = list.getBoundingClientRect().top;
    let current = groups[0]?.id ?? '';
    for (const g of groups) {
      const el = list.querySelector<HTMLElement>(`[data-group="${g.id}"]`);
      if (el && el.getBoundingClientRect().top - top <= 24) current = g.id;
    }
    if (current !== active) setActive(current);
  };
  const jumpTo = (id: string) => {
    const list = listRef.current;
    const el = list?.querySelector<HTMLElement>(`[data-group="${id}"]`);
    if (!list || !el) return;
    list.scrollTo({ top: el.offsetTop - list.offsetTop, behavior: 'smooth' });
    setActive(id);
  };

  const onListKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (moveFocus(e, listRef.current, () => searchRef.current?.focus())) return;
    // typing while on a block goes to the search box
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && /\S/.test(e.key)) searchRef.current?.focus();
  };

  const onSearchKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      listRef.current?.querySelector<HTMLButtonElement>('.insert-item')?.focus();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (results[0]) pick(results[0]);
    } else if (e.key === 'Escape' && query) {
      // the first Escape clears the search, the next one closes the picker
      e.stopPropagation();
      setQuery('');
    }
  };

  return (
    <div className="insert-menu" ref={ref} role="dialog" aria-label={t.blocksTab}>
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
      ) : view === 'columns' ? (
        <div
          className="insert-layouts"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              setView('blocks');
              return;
            }
            moveFocus(e, e.currentTarget);
          }}
        >
          <div className="insert-layouts-head">
            <button type="button" className="btn btn-small btn-ghost" onClick={() => setView('blocks')}>
              ← {t.back}
            </button>
            <h3>{t.chooseLayout}</h3>
          </div>
          <div className="insert-grid">
            {layouts.map((e) => (
              <button key={e.key} type="button" className="insert-item" onClick={() => pickLayout(e)}>
                {e.layout && <LayoutIcon layout={e.layout} />}
                <span className="insert-item-label">{e.label[lang]}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="insert-search">
            <input
              ref={searchRef}
              type="search"
              className="input"
              value={query}
              placeholder={t.searchBlocks}
              aria-label={t.searchBlocks}
              aria-controls={resultsId}
              autoComplete="off"
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onSearchKey}
            />
          </div>
          <div className="insert-body">
            {!words.length && (
              <nav className="insert-rail" aria-label={t.blockGroups}>
                {groups.map((g) => (
                  <button key={g.id} type="button" className="insert-rail-btn" aria-current={(active || groups[0]?.id) === g.id ? 'true' : undefined} onClick={() => jumpTo(g.id)}>
                    {g.title}
                  </button>
                ))}
              </nav>
            )}
            <div className="insert-results" id={resultsId} ref={listRef} onScroll={onScroll} onKeyDown={onListKey}>
              {words.length ? (
                results.length ? (
                  <div className="insert-grid">{results.map((it) => button(it, 'r'))}</div>
                ) : (
                  <p className="insert-empty" role="status">
                    {fmt(t.noBlocksFound, { q: query.trim() })}
                  </p>
                )
              ) : (
                groups.map((g) => (
                  <section key={g.id} className="insert-family" data-group={g.id} aria-label={g.title}>
                    <h3>{g.title}</h3>
                    <div className="insert-grid">{g.items.map((it) => button(it, g.id))}</div>
                  </section>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
