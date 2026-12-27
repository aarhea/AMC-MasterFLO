import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import type { AccountProgress } from '../types';

interface ProfileViewProps {
  email: string;
  isGoogleSynced: boolean;
  displayName?: string | null;
  account: AccountProgress;
  syncError?: string | null;
  onSignOut: () => void;
}

export function ProfileView({
  email,
  isGoogleSynced,
  displayName,
  account,
  syncError,
  onSignOut,
}: ProfileViewProps) {
  const [googleLoading, setGoogleLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const answeredCount = Object.keys(account.answeredMap).length;

  const handleConnectGoogle = async () => {
    setAuthError(null);
    setGoogleLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Google sign-in popup was closed.');
      } else {
        setAuthError(
          err instanceof Error ? err.message : 'Unable to sign in with Google right now.'
        );
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <section className="flex flex-col gap-gutter-lg">
      <header className="flex flex-col gap-gutter-xs">
        <h1 className="font-headline text-headline-lg text-light-on-surface">
          Account &amp; Session
        </h1>
        <p className="font-title text-body-md italic text-light-on-surface-variant">
          Manage your Google Sign-In cloud sync and study session.
        </p>
      </header>

      <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
          <div className="flex flex-col gap-gutter-xs">
            <h2 className="font-title text-title-lg text-light-on-surface">
              {displayName ? `${displayName} (${email})` : email}
            </h2>
            <p className="font-body text-body-md italic text-light-on-surface-variant">
              {isGoogleSynced
                ? 'Signed in with Google • Progress synced to Cloud Firestore'
                : 'Local browser preview • Sign in with Google to retain progress across devices'}
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-full font-label text-label-sm w-fit whitespace-nowrap ${
              isGoogleSynced
                ? 'bg-success-container text-on-success-container'
                : 'bg-streak-container text-on-streak-container'
            }`}
          >
            {isGoogleSynced ? 'Cloud Sync Active' : 'Local Only'}
          </span>
        </div>

        {(syncError || authError) && (
          <p
            role="alert"
            className="font-body text-body-sm text-light-error bg-light-error-container/50 rounded px-gutter-md py-gutter-sm"
          >
            {syncError || authError}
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
              {account.completedStationIds.length}/14
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm pt-gutter-xs">
          {!isGoogleSynced && (
            <button
              type="button"
              disabled={googleLoading}
              onClick={handleConnectGoogle}
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded bg-light-primary text-light-on-primary font-label text-label-lg transition-colors duration-state-change hover:bg-light-primary-container disabled:opacity-60"
            >
              <span>{googleLoading ? 'Connecting...' : 'Sign in with Google'}</span>
            </button>
          )}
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
