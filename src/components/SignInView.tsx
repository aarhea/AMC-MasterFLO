import { type FormEvent, useState } from 'react';
import { DEFAULT_EMAIL } from '../lib/storage';

interface SignInViewProps {
  initialEmail: string;
  onVerified: (email: string) => void;
  onGoogleSignIn: () => Promise<void>;
  onOpenApp: () => void;
}

export function SignInView({
  initialEmail,
  onVerified,
  onGoogleSignIn,
  onOpenApp,
}: SignInViewProps) {
  const [email, setEmail] = useState(initialEmail || DEFAULT_EMAIL);
  const [otp, setOtp] = useState('');
  const [awaitingOtp, setAwaitingOtp] = useState(false);
  const [verified, setVerified] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleClick = async () => {
    if (googleBusy) return;
    setError(null);
    setGoogleBusy(true);
    try {
      await onGoogleSignIn();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user') {
        setError('Google sign-in was closed before completing.');
      } else if (code === 'auth/popup-blocked') {
        setError('Browser blocked the sign-in popup. Please allow popups and try again.');
      } else {
        setError(
          err instanceof Error ? err.message : 'Unable to sign in with Google right now.'
        );
      }
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!awaitingOtp) {
      const trimmed = email.trim();
      if (!trimmed || !trimmed.includes('@')) {
        setError('Enter a valid email address.');
        return;
      }
      setAwaitingOtp(true);
      return;
    }

    const trimmedOtp = otp.trim();
    if (!/^\d{6}$/.test(trimmedOtp)) {
      setError('Enter a valid 6-digit OTP.');
      return;
    }

    onVerified(email.trim());
    setVerified(true);
  };

  const handleResetEmail = () => {
    setAwaitingOtp(false);
    setVerified(false);
    setOtp('');
    setError(null);
  };

  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-light-background text-light-on-surface font-body px-gutter-lg py-section">
      <div className="w-full max-w-md flex flex-col gap-gutter-lg">
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-sm p-gutter-xl flex flex-col gap-gutter-lg">
          <header className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-md text-light-primary text-balance">
              AMC MasterFLO
            </h1>
            <p className="font-title text-body-md text-light-on-surface-variant text-pretty">
              Sign in with Google to save and sync your progress across devices.
            </p>
          </header>

          {/* Primary Google Sign-In */}
          <button
            type="button"
            disabled={googleBusy}
            onClick={handleGoogleClick}
            className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-lg hover:bg-light-surface-container-low transition-colors duration-state-change disabled:opacity-60"
          >
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
            <span>{googleBusy ? 'Signing in with Google...' : 'Continue with Google'}</span>
          </button>

          <div className="flex items-center gap-gutter-sm">
            <div className="flex-1 h-px bg-light-outline-variant" />
            <span className="font-label text-label-sm text-light-on-surface-variant">
              or Email OTP
            </span>
            <div className="flex-1 h-px bg-light-outline-variant" />
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md" noValidate>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface">
                Email Address
              </span>
              <div className="relative flex items-center">
                <span
                  className="material-symbols-outlined text-title-lg text-light-on-surface-variant absolute left-3 pointer-events-none"
                  aria-hidden="true"
                >
                  mail
                </span>
                <input
                  type="email"
                  value={email}
                  disabled={awaitingOtp}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="candidate@amcprep.org.au"
                  inputMode="email"
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-gutter-md py-3 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-secondary focus:ring-2 focus:ring-light-secondary/20 focus:outline-none disabled:bg-light-surface-container-low disabled:text-light-on-surface-variant"
                />
              </div>
            </label>

            {awaitingOtp && (
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">
                  6-Digit Email OTP
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  autoFocus
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456"
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-3 font-mono text-body-lg text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-secondary focus:ring-2 focus:ring-light-secondary/20 focus:outline-none tabular-nums"
                />
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  Any 6 digits accepted for local study mode.
                </span>
              </label>
            )}

            {error && (
              <p
                role="alert"
                className="font-body text-body-sm text-light-error bg-light-error-container/50 rounded px-gutter-md py-gutter-sm"
              >
                {error}
              </p>
            )}

            {verified && (
              <div className="bg-success-container text-on-success-container rounded p-gutter-md flex flex-col gap-gutter-xs">
                <span className="font-label text-label-lg">
                  OTP Verified — Session Active
                </span>
                <p className="font-body text-body-sm">
                  Your study app session is ready.
                </p>
                <button
                  type="button"
                  onClick={onOpenApp}
                  className="mt-gutter-xs inline-flex items-center justify-center gap-1.5 px-gutter-md py-2 rounded bg-success text-on-success font-label text-label-md hover:opacity-90 transition-opacity duration-state-change w-fit"
                >
                  <span>Open Study App</span>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    arrow_forward
                  </span>
                </button>
              </div>
            )}

            {!verified && (
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 rounded bg-light-primary text-light-on-primary font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary focus-visible:ring-offset-2"
              >
                <span>
                  {awaitingOtp ? 'Verify OTP & Open App' : 'Send 6-Digit Email OTP'}
                </span>
              </button>
            )}

            {awaitingOtp && (
              <button
                type="button"
                onClick={handleResetEmail}
                className="inline-flex items-center justify-center py-gutter-xs font-label text-label-md text-light-secondary hover:underline"
              >
                <span>Use a different email address</span>
              </button>
            )}
          </form>

          <footer className="pt-gutter-sm border-t border-light-outline-variant">
            <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
              Google Sign-In saves your XP, streaks, answered MCQs, and generated questions to the cloud.
            </p>
          </footer>
        </article>

        <p className="font-body text-body-sm text-light-on-surface-variant text-center text-pretty px-gutter-md">
          For exam preparation only. Not medical advice. Always follow current Australian
          guidelines and your supervising clinicians.
        </p>
      </div>
    </main>
  );
}
