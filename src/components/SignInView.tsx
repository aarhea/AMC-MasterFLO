import { type FormEvent, useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import { DEFAULT_EMAIL } from '../lib/storage';

interface SignInViewProps {
  initialEmail: string;
  onVerified: (email: string) => void;
  onGoogleSuccess: () => void;
  onOpenApp: () => void;
}

export function SignInView({
  initialEmail,
  onVerified,
  onGoogleSuccess,
  onOpenApp,
}: SignInViewProps) {
  const [email, setEmail] = useState(initialEmail || DEFAULT_EMAIL);
  const [otp, setOtp] = useState('');
  const [awaitingOtp, setAwaitingOtp] = useState(false);
  const [verified, setVerified] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      onGoogleSuccess();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setError('Google sign-in popup was closed before finishing.');
      } else if (code === 'auth/popup-blocked') {
        setError('Browser blocked the sign-in popup. Please allow popups and try again.');
      } else {
        setError(
          err instanceof Error ? err.message : 'Unable to sign in with Google right now.'
        );
      }
    } finally {
      setGoogleLoading(false);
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
        <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-lg">
          <header className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-md text-light-primary text-balance">
              AMC MasterFLO
            </h1>
            <p className="font-title text-body-md italic text-light-on-surface-variant text-pretty">
              Sign in with Google to save and sync your study progress across devices.
            </p>
          </header>

          {/* Primary Google Sign-In (Firebase Auth + Cloud Firestore) */}
          <div className="flex flex-col gap-gutter-xs">
            <button
              type="button"
              disabled={googleLoading}
              onClick={handleGoogleSignIn}
              className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-lg transition-colors duration-state-change hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary focus-visible:ring-offset-2 disabled:opacity-60"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
              <span>{googleLoading ? 'Signing in...' : 'Continue with Google'}</span>
            </button>
            <p className="font-body text-body-sm text-light-on-surface-variant text-center">
              Cloud sync enabled • Retains XP, streaks, MCQs, SRS &amp; OSCE progress
            </p>
          </div>

          <div className="flex items-center gap-gutter-sm" role="separator">
            <span className="flex-1 h-px bg-light-outline-variant" />
            <span className="font-label text-label-sm text-light-on-surface-variant">
              or local preview
            </span>
            <span className="flex-1 h-px bg-light-outline-variant" />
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
              <span className="font-body text-body-sm text-light-on-surface-variant">
                Local browser preview only (does not sync across devices).
              </span>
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
                  Any 6 digits accepted in local preview mode.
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
                  OTP Verified — Local Session Active
                </span>
                <p className="font-body text-body-sm italic">
                  Your study app session is saved in this browser.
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
            <p className="font-body text-body-sm italic text-light-on-surface-variant text-pretty">
              New accounts start from scratch (0/500 AMC 1, 0/14 AMC 2, 0d streak).
            </p>
          </footer>
        </article>

        <p className="font-body text-body-sm italic text-light-on-surface-variant text-center text-pretty px-gutter-md">
          For exam preparation only. Not medical advice. Always follow current Australian
          guidelines and your supervising clinicians.
        </p>
      </div>
    </main>
  );
}
