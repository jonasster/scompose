import { useEffect, useMemo, useRef, useState } from 'react';
import type { Question, QuizLesson } from '@scomposer/schema';
import type { InteractionRecord } from '@scomposer/scorm';
import { Feedback, QuestionView } from './blocks/QuestionView';
import { usePlayerEnv } from './context';
import { IconArrowRight } from './Icons';
import { fmt } from './labels';
import { confetti, useCountUp } from './motion';
import { answerFeedback, gradeQuestion, isAnswered, questionsForAttempt, quizScore } from '@scomposer/schema';
import { interactionFor } from './interactions';

export interface QuizResult {
  best: number;
  attempts: number;
  passed: boolean;
}

export interface QuizViewProps {
  lesson: QuizLesson;
  accent: string;
  previous: QuizResult | undefined;
  onFinish: (scorePercent: number, passed: boolean) => void;
  onInteraction: (record: InteractionRecord) => void;
}

type Phase = { kind: 'intro' } | { kind: 'question'; index: number; submitted: boolean } | { kind: 'result'; score: number; passed: boolean };

function ScoreRing({ score, pass, passed }: { score: number; pass: number; passed: boolean }) {
  const shown = useCountUp(score);
  const r = 54;
  const c = 2 * Math.PI * r;
  return (
    <div className={`sb-ring${passed ? ' is-pass' : ' is-fail'}`}>
      <svg viewBox="0 0 128 128" aria-hidden="true">
        <circle className="sb-ring-track" cx="64" cy="64" r={r} />
        <circle className="sb-ring-value" cx="64" cy="64" r={r} strokeDasharray={c} strokeDashoffset={c * (1 - shown / 100)} />
        <circle
          className="sb-ring-pass"
          cx="64"
          cy="64"
          r={r}
          strokeDasharray={`3 ${c}`}
          style={{ transform: `rotate(${(pass / 100) * 360}deg)` }}
        />
      </svg>
      <span className="sb-ring-text">
        <strong>{Math.round(shown)}</strong>
        <span>%</span>
      </span>
    </div>
  );
}

export function QuizView({ lesson, accent, previous, onFinish, onInteraction }: QuizViewProps) {
  const { labels } = usePlayerEnv();
  const { quiz } = lesson;
  const [attemptKey, setAttemptKey] = useState(0);
  const questions = useMemo<Question[]>(
    () => questionsForAttempt(quiz.questions, { shuffle: quiz.shuffle, drawCount: quiz.drawCount ?? 0 }),
    // reshuffle on every new attempt
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [quiz.questions, quiz.shuffle, quiz.drawCount, attemptKey],
  );
  const attemptSize = quiz.drawCount > 0 ? Math.min(quiz.drawCount, quiz.questions.length) : quiz.questions.length;
  const [phase, setPhase] = useState<Phase>({ kind: 'intro' });
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const shownAt = useRef(Date.now());
  const headingRef = useRef<HTMLElement>(null);

  const attemptsUsed = previous?.attempts ?? 0;
  const attemptsLeft = quiz.attempts === 0 ? Infinity : quiz.attempts - attemptsUsed;
  const canStart = attemptsLeft > 0 && !previous?.passed;

  const focusTop = () => requestAnimationFrame(() => headingRef.current?.focus());

  useEffect(() => {
    if (phase.kind === 'result' && phase.passed) {
      const t = setTimeout(() => confetti(accent), 450);
      return () => clearTimeout(t);
    }
  }, [phase, accent]);

  const start = () => {
    setAttemptKey((k) => k + 1);
    setAnswers({});
    setPhase({ kind: 'question', index: 0, submitted: false });
    shownAt.current = Date.now();
    focusTop();
  };

  if (phase.kind === 'intro') {
    return (
      <div className="sb-container sb-quiz">
        <div className="sb-quiz-card sb-quiz-intro-card">
          <div className="sb-quiz-stats">
            <div>
              <span className="sb-eyebrow">{labels.questions}</span>
              <strong>{attemptSize}</strong>
            </div>
            <div>
              <span className="sb-eyebrow">{labels.passMark}</span>
              <strong>{quiz.passPercent} %</strong>
            </div>
            {quiz.attempts > 0 && (
              <div>
                <span className="sb-eyebrow">{labels.attempts}</span>
                <strong>{Math.max(0, attemptsLeft)}</strong>
              </div>
            )}
          </div>
          <p ref={headingRef as never} tabIndex={-1} className="sb-sr-only">
            {fmt(labels.quizIntro, { count: attemptSize, pass: quiz.passPercent })}
          </p>
          {previous && (
            <p className="sb-quiz-prev">
              {labels.yourScore}: <strong>{Math.round(previous.best)} %</strong>
              <span className={`sb-pill ${previous.passed ? 'is-correct' : 'is-wrong'}`}>{previous.passed ? labels.passed : labels.failed}</span>
            </p>
          )}
          {canStart ? (
            <button type="button" className="sb-btn sb-btn-lg" onClick={start}>
              {previous ? labels.retake : labels.startQuiz}
              <IconArrowRight className="sb-btn-arrow" />
            </button>
          ) : (
            !previous?.passed && <p>{labels.noAttemptsLeft}</p>
          )}
        </div>
      </div>
    );
  }

  if (phase.kind === 'result') {
    const left = quiz.attempts === 0 ? Infinity : quiz.attempts - attemptsUsed;
    return (
      <div className="sb-container sb-quiz">
        <div className="sb-quiz-card sb-quiz-result">
          <ScoreRing score={phase.score} pass={quiz.passPercent} passed={phase.passed} />
          <h2 ref={headingRef as never} tabIndex={-1} className="sb-h2">
            {phase.passed ? labels.greatJob : labels.failed}
          </h2>
          <p className="sb-hint" role="status">
            {labels.yourScore}: {Math.round(phase.score)} % · {labels.passMark}: {quiz.passPercent} %
          </p>
          {!phase.passed && left > 0 && (
            <button type="button" className="sb-btn" onClick={start}>
              {labels.retake}
            </button>
          )}
          {!phase.passed && left <= 0 && <p>{labels.noAttemptsLeft}</p>}
        </div>
      </div>
    );
  }

  const q = questions[phase.index];
  const picked = answers[q.id] ?? [];
  const grade = gradeQuestion(q, picked);
  const isCorrect = grade.correct;
  const partial = quiz.partialCredit ? grade.score : null;
  const isLast = phase.index + 1 >= questions.length;

  const submit = () => {
    const record: InteractionRecord = interactionFor(q, picked, `${lesson.id}_${q.id}`, Date.now() - shownAt.current, quiz.partialCredit);
    onInteraction(record);
    setPhase({ ...phase, submitted: true });
  };

  const next = () => {
    if (!isLast) {
      setPhase({ kind: 'question', index: phase.index + 1, submitted: false });
      shownAt.current = Date.now();
      focusTop();
      return;
    }
    const score = quizScore(questions, answers, quiz.partialCredit);
    const passed = score >= quiz.passPercent;
    onFinish(score, passed);
    setPhase({ kind: 'result', score, passed });
    focusTop();
  };

  const progress = (phase.index + (phase.submitted ? 1 : 0)) / questions.length;

  return (
    <div className="sb-container sb-quiz">
      <div className="sb-quiz-head">
        <p ref={headingRef as never} tabIndex={-1} className="sb-quiz-counter sb-detail">
          {fmt(labels.questionOf, { n: phase.index + 1, total: questions.length })}
        </p>
        <div className="sb-quiz-bar" aria-hidden="true">
          <span style={{ transform: `scaleX(${progress})` }} />
        </div>
      </div>
      <div className="sb-quiz-card sb-quiz-question" key={q.id + attemptKey}>
        <QuestionView
          question={q}
          picked={picked}
          onPick={(ids) => setAnswers((a) => ({ ...a, [q.id]: ids }))}
          submitted={phase.submitted}
          revealAnswers={quiz.revealAnswers}
          headingLevel={2}
        />
        {phase.submitted && quiz.revealAnswers && <Feedback correct={isCorrect} partial={partial} text={[isCorrect ? q.feedbackCorrect : q.feedbackIncorrect, ...answerFeedback(q, picked)]} />}
        <div className="sb-actions">
          {!phase.submitted ? (
            <button type="button" className="sb-btn" disabled={!isAnswered(q, picked)} onClick={submit}>
              {labels.submit}
            </button>
          ) : (
            <button type="button" className="sb-btn" onClick={next}>
              {isLast ? labels.seeResult : labels.next}
              <IconArrowRight className="sb-btn-arrow" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
