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
import { auth, signInWithGoogle, signOutFirebase } from './lib/firebase';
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
  McqQuestion,
  OptionLetter,
  RouteId,
  SrsRating,
} from './types';

export default function App() {
  const [storage, setStorage] = useState<AppStorageState>(() => loadStorageState());
  const [route, setRoute] = useState<RouteId>(() =>
    storage.isAuthenticated ? 'home' : 'signin'
  );
  const [qbankTrackFilter, setQbankTrackFilter] = useState<string | null>(null);
  const [qbankTitle, setQbankTitle] = useState('AMC 1 Tutor Mode — Unseen-First Mix');

  const [fbUser, setFbUser] = useState<User | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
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
    if (hydratedUidRef.current !== user.uid) return;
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
      } catch (err: unknown) {
        setSyncError(
          err instanceof Error ? 'Cloud sync paused — retrying on next change.' : 'Cloud sync error.'
        );
      }
    }, 1200);
  }, []);

  // Auth listener: hydrate & non-destructively merge local progress with Firestore
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFbUser(user);
      setSyncError(null);

      if (!user) {
        hydratedUidRef.current = null;
        cloudDocExistsRef.current = false;
        return;
      }

      if (hydratedUidRef.current === user.uid) return;

      const emailKey = (user.email || storage.email || 'google-user').trim();
      const localAcct = getActiveAccount(latestStorageRef.current);

      try {
        const cloud = await loadCloudUserData(user.uid);
        cloudDocExistsRef.current = cloud.exists;
        const merged = cloud.exists
          ? mergeAccountProgress(localAcct, cloud.progress)
          : localAcct;

        if (!cloud.exists) {
          await createCloudUserProgress(user, merged);
          cloudDocExistsRef.current = true;
        } else if (
          merged.xp > cloud.progress.xp ||
          Object.keys(merged.answeredMap).length > Object.keys(cloud.progress.answeredMap).length ||
          merged.completedStationIds.length > cloud.progress.completedStationIds.length ||
          merged.flaggedIds.length > cloud.progress.flaggedIds.length
        ) {
          await updateCloudUserProgress(user, merged);
        }

        // Persist any local-only generated questions into the subcollection once
        const cloudGenIds = new Set(cloud.progress.generatedQuestions.map((q) => q.id));
        const localOnlyGen = (merged.generatedQuestions ?? []).filter(
          (q) => !cloudGenIds.has(q.id)
        );
        for (const gq of localOnlyGen.slice(0, 20)) {
          await saveCloudGeneratedQuestion(user.uid, gq);
        }

        hydratedUidRef.current = user.uid;

        setStorage((prev) => {
          const next: AppStorageState = {
            email: emailKey,
            isAuthenticated: true,
            xp: merged.xp,
            streak: merged.streak,
            accounts: {
              ...prev.accounts,
              [emailKey]: merged,
            },
          };
          saveStorageState(next);
          return next;
        });
      } catch {
        setSyncError('Signed in with Google, but could not load cloud progress yet.');
      }
    });

    return () => {
      unsubscribe();
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, []);

  const updateActiveAccountAndSync = useCallback(
    (updater: (acct: AccountProgress) => AccountProgress) => {
      setStorage((prev) => {
        const next = withActiveAccount(prev, updater);
        if (fbUser) {
          scheduleCloudSync(fbUser, getActiveAccount(next));
        }
        return next;
      });
    },
    [fbUser, scheduleCloudSync]
  );

  const handleStartDaily20 = useCallback(() => {
    setQbankTrackFilter(null);
    setQbankTitle('AMC 1 Tutor Mode — Unseen-First Mix');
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
    updateActiveAccountAndSync((acct) => {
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
      if (fbUser && hydratedUidRef.current === fbUser.uid) {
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
      updateActiveAccountAndSync((acct) => scheduleSrsItem(acct, itemId, label, rating));
    },
    [updateActiveAccountAndSync]
  );

  const handleRateCard = useCallback(
    (cardId: string, label: string, rating: SrsRating) => {
      updateActiveAccountAndSync((acct) => {
        const scheduled = scheduleSrsItem(acct, cardId, label, rating);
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

  const handleGoogleSignIn = useCallback(async () => {
    const user = await signInWithGoogle();
    if (user.email) {
      setStorage((prev) => {
        const emailKey = user.email!.trim();
        const current = prev.accounts[emailKey] ?? getActiveAccount(prev);
        const next: AppStorageState = {
          email: emailKey,
          isAuthenticated: true,
          xp: current.xp,
          streak: current.streak,
          accounts: {
            ...prev.accounts,
            [emailKey]: current,
          },
        };
        saveStorageState(next);
        return next;
      });
    }
    navigate('home');
  }, [navigate]);

  const handleSignOut = useCallback(() => {
    if (fbUser) {
      void signOutFirebase();
    }
    setStorage((prev) => {
      const next: AppStorageState = {
        ...prev,
        isAuthenticated: false,
      };
      saveStorageState(next);
      return next;
    });
    navigate('signin');
  }, [fbUser, navigate]);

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

  if (route === 'signin') {
    return (
      <SignInView
        initialEmail={storage.email}
        onVerified={handleOtpVerified}
        onGoogleSignIn={handleGoogleSignIn}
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
      email={fbUser?.displayName || storage.email}
    >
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
          onAddGeneratedQuestion={handleAddGeneratedQuestion}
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
          email={fbUser?.email || storage.email}
          displayName={fbUser?.displayName}
          photoURL={fbUser?.photoURL}
          isGoogleUser={Boolean(fbUser)}
          syncError={syncError}
          account={account}
          onGoogleSignIn={handleGoogleSignIn}
          onSignOut={handleSignOut}
        />
      )}
    </AppShell>
  );
}
