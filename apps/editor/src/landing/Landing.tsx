import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { api, type User } from '../api';
import { useI18n } from '../i18n';
import { landingCopy, PRODUCT } from './copy';
import { HeroStage } from './HeroStage';
import { MoodleSim } from './MoodleSim';
import { Logo, LogoMark } from './Logo';
import './brand.css';
import './landing.css';

gsap.registerPlugin(useGSAP, ScrollTrigger);

/** Screenshots live in public/landing; their CSS size is half the image size (captured at 2x). */
const shots = {
  editor: { src: '/landing/editor.webp', w: 1440, h: 900 },
  scenario: { src: '/landing/scenario.webp', w: 1440, h: 900 },
  mobile: { src: '/landing/preview-mobile.webp', w: 390, h: 815 },
  export: { src: '/landing/export.webp', w: 508, h: 401 },
};

const skip = { da: 'Gå til indhold', en: 'Skip to content' };
const showcaseTags = { da: ['Indhold', 'Lektionen', 'Indstillinger'], en: ['Outline', 'Lesson', 'Settings'] };
const GROUP_COLORS = ['sun', 'mint', 'cobalt', 'tomato'] as const;
const FEATURE_COLORS = ['tomato', 'sun', 'mint', 'cobalt'] as const;

/** A real SCORM 1.2 session, in the order the player makes the calls. */
const API_LOG: [string, string][] = [
  ['LMSInitialize("")', '"true"'],
  ['LMSGetValue("cmi.core.lesson_status")', '"not attempted"'],
  ['LMSSetValue("cmi.core.lesson_status", "incomplete")', '"true"'],
  ['LMSGetValue("cmi.suspend_data")', '""'],
  ['LMSSetValue("cmi.core.lesson_location", "lesson-3")', '"true"'],
  ['LMSSetValue("cmi.suspend_data", "N4IgLgpg…")', '"true"'],
  ['LMSSetValue("cmi.interactions.0.result", "correct")', '"true"'],
  ['LMSSetValue("cmi.core.score.raw", "92")', '"true"'],
  ['LMSSetValue("cmi.core.lesson_status", "passed")', '"true"'],
  ['LMSCommit("")', '"true"'],
  ['LMSFinish("")', '"true"'],
];

function packageTree(zip: string) {
  return [zip, '├── imsmanifest.xml', '├── index.html', '├── course.js', '├── assets/', '│   ├── player.js', '│   ├── player.css', '│   ├── fonts.css', '│   └── fonts/', '└── media/'];
}

/** A stagger that offsets only the first six items; the rest land with the sixth, so a long batch never trails. */
const firstSix = (each: number) => (i: number) => Math.min(i, 5) * each;

/** Splits a headline into words so each can drop in like a block. Spaces stay real text for screen readers. */
function Words({ text }: { text: string }) {
  const words = text.split(' ');
  return (
    <>
      {words.map((w, i) => (
        <span key={i}>
          <span className="k-word">{w}</span>
          {i < words.length - 1 ? ' ' : ''}
        </span>
      ))}
    </>
  );
}

/** The public front page: what the tool is, what it does, and how to run your own. */
export function Landing({ user }: { user: User | null }) {
  const { t, lang, setLang } = useI18n();
  const c = landingCopy[lang];
  const root = useRef<HTMLDivElement>(null);
  const logTl = useRef<gsap.core.Timeline | null>(null);
  const [motion, setMotion] = useState(false);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [hubUrl, setHubUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api
      .site()
      .then((s) => {
        setSourceUrl(s.sourceUrl);
        setHubUrl(s.hubUrl ?? null);
      })
      .catch(() => setSourceUrl(null));
  }, []);

  useEffect(() => {
    document.title = c.pageTitle;
    document.documentElement.lang = lang;
    return () => {
      document.title = PRODUCT;
    };
  }, [c.pageTitle, lang]);

  // Layout shifts when the GitHub links or the language change; let ScrollTrigger re-measure.
  useEffect(() => {
    ScrollTrigger.refresh();
  }, [sourceUrl, lang]);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add({ motion: '(prefers-reduced-motion: no-preference)', wide: '(min-width: 900px)' }, (ctx) => {
        const { motion: canMove, wide } = ctx.conditions as { motion: boolean; wide: boolean };
        setMotion(canMove);
        if (!canMove) return;
        const q = gsap.utils.selector(root);

        // Load: the headline's words drop in like blocks, then the rest settles.
        gsap
          .timeline({ defaults: { ease: 'back.out(1.7)' } })
          .from(q('.k-hero-title .k-word'), { yPercent: 110, rotation: () => gsap.utils.random(-12, 12), opacity: 0, duration: 0.7, stagger: 0.07 })
          .from(q('.k-hero-copy > :not(h1)'), { y: 18, opacity: 0, duration: 0.6, ease: 'power3.out', stagger: 0.08 }, '-=0.35');

        // The editor screenshot straightens out as it scrolls into place.
        gsap.fromTo(
          q('.k-show-frame'),
          { rotation: -4, y: 90, scale: 0.92 },
          { rotation: 0, y: 0, scale: 1, ease: 'none', scrollTrigger: { trigger: q('.k-show')[0], start: 'top bottom', end: 'center 65%', scrub: 0.8 } },
        );
        gsap.from(q('.k-tag'), {
          scale: 0.5,
          opacity: 0,
          rotation: () => gsap.utils.random(-20, 20),
          duration: 0.5,
          ease: 'back.out(2.5)',
          stagger: 0.12,
          scrollTrigger: { trigger: q('.k-show-frame')[0], start: 'center 75%', once: true },
        });

        // Block names drop into place, group by group.
        gsap.set(q('.k-chip'), { opacity: 0, y: -46, rotation: () => gsap.utils.random(-18, 18) });
        ScrollTrigger.batch(q('.k-chip'), {
          start: 'top 92%',
          once: true,
          onEnter: (els) => gsap.to(els, { opacity: 1, y: 0, rotation: 0, duration: 0.6, ease: 'back.out(2)', stagger: firstSix(0.04), overwrite: true }),
        });

        // Feature icons pop when their row arrives.
        ScrollTrigger.batch(q('.k-feature-icon'), {
          start: 'top 90%',
          once: true,
          onEnter: (els) => gsap.from(els, { scale: 0.4, opacity: 0, rotation: -30, duration: 0.5, ease: 'back.out(2.6)', stagger: 0.08 }),
        });

        // How it works: on wide screens, a block travels along the track and turns into a package, then a tick.
        if (wide) {
          const steps = q('.k-steps li');
          const track = q('.k-track')[0];
          const travel = () => {
            const gap = parseFloat(getComputedStyle(q('.k-steps')[0]).columnGap) || 0;
            const col = (track.offsetWidth - 3 * gap) / 4;
            return 3 * (col + gap);
          };
          gsap.set(steps.slice(1), { opacity: 0.25 });
          const story = gsap.timeline({
            defaults: { ease: 'none' },
            scrollTrigger: { trigger: q('.k-how-story')[0], start: 'top 75%', end: 'bottom 55%', scrub: 0.6, invalidateOnRefresh: true },
          });
          story
            .to(q('.k-token'), { x: travel, duration: 3 }, 0)
            .fromTo(q('.k-track-fill'), { scaleX: 0 }, { scaleX: () => (travel() + 9) / track.offsetWidth, duration: 3 }, 0)
            .to(q('.k-token-face'), { rotation: 360, duration: 3 }, 0);
          steps.slice(1).forEach((s, i) => story.to(s, { opacity: 1, duration: 0.25 }, i + 0.75));
          story
            .to(q('.k-face-block'), { opacity: 0, scale: 0.4, duration: 0.2 }, 1.8)
            .fromTo(q('.k-face-zip'), { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.2 }, 1.85)
            .to(q('.k-face-zip'), { opacity: 0, scale: 0.4, duration: 0.2 }, 2.75)
            .fromTo(q('.k-face-done'), { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.2 }, 2.8);
        } else {
          ScrollTrigger.batch(q('.k-steps li'), {
            start: 'top 88%',
            once: true,
            onEnter: (els) => gsap.from(els, { y: 30, opacity: 0, duration: 0.6, ease: 'power3.out', stagger: 0.1 }),
          });
        }

        // The Moodle simulator: its three cards drop in like blocks, then the setup steps follow.
        gsap.from(q('.km-card'), {
          y: -50,
          opacity: 0,
          rotation: () => gsap.utils.random(-6, 6),
          duration: 0.7,
          ease: 'back.out(1.8)',
          stagger: 0.14,
          scrollTrigger: { trigger: q('.km-sim')[0], start: 'top 80%', once: true },
        });
        gsap.from(q('.km-setup-list li'), {
          y: 24,
          opacity: 0,
          duration: 0.5,
          ease: 'power3.out',
          stagger: 0.08,
          scrollTrigger: { trigger: q('.km-setup')[0], start: 'top 85%', once: true },
        });

        // The package contents unfold line by line.
        gsap.from(q('.k-tree-line'), {
          x: -14,
          opacity: 0,
          duration: 0.35,
          ease: 'power2.out',
          stagger: 0.06,
          scrollTrigger: { trigger: q('.k-tree')[0], start: 'top 80%', once: true },
        });

        // The LMS log types itself out once, and on request.
        const lines = q('.k-log-line');
        gsap.set(lines, { opacity: 0 });
        logTl.current = gsap
          .timeline({ paused: true })
          .set(lines, { opacity: 0 })
          .to(lines, { opacity: 1, duration: 0.01, stagger: 0.32 })
          .from(lines, { x: -10, duration: 0.3, ease: 'power2.out', stagger: 0.32 }, 0);
        ScrollTrigger.create({ trigger: q('.k-log')[0], start: 'top 75%', once: true, onEnter: () => logTl.current?.play(0) });

        // Self-hosting commands appear one by one.
        gsap.from(q('.k-cmd'), {
          opacity: 0,
          x: -10,
          duration: 0.3,
          stagger: 0.14,
          ease: 'power2.out',
          scrollTrigger: { trigger: q('.k-code')[0], start: 'top 80%', once: true },
        });

        return () => {
          logTl.current = null;
          setMotion(false);
        };
      });
    },
    { scope: root },
  );

  const appLink = user ? (
    <Link to="/" className="k-btn">
      {c.openApp}
    </Link>
  ) : (
    <Link to="/login" className="k-btn">
      {c.signIn}
    </Link>
  );
  const sourceLink = (light = true) =>
    sourceUrl && (
      <a href={sourceUrl} className={`k-btn ${light ? 'k-btn-light' : 'k-btn-sun'}`} rel="noopener">
        <GitHubIcon />
        {c.source}
      </a>
    );
  const commands = [
    `git clone ${sourceUrl ?? c.selfHost.placeholderRepo} ${c.selfHost.folder}`,
    `cd ${c.selfHost.folder}`,
    'pnpm install',
    'cp apps/server/.env.example apps/server/.env',
    'pnpm build',
    'pnpm start',
  ];
  const copyCommands = async () => {
    try {
      await navigator.clipboard.writeText(commands.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  const tags = showcaseTags[lang];

  return (
    <div className="k lp" ref={root}>
      <a className="k-skip" href="#main">
        {skip[lang]}
      </a>
      <header className="k-top">
        <Logo />
        <nav className="k-nav" aria-label={c.nav.main}>
          <a href="#blocks">{c.nav.blocks}</a>
          <a href="#features">{c.nav.features}</a>
          <a href="#how">{c.nav.how}</a>
          <a href="#moodle">{c.nav.moodle}</a>
          <a href="#self-host">{c.nav.selfHost}</a>
        </nav>
        <div className="k-top-actions">
          <button type="button" className="k-text-btn" onClick={() => setLang(lang === 'da' ? 'en' : 'da')} lang={lang === 'da' ? 'en' : 'da'}>
            {t.uiLanguage}
          </button>
          <Link to={user ? '/' : '/login'} className="k-btn k-btn-light k-btn-small">
            {user ? c.openApp : c.signIn}
          </Link>
        </div>
      </header>

      <main id="main" tabIndex={-1}>
        <section className="k-hero" aria-labelledby="k-title">
          <div className="k-wrap k-hero-grid">
            <div className="k-hero-copy">
              <h1 id="k-title" className="k-hero-title">
                <span className="k-line">
                  <Words text={c.hero.title[0]} />
                </span>{' '}
                <span className="k-line k-line-2">
                  <Words text={c.hero.title[1]} />
                </span>
              </h1>
              <p className="k-lead">{c.hero.lead}</p>
              <div className="k-actions">
                {appLink}
                {sourceLink()}
              </div>
              <p className="k-note">{c.hero.note}</p>
            </div>
            <HeroStage c={c} />
          </div>
        </section>

        <section className="k-show" aria-labelledby="k-show-title">
          <div className="k-wrap">
            <div className="k-head k-head-center">
              <h2 id="k-show-title">{c.showcase.title}</h2>
              <p>{c.showcase.text}</p>
            </div>
          </div>
          <div className="k-wrap-wide">
            <figure className="k-show-frame">
              <img src={shots.editor.src} width={shots.editor.w} height={shots.editor.h} alt={c.showcase.shotAlt} loading="lazy" />
              <span className="k-tag k-tag-1" aria-hidden="true">
                {tags[0]}
              </span>
              <span className="k-tag k-tag-2" aria-hidden="true">
                {tags[1]}
              </span>
              <span className="k-tag k-tag-3" aria-hidden="true">
                {tags[2]}
              </span>
            </figure>
          </div>
        </section>

        <section id="blocks" className="k-section k-blocks" aria-labelledby="k-blocks-title">
          <div className="k-wrap">
            <div className="k-head">
              <h2 id="k-blocks-title">{c.blocks.title}</h2>
              <p>{c.blocks.intro}</p>
            </div>
            <div className="k-index">
              {c.blocks.groups.map((g, gi) => (
                <div className="k-group" key={g.name}>
                  <h3>
                    <span className={`k-swatch k-c-${GROUP_COLORS[gi]}`} aria-hidden="true" />
                    {g.name}
                  </h3>
                  <ul className="k-chips">
                    {g.blocks.map((b) => (
                      <li key={b} className={`k-chip k-c-${GROUP_COLORS[gi]}`}>
                        {b}
                      </li>
                    ))}
                  </ul>
                  {g.note && <p className="k-group-note">{g.note}</p>}
                </div>
              ))}
            </div>
            <figure className="k-figure k-figure-dark">
              <img src={shots.scenario.src} width={shots.scenario.w} height={shots.scenario.h} alt={c.blocks.scenarioAlt} loading="lazy" />
              <figcaption>{c.blocks.scenarioCaption}</figcaption>
            </figure>
          </div>
        </section>

        <section id="features" className="k-section" aria-labelledby="k-features-title">
          <div className="k-wrap k-features">
            <div className="k-head">
              <h2 id="k-features-title">{c.features.title}</h2>
              <p>{c.features.intro}</p>
            </div>
            <figure className="k-phone">
              <img src={shots.mobile.src} width={shots.mobile.w} height={shots.mobile.h} alt={c.features.mobileAlt} loading="lazy" />
              <figcaption>{c.features.mobileCaption}</figcaption>
            </figure>
            <dl className="k-feature-list">
              {c.features.items.map((f, i) => (
                <div key={f.title} className="k-feature">
                  <dt>
                    <span className={`k-feature-icon k-c-${FEATURE_COLORS[i % 4]}`} aria-hidden="true" />
                    {f.title}
                  </dt>
                  <dd>{f.text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="how" className="k-section k-how" aria-labelledby="k-how-title">
          <div className="k-wrap">
            <div className="k-head">
              <h2 id="k-how-title">{c.how.title}</h2>
            </div>
            <div className="k-how-story">
              <div className="k-track" aria-hidden="true">
                <span className="k-track-line" />
                <span className="k-track-fill" />
                {[0, 1, 2, 3].map((i) => (
                  <span key={i} className="k-station" style={{ left: `calc(${i} * (100% - 3 * var(--k-step-gap)) / 4 + ${i} * var(--k-step-gap))` }} />
                ))}
                <span className="k-token">
                  <span className="k-token-face">
                    <span className="k-face k-face-block" />
                    <span className="k-face k-face-zip" />
                    <span className="k-face k-face-done">
                      <svg viewBox="0 0 16 16" width="18" height="18">
                        <path d="M3 8.5 L6.5 12 L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </span>
                  </span>
                </span>
              </div>
              <ol className="k-steps">
                {c.how.steps.map((s) => (
                  <li key={s.title}>
                    <h3>{s.title}</h3>
                    <p>{s.text}</p>
                  </li>
                ))}
              </ol>
            </div>
            <div className="k-package">
              <figure className="k-figure k-export">
                <img src={shots.export.src} width={shots.export.w} height={shots.export.h} alt={c.how.exportAlt} loading="lazy" />
              </figure>
              <figure className="k-tree">
                <pre translate="no" tabIndex={0}>
                  {packageTree(c.how.zipName).map((line, i) => (
                    <span key={line} className={`k-tree-line${i === 0 ? ' k-tree-zip' : ''}`}>
                      {line}
                      {'\n'}
                    </span>
                  ))}
                </pre>
                <figcaption>{c.how.packageCaption}</figcaption>
              </figure>
            </div>
          </div>
        </section>

        <section id="moodle" className="k-section k-moodle" aria-labelledby="k-moodle-title">
          <div className="k-wrap">
            <div className="k-head">
              <p className="km-eyebrow">
                <span className="km-eyebrow-dot" aria-hidden="true" />
                {c.moodle.eyebrow}
              </p>
              <h2 id="k-moodle-title">{c.moodle.title}</h2>
              <p>{c.moodle.intro}</p>
            </div>
            <MoodleSim c={c.moodle} />
            <div className="km-setup">
              <h3>{c.moodle.setupTitle}</h3>
              <ol className="km-setup-list">
                {c.moodle.setup.map((s) => (
                  <li key={s.title}>
                    <h4>{s.title}</h4>
                    <p>{s.text}</p>
                  </li>
                ))}
              </ol>
              <p className="km-setup-note">{c.moodle.setupNote}</p>
            </div>
          </div>
        </section>

        <section id="tracking" className="k-section" aria-labelledby="k-tracking-title">
          <div className="k-wrap">
            <div className="k-head">
              <h2 id="k-tracking-title">{c.tracking.title}</h2>
              <p>{c.tracking.intro}</p>
            </div>
            <figure className="k-log">
              <figcaption>
                <span className="k-log-dots" aria-hidden="true" />
                <span>{c.tracking.logTitle}</span>
                {motion && (
                  <button type="button" className="k-text-btn k-log-replay" onClick={() => logTl.current?.play(0)}>
                    {c.tracking.replay}
                  </button>
                )}
              </figcaption>
              <pre translate="no" tabIndex={0}>
                {API_LOG.map(([call, ret]) => (
                  <span key={call} className="k-log-line">
                    <span className="k-log-call">{call}</span> <span className="k-log-ret">→ {ret}</span>
                    {'\n'}
                  </span>
                ))}
                <span className="k-cursor" aria-hidden="true" />
              </pre>
            </figure>
            <div className="k-table-wrap" role="region" aria-labelledby="k-tracking-title" tabIndex={0}>
              <table className="k-table">
                <thead>
                  <tr>
                    <th scope="col">{c.tracking.colWhat}</th>
                    <th scope="col">{c.tracking.col12}</th>
                    <th scope="col">{c.tracking.col2004}</th>
                  </tr>
                </thead>
                <tbody>
                  {c.tracking.rows.map((r) => (
                    <tr key={r.what}>
                      <th scope="row">
                        <span className="k-track-what">{r.what}</span>
                        <span className="k-track-how">{r.how}</span>
                      </th>
                      <td>
                        {r.v12.map((f) => (
                          <code key={f} translate="no">
                            {f}
                          </code>
                        ))}
                      </td>
                      <td>
                        {r.v2004.map((f) => (
                          <code key={f} translate="no">
                            {f}
                          </code>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="k-small">{c.tracking.note}</p>
          </div>
        </section>

        <section id="self-host" className="k-section k-host" aria-labelledby="k-host-title">
          <div className="k-wrap k-host-grid">
            <div>
              <h2 id="k-host-title">{c.selfHost.title}</h2>
              {c.selfHost.paras.map((p) => (
                <p key={p}>{p}</p>
              ))}
              <p>{c.selfHost.runs}</p>
              {sourceUrl && <div className="k-actions">{sourceLink(false)}</div>}
            </div>
            <figure className="k-code">
              <figcaption>
                <span>{c.selfHost.codeLabel}</span>
                <button type="button" className="k-copy" onClick={copyCommands}>
                  {copied ? c.selfHost.copied : c.selfHost.copy}
                </button>
                <span className="k-sr" aria-live="polite">
                  {copied ? c.selfHost.copied : ''}
                </span>
              </figcaption>
              <pre translate="no" tabIndex={0}>
                <code>
                  {commands.map((cmd) => (
                    <span key={cmd} className="k-cmd">
                      <span className="k-prompt" aria-hidden="true">
                        ${' '}
                      </span>
                      {cmd}
                      {'\n'}
                    </span>
                  ))}
                </code>
              </pre>
            </figure>
          </div>
        </section>
      </main>

      <footer className="k-foot">
        <div className="k-wrap">
          <div className="k-foot-mark" translate="no" aria-hidden="true">
            <LogoMark size={56} />
            <span>{PRODUCT}</span>
          </div>
          <div className="k-foot-row">
            <p>{c.footer.origin}</p>
            <div className="k-foot-links">
              {user ? <Link to="/">{c.openApp}</Link> : <Link to="/login">{c.signIn}</Link>}
              {sourceUrl && (
                <a href={sourceUrl} rel="noopener">
                  GitHub
                </a>
              )}
              {hubUrl && <a href={hubUrl}>{t.partOfToodls}</a>}
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

function GitHubIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"
      />
    </svg>
  );
}
