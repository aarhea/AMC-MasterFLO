import type { AccountProgress } from '../types';

interface ProfileViewProps {
  email: string;
  account: AccountProgress;
  onSignOut: () => void;
}

export function ProfileView({ email, account, onSignOut }: ProfileViewProps) {
  const answeredCount = Object.keys(account.answeredMap).length;

  return (
    <section className="flex flex-col gap-gutter-lg">
      <header className="flex flex-col gap-gutter-xs">
        <h1 className="font-headline text-headline-lg text-light-on-surface">
          Account &amp; Session
        </h1>
        <p className="font-title text-body-md italic text-light-on-surface-variant">
          Manage your Email OTP sign-in session.
        </p>
      </header>

      <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h2 className="font-title text-title-lg text-light-on-surface">{email}</h2>
          <p className="font-body text-body-md italic text-light-on-surface-variant">
            Signed in via Email OTP • Active study session
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md pt-gutter-sm border-t border-light-outline-variant">
          <div className="flex flex-col gap-0.5">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Total XP
            </span>
            <span className="font-mono text-mono-lg text-light-primary tabular-nums">
              {account.xp}
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              MCQs Answered
            </span>
            <span className="font-mono text-mono-lg text-light-primary tabular-nums">
              {answeredCount}
            </span>
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              OSCE Stations Logged
            </span>
            <span className="font-mono text-mono-lg text-light-primary tabular-nums">
              {account.completedStationIds.length}/14
            </span>
          </div>
        </div>

        <div className="pt-gutter-xs">
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-lg transition-colors duration-state-change hover:bg-light-surface-container-low"
          >
            <span>Sign Out This Device</span>
          </button>
        </div>
      </article>
    </section>
  );
}
