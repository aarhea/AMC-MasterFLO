import { type FormEvent, useState } from 'react';
import { DEFAULT_EMAIL } from '../lib/storage';

interface SignInViewProps {
  initialEmail: string;
  onVerified: (email: string) => void;
  onOpenApp: () => void;
}

export function SignInView({ initialEmail, onVerified, onOpenApp }: SignInViewProps) {
  const [email, setEmail] = useState(initialEmail || DEFAULT_EMAIL);
  const [otp, setOtp] = useState('');
  const [awaitingOtp, setAwaitingOtp] = useState(false);
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
              Sign in with your email for a 6-digit verification code.
            </p>
          </header>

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
                Mandatory 6-digit OTP is sent on every sign-in.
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
                  OTP Verified — Session Active
                </span>
                <p className="font-body text-body-sm italic">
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
            <p className="font-body text-body-sm italic text-light-on-surface-variant text-pretty">
              New accounts start from scratch (0/500 AMC 1, 0/14 AMC 2, 0d streak). Progress is saved locally in your browser.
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
