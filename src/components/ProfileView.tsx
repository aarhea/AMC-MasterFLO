import { useState } from 'react';
import { OSCE_STATIONS } from '../data/osceStations';
import { formatAuthError, sendResetPasswordEmail } from '../lib/firebase';
import type { AccountProgress } from '../types';

interface ProfileViewProps {
  email: string;
  displayName?: string | null;
  emailVerified: boolean;
  syncError: string | null;
  account: AccountProgress;
  onSignOut: () => void;
}

export function ProfileView({
  email,
  displayName,
  emailVerified,
  syncError,
  account,
  onSignOut,
}: ProfileViewProps) {
  const answeredCount = Object.keys(account.answeredMap).length;
  const [resetBusy, setResetBusy] = useState(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);

  const handlePasswordReset = async () => {
    if (!email || resetBusy) return;
    setResetBusy(true);
    setResetNotice(null);
    setResetError(null);
    try {
      await sendResetPasswordEmail(email);
      setResetNotice(`Password reset email sent to ${email}.`);
    } catch (err: unknown) {
      setResetError(formatAuthError(err));
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <section className="flex flex-col gap-gutter-lg">
      <header className="flex flex-col gap-gutter-xs">
        <h1 className="font-headline text-headline-lg text-light-on-surface">
          Account &amp; Session
        </h1>
        <p className="font-title text-body-md text-light-on-surface-variant">
          Manage your email account, password reset, and study progress.
        </p>
      </header>

      <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-sm p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md">
            <div className="w-12 h-12 rounded-full bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center font-title text-title-lg shrink-0">
              {(displayName || email || 'U').charAt(0).toUpperCase()}
            </div>
            <div className="flex flex-col gap-0.5">
              <h2 className="font-title text-title-lg text-light-on-surface">
                {displayName || email}
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant">
                {displayName ? `${email} • ` : ''}
                {emailVerified ? 'Verified email • Cloud sync active' : 'Email verification pending'}
              </p>
            </div>
          </div>
        </div>

        {(syncError || resetError) && (
          <p
            role="alert"
            className="font-body text-body-sm text-light-error bg-light-error-container/50 rounded px-gutter-md py-gutter-sm"
          >
            {syncError || resetError}
          </p>
        )}

        {resetNotice && (
          <p className="font-body text-body-sm text-on-success-container bg-success-container/70 rounded px-gutter-md py-gutter-sm">
            {resetNotice}
          </p>
        )}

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
              {account.completedStationIds.length}/{OSCE_STATIONS.length}
            </span>
          </div>
        </div>

        <div className="pt-gutter-xs flex flex-wrap items-center gap-gutter-sm">
          <button
            type="button"
            disabled={resetBusy}
            onClick={handlePasswordReset}
            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-label text-label-md transition-colors duration-state-change hover:bg-light-surface-container disabled:opacity-60"
          >
            <span>{resetBusy ? 'Sending...' : 'Send Password Reset Email'}</span>
          </button>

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
