import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { AppShell } from './components/AppShell';
import { BooksView } from './components/BooksView';
import { DashboardView } from './components/DashboardView';
import { FlashcardsView } from './components/FlashcardsView';
import { OsceView } from './components/OsceView';
import { ProfileView } from './components/ProfileView';
import { ProjectDetailsView } from './components/ProjectDetailsView';
import { QBankView } from './components/QBankView';
import { SignInView } from './components/SignInView';
import { auth } from './lib/firebase';
import {
  loadCloudAccount,
  saveCloudAnswer,
  saveCloudProfile,
  saveCloudSrsItem,
} from './lib/firestoreSync';
import {
  addXp,
  createEmptyAccount,
  getActiveAccount,
  loadStorageState,
  recordMcqAnswer,
  saveStorageState,
  scheduleSrsItem,
  withActiveAccount,
} from './lib/storage';
import type {
  AccountProgress,
  AppStorageState,
  OptionLetter,
  RouteId,
  SrsRating,
} from './types';

function extractErrorMessage(err: unknown): string {
  if (err instanceof Error) {
    try {
      const parsed = JSON.parse(err.message) as { error?: string };
      if (parsed?.error) return parsed.error;
    } catch {
      return err.message;
    }
    return err.message;
  }
  return 'Cloud sync failed. Changes are kept locally in this browser.';
}

export default function App() {
  const [storage, setStorage] = useState<AppStorageState>(() => loadStorageState());
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [route, setRoute] = useState<RouteId>(() =>
    storage.isAuthenticated ? 'home' : 'signin'
  );
  const [qbankTrackFilter, setQbankTrackFilter] = useState<string | null>(null);
  const [qbankTitle, setQbankTitle] = useState('AMC 1 Tutor Mode — Daily 20 Fresh Mix');

  // Auth readiness gate & Firestore hydration
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      setSyncError(null);

      if (!user) return;

      try {
        const cloudAccount = await loadCloudAccount(user);
        const email = user.email || storage.email;
        setStorage((prev) => {
          const next: AppStorageState = {
            email,
            isAuthenticated: true,
            xp: cloudAccount.xp,
            streak: cloudAccount.streak,
            accounts: {
              ...prev.accounts,
              [email]: cloudAccount,
            },
          };
          saveStorageState(next);
          return next;
        });
      } catch (err) {
        setSyncError(extractErrorMessage(err));
      }
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const account = getActiveAccount(storage);
  const effectiveEmail = firebaseUser?.email || storage.email;

  const navigate = useCallback((next: RouteId) => {
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const syncProfileToCloud = useCallback(
    (nextAccount: AccountProgress) => {
      if (!firebaseUser) return;
      void saveCloudProfile(firebaseUser, nextAccount).catch((err) => {
        setSyncError(extractErrorMessage(err));
      });
    },
    [firebaseUser]
  );

  const handleStartDaily20 = useCallback(() => {
    setQbankTrackFilter(null);
    setQbankTitle('AMC 1 Tutor Mode — Daily 20 Fresh Mix');
    navigate('qbank');
  }, [navigate]);

  const handleOpenTrack = useCallback(
    (trackId: string, title: string, destination: 'qbank' | 'amc2') => {
      if (destination === 'amc2') {
        navigate('amc2');
        return;
      }
      setQbankTrackFilter(trackId);
      setQbankTitle(title);
      navigate('qbank');
    },
    [navigate]
  );

  const handleToggleTodayGoal = useCallback(() => {
    setStorage((prev) => {
      const next = withActiveAccount(prev, (acct) => {
        if (acct.todayXp < 50) {
          const delta = 50 - acct.todayXp;
          return addXp(acct, delta);
        }
        return {
          ...acct,
          xp: Math.max(0, acct.xp - acct.todayXp),
          todayXp: 0,
          streak: 0,
        };
      });
      syncProfileToCloud(getActiveAccount(next));
      return next;
    });
  }, [syncProfileToCloud]);

  const handleAnswerQuestion = useCallback(
    (
      questionId: string,
      trackId: string,
      specialty: string,
      selected: OptionLetter,
      correct: boolean
    ) => {
      setStorage((prev) => {
        const next = withActiveAccount(prev, (acct) =>
          recordMcqAnswer(acct, questionId, trackId, specialty, selected, correct)
        );
        syncProfileToCloud(getActiveAccount(next));
        return next;
      });
      if (firebaseUser) {
        void saveCloudAnswer(
          firebaseUser,
          questionId,
          trackId,
          specialty,
          selected,
          correct
        ).catch((err) => {
          setSyncError(extractErrorMessage(err));
        });
      }
    },
    [firebaseUser, syncProfileToCloud]
  );

  const handleToggleFlag = useCallback(
    (questionId: string) => {
      setStorage((prev) => {
        const next = withActiveAccount(prev, (acct) => {
          const exists = acct.flaggedIds.includes(questionId);
          return {
            ...acct,
            flaggedIds: exists
              ? acct.flaggedIds.filter((id) => id !== questionId)
              : [...acct.flaggedIds, questionId],
          };
        });
        syncProfileToCloud(getActiveAccount(next));
        return next;
      });
    },
    [syncProfileToCloud]
  );

  const handleScheduleSrs = useCallback(
    (itemId: string, label: string, rating: SrsRating) => {
      const daysByRating: Record<SrsRating, number> = {
        Again: 1,
        Hard: 2,
        Good: 4,
        Easy: 7,
      };
      const intervalDays = daysByRating[rating];
      const dueAt = new Date(Date.now() + intervalDays * 86400000).toISOString();

      setStorage((prev) =>
        withActiveAccount(prev, (acct) => scheduleSrsItem(acct, itemId, label, rating))
      );

      if (firebaseUser) {
        void saveCloudSrsItem(
          firebaseUser,
          itemId,
          label,
          rating,
          intervalDays,
          dueAt
        ).catch((err) => {
          setSyncError(extractErrorMessage(err));
        });
      }
    },
    [firebaseUser]
  );

  const handleRateCard = useCallback(
    (cardId: string, label: string, rating: SrsRating) => {
      const daysByRating: Record<SrsRating, number> = {
        Again: 1,
        Hard: 2,
        Good: 4,
        Easy: 7,
      };
      const intervalDays = daysByRating[rating];
      const dueAt = new Date(Date.now() + intervalDays * 86400000).toISOString();

      setStorage((prev) => {
        const next = withActiveAccount(prev, (acct) => {
          const scheduled = scheduleSrsItem(acct, cardId, label, rating);
          const withReview = {
            ...scheduled,
            reviewedCards: scheduled.reviewedCards + 1,
          };
          return addXp(withReview, 5);
        });
        syncProfileToCloud(getActiveAccount(next));
        return next;
      });

      if (firebaseUser) {
        void saveCloudSrsItem(
          firebaseUser,
          cardId,
          label,
          rating,
          intervalDays,
          dueAt
        ).catch((err) => {
          setSyncError(extractErrorMessage(err));
        });
      }
    },
    [firebaseUser, syncProfileToCloud]
  );

  const handleCompleteStation = useCallback(
    (stationId: string) => {
      setStorage((prev) => {
        const next = withActiveAccount(prev, (acct) => {
          if (acct.completedStationIds.includes(stationId)) return acct;
          return addXp(
            {
              ...acct,
              completedStationIds: [...acct.completedStationIds, stationId],
            },
            25
          );
        });
        syncProfileToCloud(getActiveAccount(next));
        return next;
      });
    },
    [syncProfileToCloud]
  );

  const handleSignOut = useCallback(async () => {
    if (firebaseUser) {
      await signOut(auth).catch(() => {});
    }
    setFirebaseUser(null);
    setSyncError(null);
    setStorage((prev) => {
      const next: AppStorageState = {
        ...prev,
        isAuthenticated: false,
      };
      saveStorageState(next);
      return next;
    });
    navigate('signin');
  }, [firebaseUser, navigate]);

  const handleOtpVerified = useCallback((email: string) => {
    setStorage((prev) => {
      const normalized = email.trim();
      const existing = prev.accounts[normalized] ?? createEmptyAccount();
      const next: AppStorageState = {
        email: normalized,
        isAuthenticated: true,
        xp: existing.xp,
        streak: existing.streak,
        accounts: {
          ...prev.accounts,
          [normalized]: existing,
        },
      };
      saveStorageState(next);
      return next;
    });
  }, []);

  if (!authReady) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-light-background text-light-on-surface font-body">
        <p className="font-title text-title-md italic text-light-on-surface-variant">
          Loading AMC MasterFLO...
        </p>
      </main>
    );
  }

  if (route === 'signin') {
    return (
      <SignInView
        initialEmail={effectiveEmail}
        onVerified={handleOtpVerified}
        onGoogleSuccess={() => navigate('home')}
        onOpenApp={() => navigate('home')}
      />
    );
  }

  return (
    <AppShell
      activeRoute={route}
      onNavigate={navigate}
      xp={account.xp}
      streak={account.todayXp >= 50 ? Math.max(1, account.streak || 1) : account.streak || 0}
      email={effectiveEmail}
    >
      {syncError && (
        <div
          role="alert"
          className="rounded bg-light-error-container/60 text-light-on-error-container px-gutter-md py-gutter-sm font-body text-body-sm"
        >
          Cloud sync issue: {syncError}
        </div>
      )}

      {route === 'home' && (
        <DashboardView
          account={account}
          onNavigate={navigate}
          onStartDaily20={handleStartDaily20}
          onToggleTodayGoal={handleToggleTodayGoal}
        />
      )}

      {route === 'qbank' && (
        <QBankView
          account={account}
          trackFilter={qbankTrackFilter}
          sessionTitle={qbankTitle}
          onClearTrackFilter={handleStartDaily20}
          onNavigate={navigate}
          onAnswerQuestion={handleAnswerQuestion}
          onToggleFlag={handleToggleFlag}
          onScheduleSrs={handleScheduleSrs}
        />
      )}

      {route === 'flashcards' && (
        <FlashcardsView onNavigate={navigate} onRateCard={handleRateCard} />
      )}

      {route === 'books' && (
        <BooksView
          account={account}
          onNavigate={navigate}
          onOpenTrack={handleOpenTrack}
        />
      )}

      {route === 'amc2' && (
        <OsceView
          account={account}
          onNavigate={navigate}
          onCompleteStation={handleCompleteStation}
        />
      )}

      {route === 'details' && <ProjectDetailsView onNavigate={navigate} />}

      {route === 'profile' && (
        <ProfileView
          email={effectiveEmail}
          isGoogleSynced={Boolean(firebaseUser)}
          displayName={firebaseUser?.displayName}
          account={account}
          syncError={syncError}
          onSignOut={handleSignOut}
        />
      )}
    </AppShell>
  );
}
