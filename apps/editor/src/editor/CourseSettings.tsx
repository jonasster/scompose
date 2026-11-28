import { useEffect, useState } from 'react';
import { DEFAULT_BRAND_LOCK, themeProblems, type BrandLock, type Course } from '@scomposer/schema';
import { api } from '../api';
import { useBrand } from '../brand';
import { useI18n } from '../i18n';
import { Modal } from '../Modal';
import { Segmented, Stepper, TextArea, TextInput, VariantTiles } from './fields';
import { shapeArt } from './variantArt';
import { AccentPicker } from './AccentPicker';
import { FontPicker } from './FontPicker';
import { StylePicker } from './StylePicker';
import { MediaField } from './MediaField';

export type SettingsTab = 'general' | 'design' | 'tracking' | 'sharing';
type Tab = SettingsTab;

interface Props {
  course: Course;
  update: (fn: (c: Course) => void, key?: string) => void;
  isOwner: boolean;
  onClose: () => void;
  /** the tab it opens on (the Course menu has one item per tab) */
  initialTab?: SettingsTab;
}

export function CourseSettings({ course, update, isOwner, onClose, initialTab = 'general' }: Props) {
  const { t } = useI18n();
  const [lock, setLock] = useState<BrandLock>(DEFAULT_BRAND_LOCK);
  useEffect(() => {
    void api.brandLock().then(setLock).catch(() => undefined);
  }, []);
  const brand = useBrand();
  const brandIssues = themeProblems(course.theme, lock, brand);
  const [tab, setTab] = useState<Tab>(initialTab);
  const tabs: [Tab, string][] = [
    ['general', t.general],
    ['design', t.design],
    ['tracking', t.tracking],
    ['sharing', t.sharing],
  ];

  return (
    <Modal title={t.courseSettings} onClose={onClose} wide>
      <div className="tabs-nav" role="tablist">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className="tab-btn" onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="settings-panel">
        {tab === 'general' && (
          <>
            <TextInput label={t.courseTitle} value={course.title} onChange={(v) => update((c) => void (c.title = v), 'title')} />
            <TextArea label={t.description} value={course.description} onChange={(v) => update((c) => void (c.description = v), 'desc')} />
            <TextInput label={t.author} value={course.author} onChange={(v) => update((c) => void (c.author = v), 'author')} />
            <Segmented
              label={t.courseLanguage}
              value={course.language}
              onChange={(v) => update((c) => void (c.language = v))}
              options={[
                ['da', 'Dansk'],
                ['en', 'English'],
              ]}
            />
          </>
        )}
        {tab === 'design' && (
          <>
            {brandIssues.length > 0 && <p className="brand-warning" role="status">{t.brandOutside}</p>}
            <StylePicker lock={lock} theme={course.theme} onChange={(next) => update((c) => void (c.theme = next))} />
            {(course.theme.style ?? 'campus') === 'campus' && (
              <>
                <AccentPicker lock={lock} value={course.theme.accent} onChange={(hex, key) => update((c) => void (c.theme.accent = hex), key)} />
                <FontPicker locked={lock.locked} value={course.theme.fonts} accent={course.theme.accent} onChange={(v) => update((c) => void (c.theme.fonts = v))} />
              </>
            )}
            <VariantTiles
              label={t.shape}
              value={course.theme.shape}
              onChange={(v) => update((c) => void (c.theme.shape = v))}
              options={[
                { value: 'soft', label: t.shapeSoft, art: shapeArt.soft },
                { value: 'round', label: t.shapeRound, art: shapeArt.round },
                { value: 'sharp', label: t.shapeSharp, art: shapeArt.sharp },
              ]}
            />
            <MediaField courseId={course.id} kind="image" accept="image/*" label={t.coverImage} value={course.theme.coverImage} onChange={(v) => update((c) => void (c.theme.coverImage = v))} />
          </>
        )}
        {tab === 'tracking' && (
          <>
            {/* short names on the segments; the chosen one's full sentence below */}
            <Segmented
              label={t.navigation}
              value={course.settings.navigation}
              help={course.settings.navigation === 'free' ? t.navFree : t.navRestricted}
              onChange={(v) => update((c) => void (c.settings.navigation = v))}
              options={[
                ['free', t.navFreeShort],
                ['restricted', t.navOrderShort],
              ]}
            />
            <Segmented
              label={t.completion}
              value={course.settings.completion.mode}
              help={`${t.completion.replace(/\s*…$/, '')} ${{ lessons: t.compLessons, quiz: t.compQuiz, both: t.compBoth }[course.settings.completion.mode]}.`}
              onChange={(v) => update((c) => void (c.settings.completion.mode = v))}
              options={[
                ['lessons', t.compLessonsShort],
                ['quiz', t.compQuizShort],
                ['both', t.compBothShort],
              ]}
            />
            {course.settings.completion.mode !== 'quiz' && (
              <Stepper
                label={t.lessonPercent}
                unit="%"
                step={5}
                value={course.settings.completion.lessonPercent}
                onChange={(v) => update((c) => void (c.settings.completion.lessonPercent = v), 'lp')}
              />
            )}
            <Segmented
              label={t.scormDefault}
              value={course.settings.scormVersion}
              onChange={(v) => update((c) => void (c.settings.scormVersion = v))}
              options={[
                ['1.2', 'SCORM 1.2'],
                ['2004', 'SCORM 2004 (4th ed.)'],
              ]}
            />
          </>
        )}
        {tab === 'sharing' && <Sharing courseId={course.id} isOwner={isOwner} />}
      </div>
    </Modal>
  );
}

function Sharing({ courseId, isOwner }: { courseId: string; isOwner: boolean }) {
  const { t } = useI18n();
  const [members, setMembers] = useState<{ userId: string; role: 'editor' | 'viewer'; name: string; email: string }[]>([]);
  const [directory, setDirectory] = useState<{ id: string; name: string; email: string }[]>([]);
  const [pick, setPick] = useState('');
  const [role, setRole] = useState<'editor' | 'viewer'>('editor');
  const [error, setError] = useState<string | null>(null);

  const load = () => api.members(courseId).then((r) => setMembers(r.members));
  useEffect(() => {
    void load();
    void api.directory().then((r) => setDirectory(r.users));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId]);

  const add = async () => {
    if (!pick) return;
    setError(null);
    try {
      await api.addMember(courseId, pick, role);
      setPick('');
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div>
      <h3 className="panel-title">{t.members}</h3>
      <ul className="member-list">
        {members.length === 0 && <li className="muted">—</li>}
        {members.map((m) => (
          <li key={m.userId}>
            <span>
              {m.name} <span className="muted">{m.email}</span>
            </span>
            {isOwner ? (
              // the owner changes a role in place (adding again updates it)
              <Segmented
                hideLabel
                label={`${t.role}: ${m.name}`}
                value={m.role}
                onChange={(v) => void api.addMember(courseId, m.userId, v).then(load)}
                options={[
                  ['editor', t.canEdit],
                  ['viewer', t.canView],
                ]}
              />
            ) : (
              <span className="badge">{m.role === 'editor' ? t.canEdit : t.canView}</span>
            )}
            {isOwner && (
              <button type="button" className="btn btn-small btn-ghost" onClick={() => api.removeMember(courseId, m.userId).then(load)}>
                {t.remove}
              </button>
            )}
          </li>
        ))}
      </ul>
      {isOwner && (
        <div className="row share-row">
          <select className="input" value={pick} onChange={(e) => setPick(e.target.value)} aria-label={t.addMember}>
            <option value="">{t.addMember} …</option>
            {directory
              .filter((u) => !members.some((m) => m.userId === u.id))
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.email})
                </option>
              ))}
          </select>
          <Segmented
            hideLabel
            label={t.role}
            value={role}
            onChange={setRole}
            options={[
              ['editor', t.canEdit],
              ['viewer', t.canView],
            ]}
          />
          <button type="button" className="btn btn-small" disabled={!pick} onClick={add}>
            {t.addMember}
          </button>
        </div>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
