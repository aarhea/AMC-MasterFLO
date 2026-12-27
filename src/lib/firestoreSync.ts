import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { AccountProgress, OptionLetter, SrsQueueItem, SrsRating, TopicStats } from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';
import { createEmptyAccount } from './storage';

const ID_REGEX = /^[a-zA-Z0-9_-]+$/;

function sanitizeId(id: string): string {
  const trimmed = id.trim().slice(0, 128);
  return ID_REGEX.test(trimmed) ? trimmed : trimmed.replace(/[^a-zA-Z0-9_-]/g, '-');
}

function clampInt(val: number, min: number, max: number): number {
  const n = Math.floor(Number.isFinite(val) ? val : 0);
  return Math.max(min, Math.min(max, n));
}

function buildProfilePayload(user: User, acct: AccountProgress) {
  const completedDays = Array.from(new Set(acct.completedDays))
    .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    .slice(0, 7);
  const flaggedIds = Array.from(new Set(acct.flaggedIds))
    .map((id) => sanitizeId(id))
    .filter(Boolean)
    .slice(0, 200);
  const completedStationIds = Array.from(new Set(acct.completedStationIds))
    .map((id) => sanitizeId(id))
    .filter(Boolean)
    .slice(0, 50);

  return {
    uid: sanitizeId(user.uid),
    email: (user.email || '').slice(0, 200),
    displayName: (user.displayName || user.email?.split('@')[0] || 'Candidate').slice(0, 120),
    xp: clampInt(acct.xp, 0, 10000000),
    todayXp: clampInt(acct.todayXp, 0, 50000),
    streak: clampInt(acct.streak, 0, 10000),
    freezes: clampInt(acct.freezes, 0, 30),
    lastActiveDate: (acct.lastActiveDate || '').slice(0, 20),
    completedDays,
    flaggedIds,
    reviewedCards: clampInt(acct.reviewedCards, 0, 1000000),
    completedStationIds,
  };
}

export async function loadCloudAccount(user: User): Promise<AccountProgress> {
  const uid = sanitizeId(user.uid);
  const profilePath = `users/${uid}`;
  let base = createEmptyAccount();

  try {
    const profileRef = doc(db, 'users', uid);
    const snap = await getDoc(profileRef);

    if (!snap.exists()) {
      const initial = buildProfilePayload(user, base);
      await setDoc(profileRef, {
        ...initial,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return base;
    }

    const data = snap.data();
    base = {
      ...base,
      xp: typeof data.xp === 'number' ? data.xp : 0,
      todayXp: typeof data.todayXp === 'number' ? data.todayXp : 0,
      streak: typeof data.streak === 'number' ? data.streak : 0,
      freezes: typeof data.freezes === 'number' ? data.freezes : 2,
      lastActiveDate: typeof data.lastActiveDate === 'string' && data.lastActiveDate ? data.lastActiveDate : null,
      completedDays: Array.isArray(data.completedDays) ? data.completedDays : [],
      flaggedIds: Array.isArray(data.flaggedIds) ? data.flaggedIds : [],
      reviewedCards: typeof data.reviewedCards === 'number' ? data.reviewedCards : 0,
      completedStationIds: Array.isArray(data.completedStationIds) ? data.completedStationIds : [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }

  // Fetch answers subcollection (bounded + owner-scoped)
  const answersPath = `users/${uid}/answers`;
  try {
    const answersQuery = query(
      collection(db, 'users', uid, 'answers'),
      where('ownerId', '==', uid),
      limit(200)
    );
    const answersSnap = await getDocs(answersQuery);
    const answeredMap: AccountProgress['answeredMap'] = {};
    const topicStats: Record<string, TopicStats> = {};
    const bookCompleted: Record<string, number> = {};

    answersSnap.forEach((docSnap) => {
      const d = docSnap.data();
      const qId = String(d.questionId || docSnap.id);
      const selected = d.selected as OptionLetter;
      const correct = Boolean(d.correct);
      const specialty = String(d.specialty || 'General Practice');
      const trackId = String(d.trackId || 'etg');

      answeredMap[qId] = {
        selected,
        correct,
        answeredAt:
          d.answeredAt && typeof d.answeredAt.toDate === 'function'
            ? d.answeredAt.toDate().toISOString()
            : new Date().toISOString(),
      };

      const prev = topicStats[specialty] ?? { specialty, attempted: 0, correct: 0 };
      topicStats[specialty] = {
        specialty,
        attempted: prev.attempted + 1,
        correct: prev.correct + (correct ? 1 : 0),
      };

      bookCompleted[trackId] = (bookCompleted[trackId] ?? 0) + 1;
    });

    base.answeredMap = answeredMap;
    base.topicStats = topicStats;
    base.bookCompleted = bookCompleted;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, answersPath);
  }

  // Fetch SRS queue subcollection (bounded + owner-scoped)
  const srsPath = `users/${uid}/srsQueue`;
  try {
    const srsQuery = query(
      collection(db, 'users', uid, 'srsQueue'),
      where('ownerId', '==', uid),
      limit(200)
    );
    const srsSnap = await getDocs(srsQuery);
    const srsQueue: SrsQueueItem[] = [];
    srsSnap.forEach((docSnap) => {
      const d = docSnap.data();
      srsQueue.push({
        itemId: String(d.itemId || docSnap.id),
        label: String(d.label || ''),
        rating: d.rating as SrsRating,
        intervalDays: typeof d.intervalDays === 'number' ? d.intervalDays : 1,
        dueAt: String(d.dueAt || new Date().toISOString()),
      });
    });
    base.srsQueue = srsQueue;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, srsPath);
  }

  return base;
}

export async function saveCloudProfile(user: User, acct: AccountProgress): Promise<void> {
  const uid = sanitizeId(user.uid);
  const path = `users/${uid}`;
  const payload = buildProfilePayload(user, acct);

  try {
    const ref = doc(db, 'users', uid);
    await updateDoc(ref, {
      displayName: payload.displayName,
      email: payload.email,
      xp: payload.xp,
      todayXp: payload.todayXp,
      streak: payload.streak,
      freezes: payload.freezes,
      lastActiveDate: payload.lastActiveDate,
      completedDays: payload.completedDays,
      flaggedIds: payload.flaggedIds,
      reviewedCards: payload.reviewedCards,
      completedStationIds: payload.completedStationIds,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveCloudAnswer(
  user: User,
  questionId: string,
  trackId: string,
  specialty: string,
  selected: OptionLetter,
  correct: boolean
): Promise<void> {
  const uid = sanitizeId(user.uid);
  const qId = sanitizeId(questionId);
  const path = `users/${uid}/answers/${qId}`;

  try {
    await setDoc(doc(db, 'users', uid, 'answers', qId), {
      ownerId: uid,
      questionId: qId,
      trackId: trackId.slice(0, 64),
      specialty: specialty.slice(0, 80),
      selected,
      correct: Boolean(correct),
      answeredAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveCloudSrsItem(
  user: User,
  itemId: string,
  label: string,
  rating: SrsRating,
  intervalDays: number,
  dueAt: string
): Promise<void> {
  const uid = sanitizeId(user.uid);
  const safeItemId = sanitizeId(itemId);
  const path = `users/${uid}/srsQueue/${safeItemId}`;

  try {
    await setDoc(doc(db, 'users', uid, 'srsQueue', safeItemId), {
      ownerId: uid,
      itemId: safeItemId,
      label: label.slice(0, 200),
      rating,
      intervalDays: clampInt(intervalDays, 1, 3650),
      dueAt: dueAt.slice(0, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
