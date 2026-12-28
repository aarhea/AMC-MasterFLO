import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MCQ_QUESTIONS, QUESTION_PATTERNS } from '../data/questions';
import type {
  AccountProgress,
  McqQuestion,
  OptionLetter,
  QuestionPattern,
  RouteId,
  SrsRating,
} from '../types';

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
  onAddGeneratedQuestion: (question: McqQuestion) => void;
  onToggleFlag: (questionId: string) => void;
  onScheduleSrs: (questionId: string, label: string, rating: SrsRating) => void;
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function QBankView({
  account,
  trackFilter,
  sessionTitle,
  onClearTrackFilter,
  onNavigate,
  onAnswerQuestion,
  onAddGeneratedQuestion,
  onToggleFlag,
  onScheduleSrs,
}: QBankViewProps) {
  const [patternFilter, setPatternFilter] = useState<'All' | QuestionPattern>('All');
  const [unseenOnly, setUnseenOnly] = useState(false);

  const [orderedIds, setOrderedIds] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<OptionLetter | null>(null);
  const [checked, setChecked] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [srsNotice, setSrsNotice] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);

  const allQuestions = useMemo(() => {
    const generated = Array.isArray(account.generatedQuestions) ? account.generatedQuestions : [];
    const seen = new Set<string>();
    const combined: McqQuestion[] = [];
    for (const q of [...MCQ_QUESTIONS, ...generated]) {
      if (!seen.has(q.id)) {
        seen.add(q.id);
        combined.push(q);
      }
    }
    return combined;
  }, [account.generatedQuestions]);

  const byId = useMemo(() => {
    const map = new Map<string, McqQuestion>();
    for (const q of allQuestions) map.set(q.id, q);
    return map;
  }, [allQuestions]);

  const poolForFilters = useMemo(() => {
    return allQuestions.filter((q) => {
      if (trackFilter && q.trackId !== trackFilter) return false;
      if (patternFilter !== 'All' && q.pattern !== patternFilter) return false;
      return true;
    });
  }, [allQuestions, trackFilter, patternFilter]);

  const unseenInPoolCount = useMemo(
    () => poolForFilters.filter((q) => !account.answeredMap[q.id]).length,
    [poolForFilters, account.answeredMap]
  );

  // Use ref for answeredMap inside order rebuild so answering a question never re-sorts mid-turn
  const answeredRef = useRef(account.answeredMap);
  answeredRef.current = account.answeredMap;

  const rebuildOrder = useCallback(
    (pool: McqQuestion[], onlyUnseen: boolean) => {
      const answered = answeredRef.current;
      const unseen = shuffleArray(pool.filter((q) => !answered[q.id]));
      const seen = shuffleArray(pool.filter((q) => Boolean(answered[q.id])));
      const next = onlyUnseen ? unseen : [...unseen, ...seen];
      setOrderedIds(next.map((q) => q.id));
      setIndex(0);
      setSelected(null);
      setChecked(false);
      setSeconds(0);
      setSrsNotice(null);
      setGenerateError(null);
    },
    []
  );

  // Rebuild unseen-first order whenever filters change (not when an answer is logged)
  const filterKey = `${trackFilter ?? 'all'}::${patternFilter}::${unseenOnly ? 'unseen' : 'all'}`;
  const lastFilterKeyRef = useRef<string>('');
  useEffect(() => {
    if (lastFilterKeyRef.current !== filterKey) {
      lastFilterKeyRef.current = filterKey;
      rebuildOrder(poolForFilters, unseenOnly);
    }
  }, [filterKey, poolForFilters, unseenOnly, rebuildOrder]);

  const questions = useMemo(() => {
    return orderedIds
      .map((id) => byId.get(id))
      .filter((q): q is McqQuestion => Boolean(q));
  }, [orderedIds, byId]);

  const question = questions.length > 0 ? questions[Math.min(index, questions.length - 1)] : null;
  const isFlagged = question ? account.flaggedIds.includes(question.id) : false;
  const isCorrect = Boolean(question && checked && selected === question.correctOption);
  const previouslyAnswered = question ? account.answeredMap[question.id] : undefined;

  useEffect(() => {
    if (!question || checked) return;
    const id = window.setInterval(() => {
      setSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [checked, question?.id]);

  const formattedTime = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(
    seconds % 60
  ).padStart(2, '0')}`;

  const handleCheck = () => {
    if (!question || !selected || checked) return;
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
    if (!question) return;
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
    if (questions.length === 0) return;
    const clamped = (nextIdx + questions.length) % questions.length;
    setIndex(clamped);
    setSelected(null);
    setChecked(false);
    setSeconds(0);
    setSrsNotice(null);
    setGenerateError(null);
  };

  const handleGenerateFresh = async () => {
    if (generating) return;
    setGenerating(true);
    setGenerateError(null);
    try {
      const excludeLeads = allQuestions
        .filter((q) => !trackFilter || q.trackId === trackFilter)
        .slice(-30)
        .map((q) => `${q.specialty}: ${q.leadIn}`);

      const res = await fetch('/api/qbank/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trackId: trackFilter ?? 'all',
          pattern: patternFilter,
          excludeLeads,
        }),
      });
      const data = (await res.json()) as { question?: McqQuestion; error?: string };
      if (!res.ok || !data.question) {
        setGenerateError(
          data.error || 'Unable to generate a fresh question right now. Please try again.'
        );
        return;
      }

      const fresh = data.question;
      onAddGeneratedQuestion(fresh);
      setOrderedIds((prev) => {
        const next = [fresh.id, ...prev.filter((id) => id !== fresh.id)];
        return next;
      });
      setIndex(0);
      setSelected(null);
      setChecked(false);
      setSeconds(0);
      setSrsNotice(null);
    } catch {
      setGenerateError('Network error reaching the question generator. Please try again.');
    } finally {
      setGenerating(false);
    }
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

          <div className="flex flex-wrap items-center gap-gutter-md">
            {trackFilter && (
              <button
                type="button"
                onClick={onClearTrackFilter}
                className="font-label text-label-sm text-light-secondary hover:underline"
              >
                All 10 Reference Books
              </button>
            )}
            <button
              type="button"
              onClick={() => rebuildOrder(poolForFilters, unseenOnly)}
              className="font-label text-label-sm text-light-on-surface-variant hover:text-light-primary hover:underline"
            >
              Reshuffle Unseen First
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-md text-light-on-surface">
              {sessionTitle}
            </h1>
            <p className="font-title text-body-md italic text-light-on-surface-variant">
              {question
                ? `${question.specialty} • ${question.pattern} • ${question.guideline}`
                : `${unseenInPoolCount} unseen of ${poolForFilters.length} in current filter`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
            {question && (
              <>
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
              </>
            )}
          </div>
        </div>

        {/* Pattern Filter, Unseen Toggle & Fresh Question Generator */}
        <div className="pt-gutter-xs flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <label className="inline-flex items-center gap-gutter-xs">
              <span className="sr-only">Filter by question pattern</span>
              <select
                value={patternFilter}
                onChange={(e) => setPatternFilter(e.target.value as 'All' | QuestionPattern)}
                className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-1.5 font-label text-label-sm text-light-on-surface focus:border-light-secondary focus:outline-none"
              >
                <option value="All">All 9 AMC Patterns</option>
                {QUESTION_PATTERNS.map((pat) => (
                  <option key={pat} value={pat}>
                    {pat}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              aria-pressed={unseenOnly}
              onClick={() => setUnseenOnly((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded border font-label text-label-sm transition-colors duration-state-change whitespace-nowrap tabular-nums ${
                unseenOnly
                  ? 'bg-light-secondary-container border-light-secondary text-light-on-secondary-container'
                  : 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
              }`}
            >
              <span>Unseen Only ({unseenInPoolCount})</span>
            </button>
          </div>

          <button
            type="button"
            disabled={generating}
            onClick={handleGenerateFresh}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-light-secondary text-light-on-secondary font-label text-label-sm hover:opacity-90 transition-opacity duration-state-change disabled:opacity-60 whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              auto_awesome
            </span>
            <span>{generating ? 'Generating Fresh MCQ...' : 'Generate Fresh Question'}</span>
          </button>
        </div>

        {generateError && (
          <p
            role="alert"
            className="font-body text-body-sm text-light-error bg-light-error-container/50 rounded px-gutter-md py-gutter-sm"
          >
            {generateError}
          </p>
        )}
      </header>

      {/* Empty State when Unseen Only or Pattern Filter has no remaining matches */}
      {!question ? (
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl flex flex-col items-start gap-gutter-md">
          <h2 className="font-headline text-headline-md text-light-on-surface">
            {unseenOnly && poolForFilters.length > 0
              ? 'All questions in this filter have been attempted'
              : 'No curated questions match this exact filter yet'}
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant max-w-prose">
            Generate a brand-new, non-repeating Australian-guideline MCQ for this track and
            pattern, or broaden the filter to review previous questions.
          </p>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <button
              type="button"
              disabled={generating}
              onClick={handleGenerateFresh}
              className="inline-flex items-center gap-gutter-xs px-gutter-lg py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container disabled:opacity-60 whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                auto_awesome
              </span>
              <span>{generating ? 'Generating Fresh MCQ...' : 'Generate Fresh Question'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setUnseenOnly(false);
                if (poolForFilters.length === 0) setPatternFilter('All');
              }}
              className="inline-flex items-center px-gutter-md py-2.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap"
            >
              {unseenOnly && poolForFilters.length > 0
                ? 'Include Answered Questions'
                : 'Show All 9 Patterns'}
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* Question Card */}
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-lg">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex flex-wrap items-center gap-gutter-xs">
                <span className="px-2.5 py-0.5 rounded bg-light-surface-container-low border border-light-outline-variant font-label text-label-sm text-light-on-surface-variant">
                  {question.pattern}
                </span>
                {question.isGenerated && (
                  <span className="px-2.5 py-0.5 rounded bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">
                    AI Fresh
                  </span>
                )}
              </div>
              {previouslyAnswered && !checked && (
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Previously attempted ({previouslyAnswered.correct ? 'correct' : 'review'})
                </span>
              )}
            </div>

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
                ) : index + 1 < questions.length ? (
                  <button
                    type="button"
                    onClick={() => goToIndex(index + 1)}
                    className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg transition-colors duration-state-change hover:bg-light-primary-container whitespace-nowrap"
                  >
                    <span>Next Question</span>
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      arrow_forward
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={generating}
                    onClick={handleGenerateFresh}
                    className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg transition-colors duration-state-change hover:bg-light-primary-container disabled:opacity-60 whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      auto_awesome
                    </span>
                    <span>{generating ? 'Generating...' : 'Generate Fresh Question'}</span>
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
                {question.rationalePoints.length > 0 && (
                  <ul className="flex flex-col gap-gutter-xs pl-gutter-md list-disc font-body text-body-md text-light-on-surface-variant">
                    {question.rationalePoints.map((pt) => (
                      <li key={pt.drugOrOption}>
                        <strong className="text-light-on-surface">{pt.drugOrOption}</strong>{' '}
                        {pt.explanation}
                      </li>
                    ))}
                  </ul>
                )}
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
        </>
      )}
    </div>
  );
}
