import { onAuthStateChanged, type User } from 'firebase/auth';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppShell } from './components/AppShell';
import { BooksView } from './components/BooksView';
import { DashboardView } from './components/DashboardView';
import { FlashcardsView } from './components/FlashcardsView';
import { OsceView } from './components/OsceView';
import { ProfileView } from './components/ProfileView';
import { ProjectDetailsView } from './components/ProjectDetailsView';
import { QBankView } from './components/QBankView';
import { SignInView } from './components/SignInView';
import {
  auth,
  refreshEmailVerification,
  resendVerificationEmail,
  signOutFirebase,
} from './lib/firebase';
import {
  createCloudUserProgress,
  loadCloudUserData,
  mergeAccountProgress,
  saveCloudGeneratedQuestion,
  updateCloudUserProgress,
} from './lib/firestoreSync';
import {
  addGeneratedQuestion,
  addXp,
  getActiveAccount,
  getLegacyLocalProgress,
  loadStorageState,
  reconcileStreakWithNotice,
  recordMcqAnswer,
  saveStorageState,
  scheduleSrsItem,
  toggleTodayGoalState,
  withActiveAccount,
} from './lib/storage';
import type {
  AccountProgress,
  AppStorageState,
  McqQuestion,
  OptionLetter,
  RouteId,
  SrsRating,
} from './types';

export default function App() {
  const [storage, setStorage] = useState<AppStorageState>(() => loadStorageState());
  const [route, setRoute] = useState<RouteId>('home');
  const [qbankTrackFilter, setQbankTrackFilter] = useState<string | null>(null);
  const [qbankSpecialtyFilter, setQbankSpecialtyFilter] = useState<string | null>(null);
  const [qbankTitle, setQbankTitle] = useState('AMC 1 Tutor Mode — Unseen-First Mix');

  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [streakNotice, setStreakNotice] = useState<string | null>(null);

  const cloudDocExistsRef = useRef(false);
  const hydratedUidRef = useRef<string | null>(null);
  const syncTimerRef = useRef<number | null>(null);
  const latestStorageRef = useRef(storage);
  latestStorageRef.current = storage;

  const account = getActiveAccount(storage);

  const navigate = useCallback((next: RouteId) => {
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const scheduleCloudSync = useCallback((user: User, nextAccount: AccountProgress) => {
    if (!user.emailVerified || hydratedUidRef.current !== user.uid) return;
    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(async () => {
      try {
        setSyncError(null);
        if (!cloudDocExistsRef.current) {
          await createCloudUserProgress(user, nextAccount);
          cloudDocExistsRef.current = true;
        } else {
          await updateCloudUserProgress(user, nextAccount);
        }
      } catch {
        setSyncError('Cloud sync paused — will retry on your next study action.');
      }
    }, 1000);
  }, []);

  const hydrateVerifiedUser = useCallback(async (user: User) => {
    if (hydratedUidRef.current === user.uid) return;

    const emailKey = (user.email || user.uid).trim();
    const localLegacy = getLegacyLocalProgress(latestStorageRef.current, emailKey);

    try {
      const cloud = await loadCloudUserData(user.uid);
      cloudDocExistsRef.current = cloud.exists;

      const merged = cloud.exists
        ? mergeAccountProgress(localLegacy, cloud.progress)
        : localLegacy;

      const reconciled = reconcileStreakWithNotice(merged);
      const finalAccount = reconciled.account;
      if (reconciled.notice) {
        setStreakNotice(reconciled.notice);
      }

      if (!cloud.exists) {
        await createCloudUserProgress(user, finalAccount);
        cloudDocExistsRef.current = true;
      } else if (
        reconciled.changed ||
        finalAccount.xp > cloud.progress.xp ||
        Object.keys(finalAccount.answeredMap).length >
          Object.keys(cloud.progress.answeredMap).length ||
        finalAccount.completedStationIds.length > cloud.progress.completedStationIds.length ||
        finalAccount.flaggedIds.length > cloud.progress.flaggedIds.length
      ) {
        await updateCloudUserProgress(user, finalAccount);
      }

      const cloudGenIds = new Set(cloud.progress.generatedQuestions.map((q) => q.id));
      const localOnlyGen = (finalAccount.generatedQuestions ?? []).filter(
        (q) => !cloudGenIds.has(q.id)
      );
      for (const gq of localOnlyGen.slice(0, 20)) {
        await saveCloudGeneratedQuestion(user.uid, gq);
      }

      hydratedUidRef.current = user.uid;
      setSyncError(null);

      setStorage((prev) => {
        const next: AppStorageState = {
          email: emailKey,
          isAuthenticated: true,
          xp: finalAccount.xp,
          streak: finalAccount.streak,
          accounts: {
            ...prev.accounts,
            [emailKey]: finalAccount,
          },
        };
        saveStorageState(next);
        return next;
      });
    } catch {
      // Fall back to carrying over local browser data immediately so study isn't blocked
      const reconciled = reconcileStreakWithNotice(localLegacy);
      if (reconciled.notice) setStreakNotice(reconciled.notice);
      setSyncError('Could not load cloud progress right now. Your progress will sync once reconnected.');
      setStorage((prev) => {
        const next: AppStorageState = {
          email: emailKey,
          isAuthenticated: true,
          xp: reconciled.account.xp,
          streak: reconciled.account.streak,
          accounts: {
            ...prev.accounts,
            [emailKey]: reconciled.account,
          },
        };
        saveStorageState(next);
        return next;
      });
    }
  }, []);

  // Auth listener: never auto-logs in as a demo user, persists returning sessions automatically
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFbUser(user);
      setSyncError(null);

      if (!user) {
        hydratedUidRef.current = null;
        cloudDocExistsRef.current = false;
        setAuthReady(true);
        return;
      }

      if (user.emailVerified) {
        await hydrateVerifiedUser(user);
      }

      setAuthReady(true);
    });

    return () => {
      unsubscribe();
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, [hydrateVerifiedUser]);

  // Reconcile daily XP / streak rollover when returning to the tab on a new day
  useEffect(() => {
    if (!fbUser?.emailVerified) return;

    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      setStorage((prev) => {
        const current = getActiveAccount(prev);
        const reconciled = reconcileStreakWithNotice(current);
        if (!reconciled.changed) return prev;
        if (reconciled.notice) setStreakNotice(reconciled.notice);
        const next = withActiveAccount(prev, () => reconciled.account);
        scheduleCloudSync(fbUser, reconciled.account);
        return next;
      });
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleVisibility);
    };
  }, [fbUser, scheduleCloudSync]);

  const updateActiveAccountAndSync = useCallback(
    (updater: (acct: AccountProgress) => AccountProgress) => {
      setStorage((prev) => {
        const next = withActiveAccount(prev, updater);
        if (fbUser?.emailVerified) {
          scheduleCloudSync(fbUser, getActiveAccount(next));
        }
        return next;
      });
    },
    [fbUser, scheduleCloudSync]
  );

  const handleStartDaily20 = useCallback(() => {
    setQbankTrackFilter(null);
    setQbankSpecialtyFilter(null);
    setQbankTitle('AMC 1 Tutor Mode — Unseen-First Mix');
    navigate('qbank');
  }, [navigate]);

  const handleOpenSpecialty = useCallback(
    (specialty: string) => {
      setQbankTrackFilter(null);
      setQbankSpecialtyFilter(specialty);
      setQbankTitle(`Weak Topic Drill — ${specialty}`);
      navigate('qbank');
    },
    [navigate]
  );

  const handleOpenTrack = useCallback(
    (trackId: string, title: string, destination: 'qbank' | 'amc2') => {
      if (destination === 'amc2') {
        navigate('amc2');
        return;
      }
      setQbankSpecialtyFilter(null);
      setQbankTrackFilter(trackId);
      setQbankTitle(title);
      navigate('qbank');
    },
    [navigate]
  );

  const handleToggleTodayGoal = useCallback(() => {
    updateActiveAccountAndSync((acct) => toggleTodayGoalState(acct));
  }, [updateActiveAccountAndSync]);

  const handleAnswerQuestion = useCallback(
    (
      questionId: string,
      trackId: string,
      specialty: string,
      selected: OptionLetter,
      correct: boolean
    ) => {
      updateActiveAccountAndSync((acct) =>
        recordMcqAnswer(acct, questionId, trackId, specialty, selected, correct)
      );
    },
    [updateActiveAccountAndSync]
  );

  const handleAddGeneratedQuestion = useCallback(
    (question: McqQuestion) => {
      updateActiveAccountAndSync((acct) => addGeneratedQuestion(acct, question));
      if (fbUser?.emailVerified && hydratedUidRef.current === fbUser.uid) {
        void (async () => {
          try {
            if (!cloudDocExistsRef.current) {
              await createCloudUserProgress(fbUser, getActiveAccount(latestStorageRef.current));
              cloudDocExistsRef.current = true;
            }
            await saveCloudGeneratedQuestion(fbUser.uid, question);
          } catch {
            setSyncError('Saved locally — unable to sync generated question right now.');
          }
        })();
      }
    },
    [fbUser, updateActiveAccountAndSync]
  );

  const handleToggleFlag = useCallback(
    (questionId: string) => {
      updateActiveAccountAndSync((acct) => {
        const exists = acct.flaggedIds.includes(questionId);
        return {
          ...acct,
          flaggedIds: exists
            ? acct.flaggedIds.filter((id) => id !== questionId)
            : [...acct.flaggedIds, questionId],
        };
      });
    },
    [updateActiveAccountAndSync]
  );

  const handleScheduleSrs = useCallback(
    (itemId: string, label: string, rating: SrsRating) => {
      updateActiveAccountAndSync((acct) => scheduleSrsItem(acct, itemId, label, rating, 'qbank'));
    },
    [updateActiveAccountAndSync]
  );

  const handleRateCard = useCallback(
    (cardId: string, label: string, rating: SrsRating) => {
      updateActiveAccountAndSync((acct) => {
        const scheduled = scheduleSrsItem(acct, cardId, label, rating, 'flashcard');
        const withReview = {
          ...scheduled,
          reviewedCards: scheduled.reviewedCards + 1,
        };
        return addXp(withReview, 5);
      });
    },
    [updateActiveAccountAndSync]
  );

  const handleCompleteStation = useCallback(
    (stationId: string) => {
      updateActiveAccountAndSync((acct) => {
        if (acct.completedStationIds.includes(stationId)) return acct;
        return addXp(
          {
            ...acct,
            completedStationIds: [...acct.completedStationIds, stationId],
          },
          25
        );
      });
    },
    [updateActiveAccountAndSync]
  );

  const handleResendVerification = useCallback(async () => {
    if (!fbUser) return;
    await resendVerificationEmail(fbUser);
  }, [fbUser]);

  const handleCheckVerification = useCallback(async (): Promise<boolean> => {
    if (!fbUser) return false;
    const updated = await refreshEmailVerification(fbUser);
    if (updated?.emailVerified) {
      setFbUser(updated);
      await hydrateVerifiedUser(updated);
      navigate('home');
      return true;
    }
    return false;
  }, [fbUser, hydrateVerifiedUser, navigate]);

  const handleSignOut = useCallback(async () => {
    if (fbUser) {
      await signOutFirebase();
    }
    setStreakNotice(null);
    setStorage((prev) => {
      const next: AppStorageState = {
        ...prev,
        email: '',
        isAuthenticated: false,
      };
      saveStorageState(next);
      return next;
    });
    setRoute('home');
  }, [fbUser]);

  // Brief boot check so returning signed-in users never flash the login screen
  if (!authReady) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-light-background text-light-on-surface font-body px-gutter-lg">
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md shadow-sm px-gutter-xl py-gutter-lg">
          <p className="font-title text-title-md text-light-primary">
            Loading AMC MasterFLO...
          </p>
        </div>
      </main>
    );
  }

  // Require real email login / sign-up when no user is signed in
  if (!fbUser) {
    return <SignInView />;
  }

  // Require email confirmation before accessing cloud-synced study workspace
  if (!fbUser.emailVerified) {
    return (
      <SignInView
        unverifiedEmail={fbUser.email ?? 'your email'}
        onResendVerification={handleResendVerification}
        onCheckVerification={handleCheckVerification}
        onSignOutUnverified={handleSignOut}
      />
    );
  }

  return (
    <AppShell
      activeRoute={route}
      onNavigate={navigate}
      xp={account.xp}
      streak={account.streak || 0}
      email={fbUser.displayName || fbUser.email || storage.email}
    >
      {route === 'home' && (
        <DashboardView
          account={account}
          streakNotice={streakNotice}
          onNavigate={navigate}
          onStartDaily20={handleStartDaily20}
          onOpenSpecialty={handleOpenSpecialty}
          onToggleTodayGoal={handleToggleTodayGoal}
        />
      )}

      {route === 'qbank' && (
        <QBankView
          account={account}
          trackFilter={qbankTrackFilter}
          specialtyFilter={qbankSpecialtyFilter}
          sessionTitle={qbankTitle}
          onClearTrackFilter={handleStartDaily20}
          onNavigate={navigate}
          onAnswerQuestion={handleAnswerQuestion}
          onAddGeneratedQuestion={handleAddGeneratedQuestion}
          onToggleFlag={handleToggleFlag}
          onScheduleSrs={handleScheduleSrs}
        />
      )}

      {route === 'flashcards' && (
        <FlashcardsView
          account={account}
          onNavigate={navigate}
          onRateCard={handleRateCard}
        />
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
          email={fbUser.email || storage.email}
          displayName={fbUser.displayName}
          emailVerified={fbUser.emailVerified}
          syncError={syncError}
          account={account}
          onSignOut={() => void handleSignOut()}
        />
      )}
    </AppShell>
  );
}
