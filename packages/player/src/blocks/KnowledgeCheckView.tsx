import { useState } from 'react';
import type { BlockOf } from '@scomposer/schema';
import { usePlayerEnv } from '../context';
import { answerFeedback, gradeQuestion, isAnswered } from '@scomposer/schema';
import { Feedback, QuestionView } from './QuestionView';

export function KnowledgeCheckView({ block, onComplete }: { block: BlockOf<'knowledge-check'>; onComplete: () => void }) {
  const { labels } = usePlayerEnv();
  const q = block.question;
  const [picked, setPicked] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const correct = gradeQuestion(q, picked).correct;

  return (
    <div className={`sb-kc${submitted ? (correct ? ' was-correct' : ' was-wrong') : ''}`} key={attempt}>
      <p className="sb-eyebrow">{labels.knowledgeCheck}</p>
      <QuestionView question={q} picked={picked} onPick={setPicked} submitted={submitted} revealAnswers />
      {submitted && <Feedback correct={correct} text={[correct ? q.feedbackCorrect : q.feedbackIncorrect, ...answerFeedback(q, picked)]} />}
      <div className="sb-actions">
        {!submitted ? (
          <button
            type="button"
            className="sb-btn"
            disabled={!isAnswered(q, picked)}
            onClick={() => {
              setSubmitted(true);
              onComplete();
            }}
          >
            {labels.submit}
          </button>
        ) : (
          <button
            type="button"
            className="sb-btn sb-btn-ghost"
            onClick={() => {
              setSubmitted(false);
              setPicked([]);
              setAttempt((a) => a + 1);
            }}
          >
            {labels.tryAgain}
          </button>
        )}
      </div>
    </div>
  );
}
