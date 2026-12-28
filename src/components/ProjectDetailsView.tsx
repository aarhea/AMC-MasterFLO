import { FLASHCARDS } from '../data/flashcards';
import { OSCE_STATIONS } from '../data/osceStations';
import { MCQ_QUESTIONS, QUESTION_PATTERNS } from '../data/questions';
import type { RouteId } from '../types';

interface ProjectDetailsViewProps {
  onNavigate: (route: RouteId) => void;
}

export function ProjectDetailsView({ onNavigate }: ProjectDetailsViewProps) {
  return (
    <div className="flex flex-col gap-gutter-xl">
      <header className="flex flex-col gap-gutter-sm">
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
        <h1 className="font-headline text-headline-lg text-light-on-surface text-balance">
          AMC MasterFLO — Project Details
        </h1>
        <p className="font-title text-body-md italic text-light-on-surface-variant max-w-prose text-pretty">
          Australian Medical Council (AMC 1 &amp; AMC 2) QBank, Flashcards &amp; Clinical
          OSCE web application.
        </p>
      </header>

      {/* Key Platform Figures */}
      <section
        className="grid grid-cols-1 md:grid-cols-3 items-stretch gap-gutter-md"
        aria-label="Platform highlights"
      >
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              AMC 1 QBank
            </h2>
            <span className="font-label text-label-sm text-light-secondary">
              Pass 250/500
            </span>
          </header>
          <div className="flex flex-col gap-gutter-xs">
            <p className="font-mono text-mono-lg text-light-primary tabular-nums">
              {MCQ_QUESTIONS.length} + AI Fresh
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              10 reference books • {QUESTION_PATTERNS.length} AMC patterns • non-repeating
            </p>
          </div>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              AMC 2 Clinical
            </h2>
            <span className="font-label text-label-sm text-light-secondary">
              Pass 9/14
            </span>
          </header>
          <div className="flex flex-col gap-gutter-xs">
            <p className="font-mono text-mono-lg text-light-primary tabular-nums">
              {OSCE_STATIONS.length} OSCE Stations
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              GP, ED, Paeds, Psych &amp; O&amp;G (2m + 8m timers)
            </p>
          </div>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant">
              Flashcards &amp; SRS
            </h2>
            <span className="font-label text-label-sm text-light-secondary">
              FSRS + SM-2
            </span>
          </header>
          <div className="flex flex-col gap-gutter-xs">
            <p className="font-mono text-mono-lg text-light-primary tabular-nums">
              {FLASHCARDS.length} Active Cards
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Spaced repetition + freeze-protected streaks
            </p>
          </div>
        </article>
      </section>

      {/* Architecture & Study Modules */}
      <section
        className="grid grid-cols-1 md:grid-cols-2 items-stretch gap-gutter-md"
        aria-label="Core modules"
      >
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded p-gutter-lg flex flex-col gap-gutter-sm">
          <h2 className="font-title text-title-lg text-light-on-surface">
            Australian Guidelines &amp; Reference Books
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
            Questions are mapped to eTG, RACGP Red Book, AMH, and RCH guidelines alongside
            10 dedicated reference book tracks, led by FREE access to John Murtagh&apos;s
            General Practice (9th Edn) covering the 5-question Safe Diagnostic Strategy,
            Red Flags, and Seven Masquerades.
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded p-gutter-lg flex flex-col gap-gutter-sm">
          <h2 className="font-title text-title-lg text-light-on-surface">
            Adaptive Plan &amp; Dual-Algorithm SRS
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
            Combines a Daily 20 Unseen-First Mix (previous-years yield with freeze-protected
            streaks that reset after freezes run out) and an SRS Due Queue powered by
            FSRS + SM-2. Weak topics below 60% are surfaced automatically as you practise.
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded p-gutter-lg flex flex-col gap-gutter-sm">
          <h2 className="font-title text-title-lg text-light-on-surface">
            Voice + Text OSCE &amp; Marking Guides
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
            Includes {OSCE_STATIONS.length} live interactive AMC 2 stations (GP, Cardiology/ED,
            Paediatrics, Psychiatry, and O&amp;G) with 2-minute reading and 8-minute
            assessment timers, browser voice dictation, simulated patient chat, and
            structured marking guides.
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded p-gutter-lg flex flex-col gap-gutter-sm">
          <h2 className="font-title text-title-lg text-light-on-surface">
            Email Accounts &amp; Cloud Sync
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
            Protected by email-and-password accounts with email confirmation, password reset,
            and persistent sign-in until you choose Sign Out. Existing browser progress
            carries over automatically to Firestore, and new accounts start clean at 0/500
            AMC 1, 0/{OSCE_STATIONS.length} AMC 2, and 0d streak.
          </p>
        </article>
      </section>
    </div>
  );
}
