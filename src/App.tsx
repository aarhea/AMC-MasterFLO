import { useCallback, useState } from 'react';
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
  addXp,
  createEmptyAccount,
  getActiveAccount,
  loadStorageState,
  recordMcqAnswer,
  saveStorageState,
  scheduleSrsItem,
  withActiveAccount,
} from './lib/storage';
import type { AppStorageState, OptionLetter, RouteId, SrsRating } from './types';

export default function App() {
  const [storage, setStorage] = useState<AppStorageState>(() => loadStorageState());
  const [route, setRoute] = useState<RouteId>(() =>
    storage.isAuthenticated ? 'home' : 'signin'
  );
  const [qbankTrackFilter, setQbankTrackFilter] = useState<string | null>(null);
  const [qbankTitle, setQbankTitle] = useState('AMC 1 Tutor Mode — Daily 20 Fresh Mix');

  const account = getActiveAccount(storage);

  const navigate = useCallback((next: RouteId) => {
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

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
    setStorage((prev) =>
      withActiveAccount(prev, (acct) => {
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
      })
    );
  }, []);

  const handleAnswerQuestion = useCallback(
    (
      questionId: string,
      trackId: string,
      specialty: string,
      selected: OptionLetter,
      correct: boolean
    ) => {
      setStorage((prev) =>
        withActiveAccount(prev, (acct) =>
          recordMcqAnswer(acct, questionId, trackId, specialty, selected, correct)
        )
      );
    },
    []
  );

  const handleToggleFlag = useCallback((questionId: string) => {
    setStorage((prev) =>
      withActiveAccount(prev, (acct) => {
        const exists = acct.flaggedIds.includes(questionId);
        return {
          ...acct,
          flaggedIds: exists
            ? acct.flaggedIds.filter((id) => id !== questionId)
            : [...acct.flaggedIds, questionId],
        };
      })
    );
  }, []);

  const handleScheduleSrs = useCallback(
    (itemId: string, label: string, rating: SrsRating) => {
      setStorage((prev) =>
        withActiveAccount(prev, (acct) => scheduleSrsItem(acct, itemId, label, rating))
      );
    },
    []
  );

  const handleRateCard = useCallback(
    (cardId: string, label: string, rating: SrsRating) => {
      setStorage((prev) =>
        withActiveAccount(prev, (acct) => {
          const scheduled = scheduleSrsItem(acct, cardId, label, rating);
          const withReview = {
            ...scheduled,
            reviewedCards: scheduled.reviewedCards + 1,
          };
          return addXp(withReview, 5);
        })
      );
    },
    []
  );

  const handleCompleteStation = useCallback((stationId: string) => {
    setStorage((prev) =>
      withActiveAccount(prev, (acct) => {
        if (acct.completedStationIds.includes(stationId)) return acct;
        return addXp(
          {
            ...acct,
            completedStationIds: [...acct.completedStationIds, stationId],
          },
          25
        );
      })
    );
  }, []);

  const handleSignOut = useCallback(() => {
    setStorage((prev) => {
      const next: AppStorageState = {
        ...prev,
        isAuthenticated: false,
      };
      saveStorageState(next);
      return next;
    });
    navigate('signin');
  }, [navigate]);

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
      email={storage.email}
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
          email={storage.email}
          account={account}
          onSignOut={handleSignOut}
        />
      )}
    </AppShell>
  );
}
