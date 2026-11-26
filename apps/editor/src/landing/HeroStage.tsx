import { useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import type { LandingCopy } from './copy';

gsap.registerPlugin(useGSAP, ScrollTrigger);

const RING = 2 * Math.PI * 40; // circumference of the progress ring (r = 40)
const SCORE = 92;
/** Where the little confetti blocks fly when the course is completed. */
const BITS = [
  { x: -46, y: -38, r: -40, c: 'var(--k-tomato)' },
  { x: -10, y: -58, r: 25, c: 'var(--k-sun)' },
  { x: 34, y: -46, r: 60, c: 'var(--k-cobalt)' },
  { x: 58, y: -8, r: -30, c: 'var(--k-mint)' },
  { x: -58, y: 6, r: 45, c: 'var(--k-sun)' },
  { x: 22, y: 30, r: -55, c: 'var(--k-tomato)' },
];
const DROP_TILT = [-14, 11, -8, 13, -6];

/**
 * The hero animation: blocks drop into a lesson, the lesson is packed into a .zip, the .zip flies
 * to the LMS, and the LMS reports the course completed. Without motion (prefers-reduced-motion)
 * the stage shows the finished state: a composed lesson and a completed course.
 */
export function HeroStage({ c }: { c: LandingCopy }) {
  const scope = useRef<HTMLDivElement>(null);
  const tl = useRef<gsap.core.Timeline | null>(null);
  const userPaused = useRef(false);
  const onScreen = useRef(true);
  const [animated, setAnimated] = useState(false);
  const [paused, setPaused] = useState(false);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        setAnimated(true);
        const count = scope.current!.querySelector<HTMLElement>('.ks-count')!;
        const counter = { v: SCORE };
        const show = () => (count.textContent = String(Math.round(counter.v)));
        const blocks = gsap.utils.toArray<HTMLElement>(scope.current!.querySelectorAll('.ks-blk'));

        const t = gsap.timeline({ repeat: -1, repeatDelay: 0.4, defaults: { ease: 'power2.out' } });
        t.set('.ks-lesson', { opacity: 1, scaleX: 1, scaleY: 1, rotation: 0 })
          .set(blocks, { opacity: 0, y: -170, scale: 1, rotation: (i) => DROP_TILT[i] })
          .set('.ks-zip', { opacity: 0, scale: 0, xPercent: 0, yPercent: 0, rotation: -20 })
          .set('.ks-bit', { opacity: 0, x: 0, y: 0, rotation: 0 });

        // 0. The LMS clears the last run and waits for a new package, while the next lesson starts.
        t.to('.ks-done', { opacity: 0, scale: 0.6, duration: 0.3 }, 0)
          .to('.ks-ring-fill', { strokeDashoffset: RING, duration: 0.6, ease: 'power2.inOut' }, 0)
          .to(counter, { v: 0, duration: 0.6, ease: 'power2.inOut', onUpdate: show }, 0)
          .to('.ks-wait', { opacity: 1, duration: 0.3 }, 0.3);

        // 1. Blocks drop in and settle with a wobble.
        t.to(blocks, { opacity: 1, y: 0, duration: 0.7, ease: 'back.out(1.6)', stagger: 0.24 }, 0.3).to(
          blocks,
          { rotation: 0, duration: 1.1, ease: 'elastic.out(1, 0.4)', stagger: 0.24 },
          0.3,
        );
        t.to('.ks-lesson', { scaleX: 1.03, scaleY: 0.97, duration: 0.12, yoyo: true, repeat: 1, ease: 'power1.inOut' }, '>-0.3');

        // 2. The lesson is squashed into a package.
        t.addLabel('pack', '+=0.8')
          .to(blocks, { scale: 0.4, opacity: 0, duration: 0.35, ease: 'power3.in', stagger: { each: 0.04, from: 'end' } }, 'pack')
          .to('.ks-lesson', { scaleX: 0.35, scaleY: 0.25, opacity: 0, rotation: -6, duration: 0.45, ease: 'power3.in' }, 'pack+=0.15')
          .to('.ks-zip', { opacity: 1, scale: 1, rotation: 0, duration: 0.6, ease: 'back.out(2.4)' }, 'pack+=0.5');

        // 3. The package flies to the LMS in an arc.
        t.addLabel('fly', '+=0.45')
          .to('.ks-zip', {
            keyframes: [
              { xPercent: 70, yPercent: -40, rotation: 14, duration: 0.45, ease: 'power2.out' },
              { xPercent: 150, yPercent: 168, rotation: -8, scale: 0.5, duration: 0.5, ease: 'power2.in' },
            ],
          }, 'fly')
          .to('.ks-zip', { opacity: 0, scale: 0.2, duration: 0.15 })
          .to('.ks-lms', { scale: 1.05, duration: 0.14, yoyo: true, repeat: 1, ease: 'power1.inOut' }, '<')
          .to('.ks-wait', { opacity: 0, duration: 0.2 }, '<');

        // 4. The LMS records progress and completion.
        t.to('.ks-ring-fill', { strokeDashoffset: RING * (1 - SCORE / 100), duration: 1.3 }, '>')
          .to(counter, { v: SCORE, duration: 1.3, onUpdate: show }, '<')
          .to('.ks-done', { opacity: 1, scale: 1, duration: 0.55, ease: 'back.out(3)' }, '-=0.35')
          .to(
            '.ks-bit',
            {
              keyframes: [
                { opacity: 1, duration: 0.01 },
                { x: (i: number) => BITS[i].x, y: (i: number) => BITS[i].y, rotation: (i: number) => BITS[i].r, duration: 0.6, ease: 'power3.out' },
                { opacity: 0, y: '+=14', duration: 0.35, ease: 'power1.in' },
              ],
            },
            '<',
          );

        // 5. A fresh, empty lesson pops back in while the LMS still shows the result; then the loop starts over.
        // It arrives tilted and settles upright with a soft spring. Rotation is in both ends on purpose:
        // without it the window keeps the tilt from the pack step and only snaps straight at the next loop.
        t.addLabel('return', '+=0.5')
          .fromTo('.ks-lesson', { opacity: 0, scaleX: 0.85, scaleY: 0.85 }, { opacity: 1, scaleX: 1, scaleY: 1, duration: 0.5, ease: 'back.out(2)' }, 'return')
          .fromTo('.ks-lesson', { rotation: -7 }, { rotation: 0, duration: 1.1, ease: 'elastic.out(1, 0.55)' }, 'return')
          .to({}, { duration: 1 });

        tl.current = t;
        // Only run while the stage is on screen.
        ScrollTrigger.create({
          trigger: scope.current,
          start: 'top bottom',
          end: 'bottom top',
          onToggle: (self) => {
            onScreen.current = self.isActive;
            if (!self.isActive) t.pause();
            else if (!userPaused.current) t.play();
          },
        });
        return () => {
          tl.current = null;
          setAnimated(false);
        };
      });
    },
    { scope },
  );

  const toggle = () => {
    const t = tl.current;
    if (!t) return;
    // The button follows what the person chose, not the automatic pause while the stage is off screen.
    userPaused.current = !userPaused.current;
    if (userPaused.current) t.pause();
    else if (onScreen.current) t.play();
    setPaused(userPaused.current);
  };

  const [heading, image, quiz, cards, scenario] = c.stage.blocks;
  return (
    <div className="ks" ref={scope}>
      <div className="ks-stage" role="img" aria-label={c.stage.label}>
        <div className="ks-lesson" aria-hidden="true">
          <div className="ks-bar">
            <span className="ks-dots" />
            <span className="ks-title">{c.stage.lesson}</span>
          </div>
          <div className="ks-grid">
            <div className="ks-blk ks-heading">
              <span className="ks-aa">Aa</span>
              <span className="ks-label">{heading}</span>
            </div>
            <div className="ks-blk ks-image">
              <svg viewBox="0 0 60 34" className="ks-glyph">
                <circle cx="44" cy="10" r="6" fill="#ffc93c" stroke="#14121f" strokeWidth="2" />
                <path d="M2 32 L20 12 L32 24 L40 17 L58 32 Z" fill="#14121f" />
              </svg>
              <span className="ks-label">{image}</span>
            </div>
            <div className="ks-blk ks-quiz">
              <svg viewBox="0 0 60 50" className="ks-glyph">
                {[6, 22, 38].map((y, i) => (
                  <g key={y}>
                    <circle cx="7" cy={y} r="5" fill={i === 1 ? '#14121f' : '#fff'} stroke="#14121f" strokeWidth="2" />
                    <rect x="17" y={y - 3} width={i === 1 ? 36 : 28} height="6" rx="3" fill="#14121f" opacity={i === 1 ? 1 : 0.35} />
                  </g>
                ))}
              </svg>
              <span className="ks-label">{quiz}</span>
            </div>
            <div className="ks-blk ks-cards">
              <svg viewBox="0 0 60 34" className="ks-glyph">
                <rect x="14" y="2" width="34" height="24" rx="4" fill="#fff" stroke="#14121f" strokeWidth="2" transform="rotate(8 31 14)" />
                <rect x="8" y="7" width="34" height="24" rx="4" fill="#ffc93c" stroke="#14121f" strokeWidth="2" />
              </svg>
              <span className="ks-label">{cards}</span>
            </div>
            <div className="ks-blk ks-scenario">
              <svg viewBox="0 0 120 34" className="ks-glyph">
                <path d="M18 17 C 44 17, 44 7, 70 7 M18 17 C 44 17, 44 27, 70 27 M82 7 L104 7" stroke="#14121f" strokeWidth="2" fill="none" />
                <circle cx="12" cy="17" r="7" fill="#fff" stroke="#14121f" strokeWidth="2" />
                <circle cx="76" cy="7" r="6" fill="#3ddbb0" stroke="#14121f" strokeWidth="2" />
                <circle cx="76" cy="27" r="6" fill="#ff5a36" stroke="#14121f" strokeWidth="2" />
                <circle cx="110" cy="7" r="6" fill="#fff" stroke="#14121f" strokeWidth="2" />
              </svg>
              <span className="ks-label">{scenario}</span>
            </div>
          </div>
        </div>

        <div className="ks-zip" aria-hidden="true">
          <span className="ks-zip-tape" />
          <span className="ks-zip-name" translate="no">
            .zip
          </span>
        </div>

        <div className="ks-lms" aria-hidden="true">
          <div className="ks-bar">
            <span className="ks-dots" />
            <span className="ks-title">{c.stage.lms}</span>
          </div>
          <div className="ks-lms-body">
            <div className="ks-ring">
              <svg viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="40" className="ks-ring-track" />
                <circle cx="50" cy="50" r="40" className="ks-ring-fill" strokeDasharray={RING} strokeDashoffset={RING * (1 - SCORE / 100)} />
              </svg>
              <span className="ks-ring-text">
                <span className="ks-count">{SCORE}</span>
                <small>%</small>
              </span>
            </div>
            <div className="ks-status">
              <span className="ks-wait">{c.stage.waiting}</span>
              <span className="ks-done">
                <svg viewBox="0 0 16 16" width="16" height="16">
                  <path d="M3 8.5 L6.5 12 L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {c.stage.completed}
              </span>
              {BITS.map((b, i) => (
                <span key={i} className="ks-bit" style={{ background: b.c }} />
              ))}
            </div>
          </div>
        </div>
      </div>
      {animated && (
        <button type="button" className="ks-toggle" onClick={toggle} aria-pressed={paused} aria-label={paused ? c.stage.play : c.stage.pause} title={paused ? c.stage.play : c.stage.pause}>
          {paused ? (
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
              <path d="M4 2.5 L13 8 L4 13.5 Z" fill="currentColor" />
            </svg>
          ) : (
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
              <rect x="3" y="2.5" width="3.5" height="11" rx="1" fill="currentColor" />
              <rect x="9.5" y="2.5" width="3.5" height="11" rx="1" fill="currentColor" />
            </svg>
          )}
        </button>
      )}
    </div>
  );
}
