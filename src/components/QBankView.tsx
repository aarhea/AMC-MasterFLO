import { useEffect, useMemo, useState } from 'react';
import { MCQ_QUESTIONS } from '../data/questions';
import type { AccountProgress, OptionLetter, RouteId, SrsRating } from '../types';

interface QBankViewProps {
  account: AccountProgress;
  trackFilter: string | null;
  sessionTitle: string;
  onClearTrackFilter: () => void;
  onNavigate: (route: RouteId) => void;
  onAnswerQuestion: (
    questionId: string,
    trackId: string,
    specialty: string,
    selected: OptionLetter,
    correct: boolean
  ) => void;
  onToggleFlag: (questionId: string) => void;
  onScheduleSrs: (questionId: string, label: string, rating: SrsRating) => void;
}

export function QBankView({
  account,
  trackFilter,
  sessionTitle,
  onClearTrackFilter,
  onNavigate,
  onAnswerQuestion,
  onToggleFlag,
  onScheduleSrs,
}: QBankViewProps) {
  const questions = useMemo(() => {
    if (!trackFilter) return MCQ_QUESTIONS;
    const filtered = MCQ_QUESTIONS.filter((q) => q.trackId === trackFilter);
    return filtered.length > 0 ? filtered : MCQ_QUESTIONS;
  }, [trackFilter]);

  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<OptionLetter | null>(null);
  const [checked, setChecked] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [srsNotice, setSrsNotice] = useState<string | null>(null);

  useEffect(() => {
    setIndex(0);
    setSelected(null);
    setChecked(false);
    setSeconds(0);
    setSrsNotice(null);
  }, [trackFilter]);

  const question = questions[Math.min(index, questions.length - 1)];
  const isFlagged = account.flaggedIds.includes(question.id);
  const isCorrect = checked && selected === question.correctOption;

  useEffect(() => {
    if (checked) return;
    const id = window.setInterval(() => {
      setSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [checked, question.id]);

  const formattedTime = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(
    seconds % 60
  ).padStart(2, '0')}`;

  const handleCheck = () => {
    if (!selected || checked) return;
    setChecked(true);
    onAnswerQuestion(
      question.id,
      question.trackId,
      question.specialty,
      selected,
      selected === question.correctOption
    );
  };

  const handleRateSrs = (rating: SrsRating) => {
    const labelMap: Record<SrsRating, string> = {
      Again: '1 day',
      Hard: '2 days',
      Good: '4 days',
      Easy: '7 days',
    };
    onScheduleSrs(question.id, `${question.specialty} — ${question.guideline}`, rating);
    setSrsNotice(`Scheduled in SRS queue (${rating} · ${labelMap[rating]}).`);
  };

  const goToIndex = (nextIdx: number) => {
    const clamped = (nextIdx + questions.length) % questions.length;
    setIndex(clamped);
    setSelected(null);
    setChecked(false);
    setSeconds(0);
    setSrsNotice(null);
  };

  return (
    <div className="max-w-4xl mx-auto w-full flex flex-col gap-gutter-lg">
      {/* Session Header */}
      <header className="flex flex-col gap-gutter-sm">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="inline-flex items-center gap-gutter-xs font-label text-label-md text-light-secondary hover:underline w-fit"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              arrow_back
            </span>
            <span>Back to Dashboard</span>
          </button>

          {trackFilter && (
            <button
              type="button"
              onClick={onClearTrackFilter}
              className="font-label text-label-sm text-light-secondary hover:underline"
            >
              Switch to Daily 20 Fresh Mix
            </button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-md text-light-on-surface">
              {sessionTitle}
            </h1>
            <p className="font-title text-body-md italic text-light-on-surface-variant">
              {question.specialty} • {question.guideline}
            </p>
          </div>

          <div className="flex items-center gap-gutter-sm shrink-0">
            <span className="px-3 py-1.5 rounded bg-light-surface-container-lowest border border-light-outline-variant font-mono text-mono-sm text-light-on-surface tabular-nums whitespace-nowrap">
              Q {index + 1} / {questions.length}
            </span>
            <span className="px-3 py-1.5 rounded bg-light-surface-container-lowest border border-light-outline-variant font-mono text-mono-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">
              {formattedTime}
            </span>
            <button
              type="button"
              aria-pressed={isFlagged}
              onClick={() => onToggleFlag(question.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded border font-label text-label-sm transition-colors duration-state-change whitespace-nowrap ${
                isFlagged
                  ? 'bg-streak-container border-streak text-on-streak-container'
                  : 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
              }`}
            >
              <span
                className={`material-symbols-outlined text-title-md ${
                  isFlagged ? 'material-symbols-filled' : ''
                }`}
                aria-hidden="true"
              >
                {isFlagged ? 'bookmark' : 'bookmark_border'}
              </span>
              <span>{isFlagged ? 'Flagged' : 'Flag'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Question Card */}
      <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex flex-col gap-gutter-md max-w-prose">
          <p className="font-body text-body-lg text-light-on-surface text-pretty">
            {question.stem}
          </p>
          <p className="font-title text-title-md text-light-primary text-pretty">
            {question.leadIn}
          </p>
        </div>

        {/* Answer Options */}
        <fieldset className="flex flex-col gap-gutter-sm">
          <legend className="sr-only">Select one answer</legend>
          {question.options.map((opt) => {
            const isPicked = selected === opt.letter;
            const showCorrect = checked && opt.letter === question.correctOption;
            const showWrong = checked && isPicked && opt.letter !== question.correctOption;

            let optionClasses =
              'border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low';
            if (showCorrect) {
              optionClasses = 'border-success bg-success-container/60';
            } else if (showWrong) {
              optionClasses = 'border-light-error bg-light-error-container/50';
            } else if (isPicked) {
              optionClasses = 'border-light-primary bg-light-secondary-container/40';
            }

            return (
              <button
                key={opt.letter}
                type="button"
                disabled={checked}
                onClick={() => setSelected(opt.letter)}
                className={`w-full text-left flex items-start gap-gutter-md p-gutter-md rounded border transition-colors duration-state-change disabled:cursor-default ${optionClasses}`}
              >
                <span className="font-mono text-mono-sm px-2 py-0.5 rounded bg-light-surface-container-low text-light-on-surface shrink-0">
                  {opt.letter}
                </span>
                <span className="font-body text-body-md text-light-on-surface">
                  {opt.text}
                </span>
              </button>
            );
          })}
        </fieldset>

        {/* Action Bar */}
        <footer className="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-sm border-t border-light-outline-variant">
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {checked
              ? `Option ${question.correctOption} is the recommended Australian guideline answer.`
              : selected
                ? `Option ${selected} selected.`
                : 'Select an option to check against guideline rationale.'}
          </p>

          <div className="flex items-center gap-gutter-sm">
            {questions.length > 1 && (
              <button
                type="button"
                onClick={() => goToIndex(index - 1)}
                className="inline-flex items-center justify-center px-3 py-2.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low transition-colors duration-state-change"
              >
                Prev
              </button>
            )}

            {!checked ? (
              <button
                type="button"
                disabled={!selected}
                onClick={handleCheck}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-light-primary-container disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap"
              >
                <span>Check Answer</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => goToIndex(index + 1)}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg transition-colors duration-state-change hover:bg-light-primary-container whitespace-nowrap"
              >
                <span>{index + 1 < questions.length ? 'Next Question' : 'Restart Set'}</span>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            )}
          </div>
        </footer>
      </article>

      {/* Guideline Rationale Panel */}
      {checked && (
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-md">
          <div
            className={`rounded p-gutter-md flex items-center gap-gutter-sm ${
              isCorrect
                ? 'bg-success-container text-on-success-container'
                : 'bg-light-error-container text-light-on-error-container'
            }`}
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              {isCorrect ? 'check_circle' : 'cancel'}
            </span>
            <span className="font-label text-label-lg">
              {isCorrect
                ? `Correct (+10 XP) — Option ${question.correctOption} matches guideline first-line therapy`
                : `Incorrect (+10 XP attempt) — Option ${question.correctOption} is guideline first-line therapy`}
            </span>
          </div>

          <div className="flex flex-col gap-gutter-sm max-w-prose">
            <h2 className="font-title text-title-md text-light-on-surface">
              {question.rationaleTitle}
            </h2>
            <p className="font-body text-body-md text-light-on-surface text-pretty">
              {question.rationaleBody}
            </p>
            <ul className="flex flex-col gap-gutter-xs pl-gutter-md list-disc font-body text-body-md text-light-on-surface-variant">
              {question.rationalePoints.map((pt) => (
                <li key={pt.drugOrOption}>
                  <strong className="text-light-on-surface">{pt.drugOrOption}</strong>{' '}
                  {pt.explanation}
                </li>
              ))}
            </ul>
          </div>

          {/* SRS Rating Row */}
          <div className="pt-gutter-md border-t border-light-outline-variant flex flex-col gap-gutter-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
              <span className="font-label text-label-md text-light-on-surface-variant">
                Schedule in SRS Due Queue (FSRS + SM-2):
              </span>
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => handleRateSrs('Again')}
                  className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low font-label text-label-sm text-light-on-surface hover:bg-light-surface-container whitespace-nowrap"
                >
                  Again (1d)
                </button>
                <button
                  type="button"
                  onClick={() => handleRateSrs('Hard')}
                  className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low font-label text-label-sm text-light-on-surface hover:bg-light-surface-container whitespace-nowrap"
                >
                  Hard (2d)
                </button>
                <button
                  type="button"
                  onClick={() => handleRateSrs('Good')}
                  className="px-3 py-1.5 rounded border border-light-secondary bg-light-secondary-container font-label text-label-sm text-light-on-secondary-container hover:bg-light-secondary hover:text-light-on-secondary whitespace-nowrap"
                >
                  Good (4d)
                </button>
                <button
                  type="button"
                  onClick={() => handleRateSrs('Easy')}
                  className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low font-label text-label-sm text-light-on-surface hover:bg-light-surface-container whitespace-nowrap"
                >
                  Easy (7d)
                </button>
              </div>
            </div>
            {srsNotice && (
              <p className="font-body text-body-sm text-success">{srsNotice}</p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
