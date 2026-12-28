import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MCQ_QUESTIONS, QUESTION_PATTERNS } from '../data/questions';
import { checkAiHealth, postAiJson } from '../lib/aiClient';
import { getDueSrsItems } from '../lib/storage';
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
  specialtyFilter: string | null;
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

type SessionMode = 'tutor' | 'exam';
type ExamPhase = 'setup' | 'active' | 'summary';

const SECONDS_PER_AMC_MCQ = 84; // 150 MCQs in 210 minutes (3.5 hours)

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function computeScaledScore(accuracy: number): number {
  const raw =
    accuracy <= 0.625
      ? (accuracy / 0.625) * 250
      : 250 + ((accuracy - 0.625) / 0.375) * 250;
  return Math.min(500, Math.max(0, Math.round(raw)));
}

function ClinicalImageFigure({
  src,
  alt,
  caption,
}: {
  src: string;
  alt: string;
  caption?: string;
}) {
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);

  if (failed) {
    return (
      <figure className="rounded border border-light-outline-variant bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-xs">
        <div className="flex items-center gap-gutter-xs text-light-on-surface-variant font-label text-label-sm">
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            image_not_supported
          </span>
          <span>Clinical image preview could not be loaded.</span>
        </div>
        {caption && (
          <figcaption className="font-body text-body-sm text-light-on-surface-variant">
            {caption}
          </figcaption>
        )}
      </figure>
    );
  }

  return (
    <figure className="flex flex-col gap-gutter-xs max-w-2xl">
      <div className="relative rounded-md overflow-hidden border border-light-outline-variant bg-light-primary p-2">
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="eager"
          onError={() => setFailed(true)}
          onClick={() => setExpanded(true)}
          className="w-full max-h-96 object-contain rounded-sm cursor-zoom-in mx-auto bg-light-primary"
        />
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="absolute bottom-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded bg-light-surface-container-lowest/95 border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-lowest"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            zoom_in
          </span>
          <span>Enlarge</span>
        </button>
      </div>
      {caption && (
        <figcaption className="font-body text-body-sm italic text-light-on-surface-variant">
          {caption}
        </figcaption>
      )}

      {expanded && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={caption ?? alt}
          onClick={() => setExpanded(false)}
          className="fixed inset-0 z-50 bg-light-primary/90 p-gutter-md sm:p-gutter-xl flex flex-col items-center justify-center gap-gutter-md"
        >
          <button
            type="button"
            onClick={() => setExpanded(false)}
            className="self-end inline-flex items-center gap-1 px-3 py-1.5 rounded bg-light-surface-container-lowest text-light-on-surface font-label text-label-sm"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
            <span>Close</span>
          </button>
          <img
            src={src}
            alt={alt}
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[82vh] object-contain rounded border border-light-outline-variant bg-light-primary"
          />
          {caption && (
            <p className="font-body text-body-sm text-light-on-primary text-center max-w-prose">
              {caption}
            </p>
          )}
        </div>
      )}
    </figure>
  );
}

export function QBankView({
  account,
  trackFilter,
  specialtyFilter,
  sessionTitle,
  onClearTrackFilter,
  onNavigate,
  onAnswerQuestion,
  onAddGeneratedQuestion,
  onToggleFlag,
  onScheduleSrs,
}: QBankViewProps) {
  const [mode, setMode] = useState<SessionMode>('tutor');
  const [patternFilter, setPatternFilter] = useState<'All' | QuestionPattern>('All');
  const [unseenOnly, setUnseenOnly] = useState(false);
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [dueOnly, setDueOnly] = useState(false);
  const [imagesOnly, setImagesOnly] = useState(false);

  // Shared ordered question list for Tutor Mode
  const [orderedIds, setOrderedIds] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<OptionLetter | null>(null);
  const [checked, setChecked] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [srsNotice, setSrsNotice] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [aiUnavailableReason, setAiUnavailableReason] = useState<string | null>(null);

  // Option strike-through map: questionId -> eliminated letters
  const [struckMap, setStruckMap] = useState<Record<string, OptionLetter[]>>({});

  // Strict timed Exam Mode state
  const [examPhase, setExamPhase] = useState<ExamPhase>('setup');
  const [examBlockSize, setExamBlockSize] = useState<number>(10);
  const [examIds, setExamIds] = useState<string[]>([]);
  const [examIndex, setExamIndex] = useState(0);
  const [examAnswers, setExamAnswers] = useState<Record<string, OptionLetter>>({});
  const [examRemainingSec, setExamRemainingSec] = useState(0);
  const [examTotalSec, setExamTotalSec] = useState(0);
  const [examSubmitted, setExamSubmitted] = useState(false);

  useEffect(() => {
    let active = true;
    void checkAiHealth().then((status) => {
      if (active && !status.available) {
        setAiUnavailableReason(status.reason ?? 'AI generation is currently offline.');
      }
    });
    return () => {
      active = false;
    };
  }, []);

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

  const dueIdSet = useMemo(() => {
    return new Set(getDueSrsItems(account).map((item) => item.itemId));
  }, [account.srsQueue]);

  const poolForFilters = useMemo(() => {
    return allQuestions.filter((q) => {
      if (trackFilter && q.trackId !== trackFilter) return false;
      if (specialtyFilter && q.specialty !== specialtyFilter) return false;
      if (patternFilter !== 'All' && q.pattern !== patternFilter) return false;
      if (flaggedOnly && !account.flaggedIds.includes(q.id)) return false;
      if (dueOnly && !dueIdSet.has(q.id)) return false;
      if (imagesOnly && !q.image) return false;
      return true;
    });
  }, [
    allQuestions,
    trackFilter,
    specialtyFilter,
    patternFilter,
    flaggedOnly,
    dueOnly,
    imagesOnly,
    account.flaggedIds,
    dueIdSet,
  ]);

  const flaggedInScopeCount = useMemo(() => {
    return allQuestions.filter((q) => {
      if (trackFilter && q.trackId !== trackFilter) return false;
      if (specialtyFilter && q.specialty !== specialtyFilter) return false;
      return account.flaggedIds.includes(q.id);
    }).length;
  }, [allQuestions, trackFilter, specialtyFilter, account.flaggedIds]);

  const dueInScopeCount = useMemo(() => {
    return allQuestions.filter((q) => {
      if (trackFilter && q.trackId !== trackFilter) return false;
      if (specialtyFilter && q.specialty !== specialtyFilter) return false;
      return dueIdSet.has(q.id);
    }).length;
  }, [allQuestions, trackFilter, specialtyFilter, dueIdSet]);

  const imageInScopeCount = useMemo(() => {
    return allQuestions.filter((q) => {
      if (trackFilter && q.trackId !== trackFilter) return false;
      if (specialtyFilter && q.specialty !== specialtyFilter) return false;
      return Boolean(q.image);
    }).length;
  }, [allQuestions, trackFilter, specialtyFilter]);

  const unseenInPoolCount = useMemo(
    () => poolForFilters.filter((q) => !account.answeredMap[q.id]).length,
    [poolForFilters, account.answeredMap]
  );

  // Use ref for answeredMap inside order rebuild so answering a question never re-sorts mid-turn
  const answeredRef = useRef(account.answeredMap);
  answeredRef.current = account.answeredMap;

  const rebuildOrder = useCallback((pool: McqQuestion[], onlyUnseen: boolean) => {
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
  }, []);

  const filterKey = `${trackFilter ?? 'all'}::${specialtyFilter ?? 'all'}::${patternFilter}::${unseenOnly ? 'unseen' : 'all'}::${flaggedOnly ? 'flagged' : 'any'}::${dueOnly ? 'due' : 'any'}::${imagesOnly ? 'img' : 'any'}`;
  const lastFilterKeyRef = useRef<string>('');
  useEffect(() => {
    if (lastFilterKeyRef.current !== filterKey) {
      lastFilterKeyRef.current = filterKey;
      rebuildOrder(poolForFilters, unseenOnly);
    }
  }, [filterKey, poolForFilters, unseenOnly, rebuildOrder]);

  const tutorQuestions = useMemo(() => {
    return orderedIds
      .map((id) => byId.get(id))
      .filter((q): q is McqQuestion => Boolean(q));
  }, [orderedIds, byId]);

  const examQuestions = useMemo(() => {
    return examIds
      .map((id) => byId.get(id))
      .filter((q): q is McqQuestion => Boolean(q));
  }, [examIds, byId]);

  const tutorQuestion =
    tutorQuestions.length > 0 ? tutorQuestions[Math.min(index, tutorQuestions.length - 1)] : null;
  const examQuestion =
    examQuestions.length > 0 ? examQuestions[Math.min(examIndex, examQuestions.length - 1)] : null;

  const activeQuestion = mode === 'exam' && examPhase === 'active' ? examQuestion : tutorQuestion;
  const isFlagged = activeQuestion ? account.flaggedIds.includes(activeQuestion.id) : false;
  const isCorrect = Boolean(tutorQuestion && checked && selected === tutorQuestion.correctOption);
  const previouslyAnswered = tutorQuestion ? account.answeredMap[tutorQuestion.id] : undefined;

  // Tutor Mode elapsed timer
  useEffect(() => {
    if (mode !== 'tutor' || !tutorQuestion || checked) return;
    const id = window.setInterval(() => {
      setSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [mode, checked, tutorQuestion?.id]);

  const submitExamBlock = useCallback(() => {
    if (examSubmitted) return;
    setExamSubmitted(true);
    setExamPhase('summary');
    for (const q of examQuestions) {
      const picked = examAnswers[q.id];
      if (picked) {
        onAnswerQuestion(q.id, q.trackId, q.specialty, picked, picked === q.correctOption);
      }
    }
  }, [examAnswers, examQuestions, examSubmitted, onAnswerQuestion]);

  // Exam Mode countdown timer (auto-submits at 00:00)
  useEffect(() => {
    if (mode !== 'exam' || examPhase !== 'active') return;
    if (examRemainingSec <= 0) {
      submitExamBlock();
      return;
    }
    const id = window.setInterval(() => {
      setExamRemainingSec((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [mode, examPhase, examRemainingSec, submitExamBlock]);

  const handleToggleStrike = (questionId: string, letter: OptionLetter) => {
    setStruckMap((prev) => {
      const existing = prev[questionId] ?? [];
      const next = existing.includes(letter)
        ? existing.filter((l) => l !== letter)
        : [...existing, letter];
      return { ...prev, [questionId]: next };
    });
  };

  const handleCheck = () => {
    if (!tutorQuestion || !selected || checked) return;
    setChecked(true);
    onAnswerQuestion(
      tutorQuestion.id,
      tutorQuestion.trackId,
      tutorQuestion.specialty,
      selected,
      selected === tutorQuestion.correctOption
    );
  };

  const handleRateSrs = (rating: SrsRating) => {
    if (!tutorQuestion) return;
    const labelMap: Record<SrsRating, string> = {
      Again: '1 day',
      Hard: '2 days',
      Good: '4 days',
      Easy: '7 days',
    };
    onScheduleSrs(tutorQuestion.id, `${tutorQuestion.specialty} — ${tutorQuestion.guideline}`, rating);
    setSrsNotice(`Scheduled in SRS queue (${rating} · ${labelMap[rating]}).`);
  };

  const goToIndex = (nextIdx: number) => {
    if (tutorQuestions.length === 0) return;
    const clamped = (nextIdx + tutorQuestions.length) % tutorQuestions.length;
    setIndex(clamped);
    setSelected(null);
    setChecked(false);
    setSeconds(0);
    setSrsNotice(null);
    setGenerateError(null);
  };

  const handleStartExamBlock = () => {
    const answered = answeredRef.current;
    const unseen = shuffleArray(poolForFilters.filter((q) => !answered[q.id]));
    const seen = shuffleArray(poolForFilters.filter((q) => Boolean(answered[q.id])));
    const candidatePool = unseenOnly ? unseen : [...unseen, ...seen];
    if (candidatePool.length === 0) return;
    const chosenSize = Math.min(examBlockSize, candidatePool.length);
    const chosen = candidatePool.slice(0, chosenSize);
    const totalSec = chosenSize * SECONDS_PER_AMC_MCQ;
    setExamIds(chosen.map((q) => q.id));
    setExamIndex(0);
    setExamAnswers({});
    setExamTotalSec(totalSec);
    setExamRemainingSec(totalSec);
    setExamSubmitted(false);
    setExamPhase('active');
    setStruckMap({});
  };

  const handleSwitchMode = (nextMode: SessionMode) => {
    setMode(nextMode);
    if (nextMode === 'exam' && examPhase !== 'active') {
      setExamPhase('setup');
    }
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

      const result = await postAiJson<{ question?: McqQuestion }>('/api/qbank/generate', {
        trackId: trackFilter ?? 'all',
        pattern: patternFilter,
        excludeLeads,
      });
      if (!result.ok || !result.data.question) {
        const msg = !result.ok
          ? result.error
          : 'Unable to generate a fresh question right now. Please try again.';
        setGenerateError(msg);
        if (!result.ok && (result.status === 503 || result.status === 404)) {
          setAiUnavailableReason(msg);
        }
        return;
      }

      setAiUnavailableReason(null);
      const fresh = result.data.question;
      onAddGeneratedQuestion(fresh);
      setOrderedIds((prev) => [fresh.id, ...prev.filter((id) => id !== fresh.id)]);
      setIndex(0);
      setSelected(null);
      setChecked(false);
      setSeconds(0);
      setSrsNotice(null);
    } finally {
      setGenerating(false);
    }
  };

  // Summary metrics for Exam Mode
  const examSummary = useMemo(() => {
    const total = examQuestions.length;
    let answered = 0;
    let correct = 0;
    const bySpecialty: Record<string, { specialty: string; total: number; correct: number }> = {};

    for (const q of examQuestions) {
      const picked = examAnswers[q.id];
      const isRight = Boolean(picked && picked === q.correctOption);
      if (picked) answered += 1;
      if (isRight) correct += 1;
      if (!bySpecialty[q.specialty]) {
        bySpecialty[q.specialty] = { specialty: q.specialty, total: 0, correct: 0 };
      }
      bySpecialty[q.specialty].total += 1;
      if (isRight) bySpecialty[q.specialty].correct += 1;
    }

    const accuracy = total > 0 ? correct / total : 0;
    const scaledScore = computeScaledScore(accuracy);
    const timeUsedSec = Math.max(0, examTotalSec - examRemainingSec);

    return {
      total,
      answered,
      correct,
      accuracyPct: Math.round(accuracy * 100),
      scaledScore,
      passed: scaledScore >= 250,
      timeUsedSec,
      specialties: Object.values(bySpecialty).sort(
        (a, b) => a.correct / a.total - b.correct / b.total
      ),
    };
  }, [examQuestions, examAnswers, examTotalSec, examRemainingSec]);

  const effectiveBlockSize = Math.min(examBlockSize, poolForFilters.length);
  const examLowTime = examPhase === 'active' && examRemainingSec <= 120;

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
            {(trackFilter || specialtyFilter) && examPhase !== 'active' && (
              <button
                type="button"
                onClick={onClearTrackFilter}
                className="font-label text-label-sm text-light-secondary hover:underline"
              >
                {specialtyFilter ? 'All Specialties' : 'All 10 Reference Books'}
              </button>
            )}

            {/* Tutor vs Strict Exam Mode Toggle */}
            <div className="inline-flex rounded border border-light-outline-variant bg-light-surface-container-lowest p-0.5">
              <button
                type="button"
                onClick={() => handleSwitchMode('tutor')}
                className={`px-3 py-1 rounded-sm font-label text-label-sm transition-colors duration-state-change whitespace-nowrap ${
                  mode === 'tutor'
                    ? 'bg-light-secondary-container text-light-on-secondary-container'
                    : 'text-light-on-surface-variant hover:bg-light-surface-container-low'
                }`}
              >
                Tutor Mode
              </button>
              <button
                type="button"
                onClick={() => handleSwitchMode('exam')}
                className={`px-3 py-1 rounded-sm font-label text-label-sm transition-colors duration-state-change whitespace-nowrap ${
                  mode === 'exam'
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-light-on-surface-variant hover:bg-light-surface-container-low'
                }`}
              >
                Exam Mode
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-md text-light-on-surface">
              {mode === 'exam' ? 'Strict Timed Exam Block' : sessionTitle}
            </h1>
            <p className="font-title text-body-md italic text-light-on-surface-variant">
              {mode === 'exam' && examPhase === 'active'
                ? 'Answers and rationales hidden until you submit · 84 sec per MCQ'
                : mode === 'exam' && examPhase === 'summary'
                  ? `Block submitted · ${examSummary.correct}/${examSummary.total} correct`
                  : tutorQuestion
                    ? `${tutorQuestion.specialty} • ${tutorQuestion.pattern} • ${tutorQuestion.guideline}`
                    : `${unseenInPoolCount} unseen of ${poolForFilters.length} in current filter`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
            {mode === 'tutor' && tutorQuestion && (
              <>
                <span className="px-3 py-1.5 rounded bg-light-surface-container-lowest border border-light-outline-variant font-mono text-mono-sm text-light-on-surface tabular-nums whitespace-nowrap">
                  Q {index + 1} / {tutorQuestions.length}
                </span>
                <span className="px-3 py-1.5 rounded bg-light-surface-container-lowest border border-light-outline-variant font-mono text-mono-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">
                  {formatClock(seconds)}
                </span>
                <button
                  type="button"
                  aria-pressed={isFlagged}
                  onClick={() => onToggleFlag(tutorQuestion.id)}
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

            {mode === 'exam' && examPhase === 'active' && examQuestion && (
              <>
                <span className="px-3 py-1.5 rounded bg-light-surface-container-lowest border border-light-outline-variant font-mono text-mono-sm text-light-on-surface tabular-nums whitespace-nowrap">
                  Q {examIndex + 1} / {examQuestions.length}
                </span>
                <span
                  className={`px-3 py-1.5 rounded border font-mono text-mono-sm tabular-nums whitespace-nowrap ${
                    examLowTime
                      ? 'bg-light-error-container border-light-error text-light-on-error-container'
                      : 'bg-light-surface-container-lowest border-light-outline-variant text-light-primary'
                  }`}
                >
                  {formatClock(examRemainingSec)} left
                </span>
                <button
                  type="button"
                  aria-pressed={isFlagged}
                  onClick={() => onToggleFlag(examQuestion.id)}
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

        {/* Filters Row (hidden while an exam block is actively running) */}
        {!(mode === 'exam' && examPhase === 'active') && (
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

              <button
                type="button"
                aria-pressed={flaggedOnly}
                onClick={() => setFlaggedOnly((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded border font-label text-label-sm transition-colors duration-state-change whitespace-nowrap tabular-nums ${
                  flaggedOnly
                    ? 'bg-streak-container border-streak text-on-streak-container'
                    : 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
                }`}
              >
                <span>Flagged ({flaggedInScopeCount})</span>
              </button>

              <button
                type="button"
                aria-pressed={dueOnly}
                onClick={() => setDueOnly((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded border font-label text-label-sm transition-colors duration-state-change whitespace-nowrap tabular-nums ${
                  dueOnly
                    ? 'bg-light-secondary-container border-light-secondary text-light-on-secondary-container'
                    : 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
                }`}
              >
                <span>Due SRS ({dueInScopeCount})</span>
              </button>

              {imageInScopeCount > 0 && (
                <button
                  type="button"
                  aria-pressed={imagesOnly}
                  onClick={() => setImagesOnly((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded border font-label text-label-sm transition-colors duration-state-change whitespace-nowrap tabular-nums ${
                    imagesOnly
                      ? 'bg-light-secondary-container border-light-secondary text-light-on-secondary-container'
                      : 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
                  }`}
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    radiology
                  </span>
                  <span>Image Cases ({imageInScopeCount})</span>
                </button>
              )}
            </div>

            {mode === 'tutor' && (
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
            )}
          </div>
        )}

        {mode === 'tutor' &&
          (generateError ? (
            <p
              role="alert"
              className="font-body text-body-sm text-light-error bg-light-error-container/50 rounded px-gutter-md py-gutter-sm"
            >
              {generateError}
            </p>
          ) : (
            aiUnavailableReason && (
              <p className="font-body text-body-sm text-light-on-surface-variant bg-light-surface-container-low border border-light-outline-variant rounded px-gutter-md py-gutter-sm">
                {aiUnavailableReason}
              </p>
            )
          ))}
      </header>

      {/* ==================== EXAM MODE ==================== */}
      {mode === 'exam' && examPhase === 'setup' && (
        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-lg">
          <div className="flex flex-col gap-gutter-xs max-w-prose">
            <h2 className="font-headline text-headline-md text-light-primary">
              Configure Timed Mock Block
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Mirrors AMC Part 1 timing (<strong>84 seconds per question</strong>). No right/wrong
              hints, rationales, or guideline tags appear until you submit or time expires. Use
              strike-through to eliminate distractors.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            {[10, 20, poolForFilters.length].filter((v, i, arr) => v > 0 && arr.indexOf(v) === i).map((size) => {
              const label =
                size === poolForFilters.length
                  ? `All (${size})`
                  : `${size} MCQs`;
              const isSelected = effectiveBlockSize === size && (examBlockSize === size || (size === poolForFilters.length && examBlockSize > poolForFilters.length));
              return (
                <button
                  key={size}
                  type="button"
                  onClick={() => setExamBlockSize(size)}
                  className={`px-4 py-2 rounded border font-label text-label-md tabular-nums transition-colors duration-state-change whitespace-nowrap ${
                    isSelected
                      ? 'bg-light-primary border-light-primary text-light-on-primary'
                      : 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low'
                  }`}
                >
                  {label} · {Math.ceil((size * SECONDS_PER_AMC_MCQ) / 60)}m
                </button>
              );
            })}
          </div>

          {poolForFilters.length === 0 ? (
            <p className="font-body text-body-sm text-light-error">
              No questions match your current filters. Broaden the filter above before starting an exam block.
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-gutter-md pt-gutter-sm border-t border-light-outline-variant">
              <button
                type="button"
                onClick={handleStartExamBlock}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-3 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container whitespace-nowrap"
              >
                <span>Start {effectiveBlockSize}-Question Exam ({formatClock(effectiveBlockSize * SECONDS_PER_AMC_MCQ)})</span>
              </button>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                {poolForFilters.length} eligible in current filter ({unseenInPoolCount} unseen)
              </span>
            </div>
          )}
        </section>
      )}

      {mode === 'exam' && examPhase === 'active' && examQuestion && (
        <>
          {/* Compact Question Navigator */}
          <nav
            aria-label="Exam question navigator"
            className="flex flex-wrap items-center gap-1.5"
          >
            {examQuestions.map((q, idx) => {
              const isCurrent = idx === examIndex;
              const isAnswered = Boolean(examAnswers[q.id]);
              const isQFlagged = account.flaggedIds.includes(q.id);
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setExamIndex(idx)}
                  className={`w-9 h-9 rounded border font-mono text-mono-sm tabular-nums transition-colors duration-state-change ${
                    isCurrent
                      ? 'bg-light-primary border-light-primary text-light-on-primary'
                      : isQFlagged
                        ? 'bg-streak-container border-streak text-on-streak-container'
                        : isAnswered
                          ? 'bg-light-secondary-container border-light-secondary text-light-on-secondary-container'
                          : 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </nav>

          {/* Distraction-free Exam Question Card */}
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-md max-w-prose">
              <p className="font-body text-body-lg text-light-on-surface text-pretty">
                {examQuestion.stem}
              </p>
              {examQuestion.image && (
                <ClinicalImageFigure
                  src={examQuestion.image}
                  alt={examQuestion.imageAlt ?? 'Clinical investigation image'}
                  caption={examQuestion.imageCaption}
                />
              )}
              <p className="font-title text-title-md text-light-primary text-pretty">
                {examQuestion.leadIn}
              </p>
            </div>

            <fieldset className="flex flex-col gap-gutter-sm">
              <legend className="sr-only">Select one answer</legend>
              {examQuestion.options.map((opt) => {
                const isPicked = examAnswers[examQuestion.id] === opt.letter;
                const isStruck = (struckMap[examQuestion.id] ?? []).includes(opt.letter);
                return (
                  <div key={opt.letter} className="flex items-stretch gap-gutter-xs">
                    <button
                      type="button"
                      onClick={() =>
                        setExamAnswers((prev) => ({ ...prev, [examQuestion.id]: opt.letter }))
                      }
                      className={`flex-1 text-left flex items-start gap-gutter-md p-gutter-md rounded border transition-colors duration-state-change ${
                        isPicked
                          ? 'border-light-primary bg-light-secondary-container/40'
                          : 'border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low'
                      }`}
                    >
                      <span className="font-mono text-mono-sm px-2 py-0.5 rounded bg-light-surface-container-low text-light-on-surface shrink-0">
                        {opt.letter}
                      </span>
                      <span
                        className={`font-body text-body-md ${
                          isStruck
                            ? 'line-through text-light-on-surface-variant opacity-60'
                            : 'text-light-on-surface'
                        }`}
                      >
                        {opt.text}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Strike out option ${opt.letter}`}
                      aria-pressed={isStruck}
                      onClick={() => handleToggleStrike(examQuestion.id, opt.letter)}
                      title="Eliminate option"
                      className={`px-2.5 rounded border text-light-on-surface-variant transition-colors duration-state-change shrink-0 ${
                        isStruck
                          ? 'bg-light-surface-container border-light-outline text-light-on-surface'
                          : 'bg-light-surface-container-lowest border-light-outline-variant hover:bg-light-surface-container-low'
                      }`}
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        format_strikethrough
                      </span>
                    </button>
                  </div>
                );
              })}
            </fieldset>

            <footer className="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-sm border-t border-light-outline-variant">
              <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                {Object.keys(examAnswers).length} / {examQuestions.length} answered
              </p>

              <div className="flex flex-wrap items-center gap-gutter-sm">
                <button
                  type="button"
                  disabled={examIndex === 0}
                  onClick={() => setExamIndex((i) => Math.max(0, i - 1))}
                  className="px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low disabled:opacity-40"
                >
                  Prev
                </button>
                {examIndex + 1 < examQuestions.length && (
                  <button
                    type="button"
                    onClick={() => setExamIndex((i) => Math.min(examQuestions.length - 1, i + 1))}
                    className="px-gutter-md py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low"
                  >
                    Next
                  </button>
                )}
                <button
                  type="button"
                  onClick={submitExamBlock}
                  className="px-gutter-lg py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container whitespace-nowrap"
                >
                  Submit Exam Block
                </button>
              </div>
            </footer>
          </article>
        </>
      )}

      {mode === 'exam' && examPhase === 'summary' && (
        <section className="flex flex-col gap-gutter-lg">
          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-lg">
            <div className="flex flex-wrap items-start justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <h2 className="font-headline text-headline-md text-light-primary">
                  Exam Block Result
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  {examSummary.passed
                    ? 'Pass range — above the calibrated 250/500 AMC 1 threshold (62.5%).'
                    : 'Below pass threshold — review the rationales and drill weak specialties below.'}
                </p>
              </div>
              <span
                className={`px-3 py-1 rounded font-label text-label-md whitespace-nowrap ${
                  examSummary.passed
                    ? 'bg-success-container text-on-success-container'
                    : 'bg-light-error-container text-light-on-error-container'
                }`}
              >
                {examSummary.passed ? 'Pass Range' : 'Below Pass'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md pt-gutter-sm border-t border-light-outline-variant">
              <div className="flex flex-col gap-0.5">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Raw Score
                </span>
                <span className="font-mono text-mono-lg text-light-primary tabular-nums">
                  {examSummary.correct}/{examSummary.total}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Accuracy
                </span>
                <span className="font-mono text-mono-lg text-light-primary tabular-nums">
                  {examSummary.accuracyPct}%
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  AMC 1 Scaled
                </span>
                <span className="font-mono text-mono-lg text-light-primary tabular-nums">
                  {examSummary.scaledScore}/500
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Time Used
                </span>
                <span className="font-mono text-mono-lg text-light-primary tabular-nums">
                  {formatClock(examSummary.timeUsedSec)}
                </span>
              </div>
            </div>

            {examSummary.specialties.length > 0 && (
              <div className="flex flex-col gap-gutter-xs pt-gutter-sm border-t border-light-outline-variant">
                <h3 className="font-label text-label-md text-light-on-surface">
                  Specialty Breakdown
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                  {examSummary.specialties.map((sp) => {
                    const pct = Math.round((sp.correct / sp.total) * 100);
                    return (
                      <div
                        key={sp.specialty}
                        className="flex items-center justify-between gap-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-low px-gutter-md py-2"
                      >
                        <span className="font-body text-body-sm text-light-on-surface truncate">
                          {sp.specialty}
                        </span>
                        <span className="font-mono text-mono-sm tabular-nums text-light-secondary shrink-0">
                          {sp.correct}/{sp.total} ({pct}%)
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-gutter-sm pt-gutter-xs">
              <button
                type="button"
                onClick={() => setExamPhase('setup')}
                className="px-gutter-lg py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container"
              >
                New Exam Block
              </button>
              <button
                type="button"
                onClick={() => setMode('tutor')}
                className="px-gutter-md py-2.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low"
              >
                Back to Tutor Mode
              </button>
            </div>
          </article>

          {/* Full Answer & Rationale Review */}
          <div className="flex flex-col gap-gutter-md">
            <h3 className="font-title text-title-lg text-light-on-surface">
              Full Answer Review
            </h3>
            {examQuestions.map((q, idx) => {
              const picked = examAnswers[q.id];
              const right = picked === q.correctOption;
              return (
                <article
                  key={q.id}
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded p-gutter-lg flex flex-col gap-gutter-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      Q{idx + 1} · {q.specialty} · {q.pattern} · {q.guideline}
                    </span>
                    <span
                      className={`font-label text-label-sm ${
                        right ? 'text-success' : 'text-light-error'
                      }`}
                    >
                      {picked
                        ? right
                          ? `Correct (${picked})`
                          : `Incorrect (Picked ${picked}, Answer ${q.correctOption})`
                        : `Unanswered (Answer ${q.correctOption})`}
                    </span>
                  </div>
                  <p className="font-title text-body-md text-light-on-surface">{q.leadIn}</p>
                  <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
                    <strong className="text-light-on-surface">
                      Option {q.correctOption}:{' '}
                      {q.options.find((o) => o.letter === q.correctOption)?.text}
                    </strong>{' '}
                    — {q.rationaleBody}
                  </p>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* ==================== TUTOR MODE ==================== */}
      {mode === 'tutor' &&
        (!tutorQuestion ? (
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
                  setFlaggedOnly(false);
                  setDueOnly(false);
                  setImagesOnly(false);
                  if (patternFilter !== 'All') setPatternFilter('All');
                }}
                className="inline-flex items-center px-gutter-md py-2.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low whitespace-nowrap"
              >
                Clear Active Filters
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
                    {tutorQuestion.pattern}
                  </span>
                  {tutorQuestion.isGenerated && (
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
                  {tutorQuestion.stem}
                </p>
                {tutorQuestion.image && (
                  <ClinicalImageFigure
                    src={tutorQuestion.image}
                    alt={tutorQuestion.imageAlt ?? 'Clinical investigation image'}
                    caption={tutorQuestion.imageCaption}
                  />
                )}
                <p className="font-title text-title-md text-light-primary text-pretty">
                  {tutorQuestion.leadIn}
                </p>
              </div>

              {/* Answer Options with Strike-Through */}
              <fieldset className="flex flex-col gap-gutter-sm">
                <legend className="sr-only">Select one answer</legend>
                {tutorQuestion.options.map((opt) => {
                  const isPicked = selected === opt.letter;
                  const showCorrect = checked && opt.letter === tutorQuestion.correctOption;
                  const showWrong =
                    checked && isPicked && opt.letter !== tutorQuestion.correctOption;
                  const isStruck = (struckMap[tutorQuestion.id] ?? []).includes(opt.letter);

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
                    <div key={opt.letter} className="flex items-stretch gap-gutter-xs">
                      <button
                        type="button"
                        disabled={checked}
                        onClick={() => setSelected(opt.letter)}
                        className={`flex-1 text-left flex items-start gap-gutter-md p-gutter-md rounded border transition-colors duration-state-change disabled:cursor-default ${optionClasses}`}
                      >
                        <span className="font-mono text-mono-sm px-2 py-0.5 rounded bg-light-surface-container-low text-light-on-surface shrink-0">
                          {opt.letter}
                        </span>
                        <span
                          className={`font-body text-body-md ${
                            isStruck && !showCorrect
                              ? 'line-through text-light-on-surface-variant opacity-60'
                              : 'text-light-on-surface'
                          }`}
                        >
                          {opt.text}
                        </span>
                      </button>
                      {!checked && (
                        <button
                          type="button"
                          aria-label={`Strike out option ${opt.letter}`}
                          aria-pressed={isStruck}
                          onClick={() => handleToggleStrike(tutorQuestion.id, opt.letter)}
                          title="Eliminate option"
                          className={`px-2.5 rounded border text-light-on-surface-variant transition-colors duration-state-change shrink-0 ${
                            isStruck
                              ? 'bg-light-surface-container border-light-outline text-light-on-surface'
                              : 'bg-light-surface-container-lowest border-light-outline-variant hover:bg-light-surface-container-low'
                          }`}
                        >
                          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                            format_strikethrough
                          </span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </fieldset>

              {/* Action Bar */}
              <footer className="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-sm border-t border-light-outline-variant">
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {checked
                    ? `Option ${tutorQuestion.correctOption} is the recommended Australian guideline answer.`
                    : selected
                      ? `Option ${selected} selected.`
                      : 'Select an option to check against guideline rationale.'}
                </p>

                <div className="flex items-center gap-gutter-sm">
                  {tutorQuestions.length > 1 && (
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
                  ) : index + 1 < tutorQuestions.length ? (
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
                      ? `Correct (+10 XP) — Option ${tutorQuestion.correctOption} matches guideline first-line therapy`
                      : `Incorrect (+10 XP attempt) — Option ${tutorQuestion.correctOption} is guideline first-line therapy`}
                  </span>
                </div>

                <div className="flex flex-col gap-gutter-sm max-w-prose">
                  <h2 className="font-title text-title-md text-light-on-surface">
                    {tutorQuestion.rationaleTitle}
                  </h2>
                  <p className="font-body text-body-md text-light-on-surface text-pretty">
                    {tutorQuestion.rationaleBody}
                  </p>
                  {tutorQuestion.rationalePoints.length > 0 && (
                    <ul className="flex flex-col gap-gutter-xs pl-gutter-md list-disc font-body text-body-md text-light-on-surface-variant">
                      {tutorQuestion.rationalePoints.map((pt) => (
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
        ))}
    </div>
  );
}
