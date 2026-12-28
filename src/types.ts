export type RouteId =
  | 'home'
  | 'qbank'
  | 'flashcards'
  | 'books'
  | 'amc2'
  | 'profile'
  | 'details'
  | 'signin';

export type OptionLetter = 'A' | 'B' | 'C' | 'D' | 'E';

export interface McqOption {
  letter: OptionLetter;
  text: string;
}

export interface DistractorNote {
  drugOrOption: string;
  explanation: string;
}

export type QuestionPattern =
  | 'Diagnosis'
  | 'Next Step'
  | 'Management'
  | 'Investigation'
  | 'Prescribing'
  | 'Red Flags'
  | 'Screening'
  | 'Examination'
  | 'Ethics & Communication';

export interface McqQuestion {
  id: string;
  trackId: string;
  specialty: string;
  pattern: QuestionPattern;
  guideline: string;
  stem: string;
  leadIn: string;
  options: McqOption[];
  correctOption: OptionLetter;
  rationaleTitle: string;
  rationaleBody: string;
  rationalePoints: DistractorNote[];
  image?: string;
  imageAlt?: string;
  imageCaption?: string;
  isGenerated?: boolean;
}

export type SrsRating = 'Again' | 'Hard' | 'Good' | 'Easy';

export interface FlashcardItem {
  id: string;
  deckId: 'murtagh' | 'etg-amh' | 'rch' | 'racgp';
  deckTag: string;
  question: string;
  hint: string;
  answer: string;
}

export interface FlashcardDeck {
  id: FlashcardItem['deckId'];
  source: string;
  cardCountLabel: string;
  title: string;
  description: string;
}

export interface ReferenceBook {
  id: string;
  trackLabel: string;
  searchKeywords: string;
  mcqCount: number;
  title: string;
  description: string;
  ctaLabel: string;
  destination: 'qbank' | 'amc2';
  featured?: boolean;
}

export interface OsceMessage {
  id: string;
  role: 'patient' | 'candidate';
  sender: string;
  text: string;
}

export interface OsceStation {
  id: string;
  stationNumber: number;
  title: string;
  subtitle: string;
  typeLabel: string;
  patientName: string;
  brief: string;
  tasks: string[];
  markingGuideTitle: string;
  markingGuideBody: string;
  openingLine: string;
  placeholder: string;
  systemPrompt: string;
}

export interface TopicStats {
  specialty: string;
  attempted: number;
  correct: number;
}

export interface SrsQueueItem {
  itemId: string;
  label: string;
  rating: SrsRating;
  intervalDays: number;
  dueAt: string;
}

export interface AccountProgress {
  xp: number;
  todayXp: number;
  streak: number;
  freezes: number;
  lastActiveDate: string | null;
  lastGoalDate?: string | null;
  completedDays: number[]; // 0=Mon .. 6=Sun
  answeredMap: Record<string, { selected: OptionLetter; correct: boolean; answeredAt: string }>;
  flaggedIds: string[];
  srsQueue: SrsQueueItem[];
  reviewedCards: number;
  completedStationIds: string[];
  topicStats: Record<string, TopicStats>;
  bookCompleted: Record<string, number>;
  generatedQuestions: McqQuestion[];
}

export interface AppStorageState {
  email: string;
  isAuthenticated: boolean;
  xp: number;
  streak: number;
  accounts: Record<string, AccountProgress>;
}
