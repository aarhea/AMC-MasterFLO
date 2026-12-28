import { OSCE_STATIONS } from '../data/osceStations';
import { getAmc1ScoreMeta, getDueSrsItems, getWeekdayIndex } from '../lib/storage';
import type { AccountProgress, RouteId } from '../types';

interface DashboardViewProps {
  account: AccountProgress;
  streakNotice?: string | null;
  onNavigate: (route: RouteId) => void;
  onStartDaily20: () => void;
  onOpenSpecialty: (specialty: string) => void;
  onToggleTodayGoal: () => void;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function DashboardView({
  account,
  streakNotice = null,
  onNavigate,
  onStartDaily20,
  onOpenSpecialty,
  onToggleTodayGoal,
}: DashboardViewProps) {
  const dailyGoalPct = Math.min(100, Math.round((account.todayXp / 50) * 100));
  const goalComplete = account.todayXp >= 50;
  const remainingGoalXp = Math.max(0, 50 - account.todayXp);
  const todayWeekdayIdx = getWeekdayIndex();
  const displayStreak = account.streak || 0;
  const scoreMeta = getAmc1ScoreMeta(account);
  const projectedAmc1 = scoreMeta.score;
  const amc1Pct = Math.min(100, Math.round((projectedAmc1 / 500) * 100));
  const completedStations = account.completedStationIds.length;
  const totalStations = OSCE_STATIONS.length;
  const amc2Pct = totalStations > 0 ? Math.min(100, Math.round((completedStations / totalStations) * 100)) : 0;
  const srsDueItems = getDueSrsItems(account);
  const srsDueCount = srsDueItems.length;
  const srsTotalScheduled = account.srsQueue.length;

  const weakTopics = Object.values(account.topicStats)
    .map((stat) => ({
      ...stat,
      accuracy: stat.attempted > 0 ? Math.round((stat.correct / stat.attempted) * 100) : 100,
    }))
    .filter((stat) => stat.attempted > 0 && stat.accuracy < 60)
    .sort((a, b) => a.accuracy - b.accuracy);

  return (
    <section className="flex flex-col gap-gutter-lg">
      {/* Page Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Study Overview
          </h1>
          <p className="font-title text-body-md italic text-light-on-surface-variant">
            AMC 1 MCQ &amp; AMC 2 Clinical Preparation
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
          <button
            type="button"
            onClick={onStartDaily20}
            className="inline-flex items-center gap-gutter-sm px-gutter-lg py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              play_arrow
            </span>
            <span>Start Daily 20</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('flashcards')}
            className="inline-flex items-center gap-gutter-sm px-gutter-md py-2.5 rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-lg hover:bg-light-surface-container-low transition-colors duration-state-change whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              style
            </span>
            <span>Flashcards</span>
          </button>
        </div>
      </header>

      {/* Duolingo-Style Streak & Daily XP Card */}
      <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-sm p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md">
            <div className="w-12 h-12 rounded-md bg-streak-container flex items-center justify-center shrink-0">
              <span
                className="material-symbols-outlined material-symbols-filled text-headline-lg text-streak"
                aria-hidden="true"
              >
                local_fire_department
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <h2 className="font-title text-title-lg text-light-on-surface tabular-nums">
                  {displayStreak} Day Streak
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm whitespace-nowrap">
                  {account.freezes} Freezes Ready
                </span>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Miss a day? A freeze saves your streak automatically — otherwise it resets • Earn 50 XP daily
              </p>
              {streakNotice && (
                <p className="font-label text-label-sm text-streak">{streakNotice}</p>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={goalComplete}
            onClick={onToggleTodayGoal}
            className={`inline-flex items-center justify-center gap-1.5 px-gutter-md py-2 rounded font-label text-label-md transition-opacity duration-state-change shrink-0 whitespace-nowrap ${
              goalComplete
                ? 'bg-success-container text-on-success-container cursor-default'
                : 'bg-streak-container text-on-streak-container hover:opacity-90'
            }`}
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              {goalComplete ? 'check_circle' : 'bolt'}
            </span>
            <span>
              {goalComplete
                ? 'Daily Goal Completed'
                : `Log Today's Goal (+${remainingGoalXp} XP)`}
            </span>
          </button>
        </div>

        {/* 7-Day Week Tracker + XP Bar */}
        <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-gutter-lg pt-gutter-sm border-t border-light-outline-variant">
          <div
            className="lg:col-span-7 flex items-center justify-between gap-gutter-sm"
            aria-label="Weekly streak tracker"
          >
            {WEEKDAYS.map((day, i) => {
              const isToday = i === todayWeekdayIdx;
              const done = account.completedDays.includes(i) || (isToday && goalComplete);
              return (
                <div key={day} className="flex flex-col items-center gap-1">
                  <span
                    className={`w-9 h-9 rounded-full flex items-center justify-center ${
                      done
                        ? 'bg-streak text-on-streak'
                        : isToday
                          ? 'bg-light-surface-container-low border-2 border-streak text-streak'
                          : 'bg-light-surface-container-low border border-light-outline-variant text-light-on-surface-variant'
                    }`}
                  >
                    <span
                      className={`material-symbols-outlined text-title-md ${
                        isToday && done ? 'material-symbols-filled' : ''
                      }`}
                      aria-hidden="true"
                    >
                      {isToday ? 'local_fire_department' : done ? 'check' : 'remove'}
                    </span>
                  </span>
                  <span
                    className={`font-label text-label-sm ${
                      isToday ? 'text-streak' : 'text-light-on-surface-variant'
                    }`}
                  >
                    {isToday ? 'Today' : day}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="lg:col-span-5 flex flex-col gap-gutter-xs">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Daily XP Goal
              </span>
              <span className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                {account.todayXp} / 50 XP
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-light-surface-container overflow-hidden">
              <div
                className="h-full bg-streak rounded-full transition-all duration-surface-enter"
                style={{ width: `${dailyGoalPct}%` }}
              />
            </div>
          </div>
        </div>
      </article>

      {/* Readiness Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 items-stretch gap-gutter-md">
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-sm p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              AMC 1 Projected
            </h2>
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Pass 250/500 (62.5%)
            </span>
          </header>
          <div className="flex flex-col gap-gutter-xs">
            <div className="flex items-baseline justify-between gap-gutter-sm">
              <p className="font-mono text-mono-lg text-light-primary tabular-nums">
                {projectedAmc1}/500
              </p>
              <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                {scoreMeta.answeredCount === 0
                  ? 'No MCQs yet'
                  : scoreMeta.isCalibrated
                    ? `${scoreMeta.accuracyPct}% (${scoreMeta.correctCount}/${scoreMeta.answeredCount}) · ${scoreMeta.passed ? 'Pass range' : 'Below pass'}`
                    : `Provisional · ${scoreMeta.answeredCount}/10 MCQs`}
              </span>
            </div>
            <div className="relative w-full h-2 rounded-full bg-light-surface-container overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-surface-enter ${
                  scoreMeta.answeredCount > 0 && !scoreMeta.passed ? 'bg-streak' : 'bg-light-primary'
                }`}
                style={{ width: `${Math.max(projectedAmc1 > 0 ? 4 : 1, amc1Pct)}%` }}
              />
              <span
                className="absolute top-0 bottom-0 left-1/2 w-0.5 bg-light-outline"
                aria-hidden="true"
                title="250/500 pass mark"
              />
            </div>
          </div>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-sm p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              AMC 2 Clinical
            </h2>
            <span className="font-label text-label-sm text-light-secondary">
              {totalStations} live · Exam pass 9/14
            </span>
          </header>
          <div className="flex flex-col gap-gutter-xs">
            <p className="font-mono text-mono-lg text-light-primary tabular-nums">
              {completedStations}/{totalStations}
            </p>
            <div className="w-full h-2 rounded-full bg-light-surface-container overflow-hidden">
              <div
                className="h-full bg-light-secondary rounded-full transition-all duration-surface-enter"
                style={{ width: `${Math.max(completedStations > 0 ? 6 : 1, amc2Pct)}%` }}
              />
            </div>
          </div>
        </article>
      </div>

      {/* Today's Adaptive Plan & Quick Links */}
      <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-sm p-gutter-lg flex flex-col gap-gutter-md">
        <header className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant">
          <h2 className="font-title text-title-lg text-light-on-surface">
            Today&apos;s Adaptive Plan
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('details')}
            className="font-label text-label-md text-light-secondary hover:underline whitespace-nowrap"
          >
            View Project Details
          </button>
        </header>

        <div className="flex flex-col divide-y divide-light-outline-variant">
          <div className="py-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <h3 className="font-title text-title-md text-light-on-surface">
                Daily 20 Fresh Mix
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Previous-years yield • Australian guidelines (eTG, RACGP Red Book, AMH, RCH)
              </p>
            </div>
            <button
              type="button"
              onClick={onStartDaily20}
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors duration-state-change shrink-0 whitespace-nowrap"
            >
              <span>Start Daily 20</span>
            </button>
          </div>

          <div className="pt-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <h3 className="font-title text-title-md text-light-on-surface">
                Flashcards &amp; SRS Due Queue (FSRS + SM-2)
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {srsDueCount} due now
                {srsTotalScheduled > srsDueCount ? ` · ${srsTotalScheduled} scheduled` : ''} • Active recall decks for Murtagh, eTG, AMH &amp; RCH
              </p>
            </div>
            <div className="flex items-center gap-gutter-sm shrink-0">
              <span
                role="status"
                className="inline-flex items-center justify-center px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-mono text-mono-sm tabular-nums whitespace-nowrap"
              >
                {srsDueCount} due
              </span>
              <button
                type="button"
                onClick={() => onNavigate('flashcards')}
                className="inline-flex items-center justify-center px-gutter-md py-2 rounded bg-light-secondary-container text-light-on-secondary-container font-label text-label-md hover:bg-light-secondary hover:text-light-on-secondary transition-colors duration-state-change whitespace-nowrap"
              >
                Study Flashcards
              </button>
            </div>
          </div>
        </div>
      </article>

      {/* Weak Topics Section */}
      <article className="bg-light-surface-container-low border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
        <h2 className="font-title text-title-md text-light-on-surface">
          Weak Topics (&lt;60%)
        </h2>
        {weakTopics.length === 0 ? (
          <p className="font-body text-body-md italic text-light-on-surface-variant">
            No weak topics flagged yet — complete your first Daily 20 session to calibrate
            topic mastery.
          </p>
        ) : (
          <div className="flex flex-col divide-y divide-light-outline-variant">
            {weakTopics.map((topic) => (
              <div
                key={topic.specialty}
                className="py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm"
              >
                <div className="flex flex-col">
                  <span className="font-label text-label-lg text-light-on-surface">
                    {topic.specialty}
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                    {topic.correct} / {topic.attempted} correct
                  </span>
                </div>
                <div className="flex items-center gap-gutter-sm">
                  <span className="px-2.5 py-1 rounded-full bg-light-error-container text-light-on-error-container font-mono text-mono-sm tabular-nums">
                    {topic.accuracy}%
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenSpecialty(topic.specialty)}
                    className="font-label text-label-md text-light-secondary hover:underline"
                  >
                    Practise
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </article>
    </section>
  );
}
