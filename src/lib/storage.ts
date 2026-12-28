import type { AccountProgress, AppStorageState, McqQuestion, OptionLetter, SrsRating } from '../types';

export const STORAGE_KEY = 'amc_masterflo_app_v1';
export const DEFAULT_EMAIL = 'candidate@amcprep.org.au';

export function createEmptyAccount(): AccountProgress {
  return {
    xp: 0,
    todayXp: 0,
    streak: 0,
    freezes: 2,
    lastActiveDate: null,
    completedDays: [],
    answeredMap: {},
    flaggedIds: [],
    srsQueue: [],
    reviewedCards: 0,
    completedStationIds: [],
    topicStats: {},
    bookCompleted: {},
    generatedQuestions: [],
  };
}

export function loadStorageState(): AppStorageState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        email: DEFAULT_EMAIL,
        isAuthenticated: true,
        xp: 0,
        streak: 0,
        accounts: {
          [DEFAULT_EMAIL]: createEmptyAccount(),
        },
      };
    }
    const parsed = JSON.parse(raw) as Partial<AppStorageState>;
    const email = typeof parsed.email === 'string' && parsed.email.trim() ? parsed.email.trim() : DEFAULT_EMAIL;
    const accounts: Record<string, AccountProgress> = parsed.accounts && typeof parsed.accounts === 'object' ? { ...parsed.accounts } : {};
    if (!accounts[email]) {
      const legacy = createEmptyAccount();
      if (typeof parsed.xp === 'number') legacy.xp = parsed.xp;
      if (typeof parsed.xp === 'number') legacy.todayXp = Math.min(50, parsed.xp);
      if (typeof parsed.streak === 'number') legacy.streak = parsed.streak;
      accounts[email] = legacy;
    }
    const activeRaw = accounts[email];
    const active: AccountProgress = {
      ...createEmptyAccount(),
      ...activeRaw,
      generatedQuestions: Array.isArray(activeRaw.generatedQuestions)
        ? activeRaw.generatedQuestions
        : [],
    };
    accounts[email] = active;
    return {
      email,
      isAuthenticated: parsed.isAuthenticated !== false,
      xp: active.xp,
      streak: active.streak,
      accounts,
    };
  } catch {
    return {
      email: DEFAULT_EMAIL,
      isAuthenticated: true,
      xp: 0,
      streak: 0,
      accounts: {
        [DEFAULT_EMAIL]: createEmptyAccount(),
      },
    };
  }
}

export function saveStorageState(state: AppStorageState): void {
  try {
    const active = state.accounts[state.email] ?? createEmptyAccount();
    const payload: AppStorageState = {
      ...state,
      xp: active.xp,
      streak: active.streak,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function getActiveAccount(state: AppStorageState): AccountProgress {
  return state.accounts[state.email] ?? createEmptyAccount();
}

export function withActiveAccount(
  state: AppStorageState,
  updater: (acct: AccountProgress) => AccountProgress
): AppStorageState {
  const current = getActiveAccount(state);
  const nextAccount = updater(current);
  const next: AppStorageState = {
    ...state,
    xp: nextAccount.xp,
    streak: nextAccount.streak,
    accounts: {
      ...state.accounts,
      [state.email]: nextAccount,
    },
  };
  saveStorageState(next);
  return next;
}

export function addXp(acct: AccountProgress, amount: number): AccountProgress {
  const nextXp = acct.xp + amount;
  const nextTodayXp = acct.todayXp + amount;
  const nextStreak = nextTodayXp >= 50 ? Math.max(1, acct.streak || 0) : acct.streak;
  return {
    ...acct,
    xp: nextXp,
    todayXp: nextTodayXp,
    streak: nextStreak,
    lastActiveDate: new Date().toISOString().slice(0, 10),
  };
}

export function recordMcqAnswer(
  acct: AccountProgress,
  questionId: string,
  trackId: string,
  specialty: string,
  selected: OptionLetter,
  correct: boolean
): AccountProgress {
  const alreadyAnswered = Boolean(acct.answeredMap[questionId]);
  const nextAnswered = {
    ...acct.answeredMap,
    [questionId]: {
      selected,
      correct,
      answeredAt: new Date().toISOString(),
    },
  };

  const prevTopic = acct.topicStats[specialty] ?? { specialty, attempted: 0, correct: 0 };
  const nextTopicStats = alreadyAnswered
    ? acct.topicStats
    : {
        ...acct.topicStats,
        [specialty]: {
          specialty,
          attempted: prevTopic.attempted + 1,
          correct: prevTopic.correct + (correct ? 1 : 0),
        },
      };

  const nextBookCompleted = alreadyAnswered
    ? acct.bookCompleted
    : {
        ...acct.bookCompleted,
        [trackId]: (acct.bookCompleted[trackId] ?? 0) + 1,
      };

  const withRecord: AccountProgress = {
    ...acct,
    answeredMap: nextAnswered,
    topicStats: nextTopicStats,
    bookCompleted: nextBookCompleted,
  };

  return addXp(withRecord, 10);
}

export function scheduleSrsItem(
  acct: AccountProgress,
  itemId: string,
  label: string,
  rating: SrsRating
): AccountProgress {
  const daysByRating: Record<SrsRating, number> = {
    Again: 1,
    Hard: 2,
    Good: 4,
    Easy: 7,
  };
  const intervalDays = daysByRating[rating];
  const dueAt = new Date(Date.now() + intervalDays * 86400000).toISOString();
  const filtered = acct.srsQueue.filter((item) => item.itemId !== itemId);
  return {
    ...acct,
    srsQueue: [...filtered, { itemId, label, rating, intervalDays, dueAt }],
  };
}

export function addGeneratedQuestion(
  acct: AccountProgress,
  question: McqQuestion
): AccountProgress {
  const existing = Array.isArray(acct.generatedQuestions) ? acct.generatedQuestions : [];
  if (existing.some((q) => q.id === question.id)) return acct;
  // Cap persisted AI-generated questions at 100 to protect localStorage quota
  const next = [...existing, { ...question, isGenerated: true }].slice(-100);
  return {
    ...acct,
    generatedQuestions: next,
  };
}

export function getProjectedAmc1Score(acct: AccountProgress): number {
  const entries = Object.values(acct.answeredMap);
  if (entries.length === 0) return 0;
  const correctCount = entries.filter((e) => e.correct).length;
  const accuracy = correctCount / entries.length;
  // Scale gradually as candidate answers more items so initial 1/1 doesn't jump to 500
  const confidence = Math.min(1, entries.length / 20);
  const raw = Math.round(accuracy * 360 * confidence + Math.min(140, entries.length * 7));
  return Math.min(500, Math.max(0, raw));
}
