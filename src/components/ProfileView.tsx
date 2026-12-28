import { useState } from 'react';
import type { AccountProgress } from '../types';

interface ProfileViewProps {
  email: string;
  displayName?: string | null;
  photoURL?: string | null;
  isGoogleUser: boolean;
  syncError: string | null;
  account: AccountProgress;
  onGoogleSignIn: () => Promise<void>;
  onSignOut: () => void;
}

export function ProfileView({
  email,
  displayName,
  photoURL,
  isGoogleUser,
  syncError,
  account,
  onGoogleSignIn,
  onSignOut,
}: ProfileViewProps) {
  const answeredCount = Object.keys(account.answeredMap).length;
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const handleGoogleConnect = async () => {
    if (busy) return;
    setAuthError(null);
    setBusy(true);
    try {
      await onGoogleSignIn();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Google sign-in was closed before completing.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Browser blocked the sign-in popup. Please allow popups and try again.');
      } else {
        setAuthError(
          err instanceof Error ? err.message : 'Unable to sign in with Google right now.'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="flex flex-col gap-gutter-lg">
      <header className="flex flex-col gap-gutter-xs">
        <h1 className="font-headline text-headline-lg text-light-on-surface">
          Account &amp; Session
        </h1>
        <p className="font-title text-body-md text-light-on-surface-variant">
          Manage your Google account and study progress sync.
        </p>
      </header>

      <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-sm p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md">
            {isGoogleUser && photoURL ? (
              <img
                src={photoURL}
                alt={displayName || email}
                className="w-12 h-12 rounded-full border border-light-outline-variant object-cover shrink-0"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center font-title text-title-lg shrink-0">
                {(displayName || email).charAt(0).toUpperCase()}
              </div>
            )}
            <div className="flex flex-col gap-0.5">
              <h2 className="font-title text-title-lg text-light-on-surface">
                {isGoogleUser && displayName ? displayName : email}
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant">
                {isGoogleUser
                  ? `${email} • Signed in with Google • Cloud sync active`
                  : 'Signed in via Email OTP • Active study session'}
              </p>
            </div>
          </div>

          {!isGoogleUser && (
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleConnect}
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-2.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low transition-colors duration-state-change disabled:opacity-60 whitespace-nowrap"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              <span>{busy ? 'Connecting...' : 'Sign in with Google to Sync'}</span>
            </button>
          )}
        </div>

        {(authError || syncError) && (
          <p
            role="alert"
            className="font-body text-body-sm text-light-error bg-light-error-container/50 rounded px-gutter-md py-gutter-sm"
          >
            {authError || syncError}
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
