export type PrizeCategory = 'technik' | 'urlaub' | 'essen' | 'mix';

export type AutomationType =
  | 'simple'
  | 'hitl-captcha'
  | 'quiz-llm'
  | 'account-required';

export type Salutation = 'Herr' | 'Frau' | 'Divers';

export interface Profile {
  id: string;
  label: string;
  enabled: boolean;
  salutation: Salutation;
  firstName: string;
  lastName: string;
  email: string;
  street: string;
  houseNumber: string;
  zip: string;
  city: string;
  birthDate: string; // DD.MM.YYYY
  phone?: string;
}

export interface CalendarEntry {
  id: string;
  name: string;
  url: string;
  prizeCategories: PrizeCategory[];
  automationType: AutomationType;
  hasQuiz: boolean;
  captchaType?: string;
  enabledByDefault: boolean;
  notes?: string;
}

export interface RunOptions {
  listOnly: boolean;
  categories?: PrizeCategory[];
  profileIds?: string[];
  calendarIds?: string[];
  includeCaptcha: boolean;
  includeAccount: boolean;
  dryRun: boolean;
  headless: boolean;
  day: number;
  clickBonus: boolean;
  persistent: boolean;
  browserProfilesDir: string;
  autoSubmit: boolean;
  scanQuiz: boolean;
  quizQuestionsFile: string;
  quizAnswersFile: string;
  profilesFile: string;
  historyFile: string;
}

export interface DoorOpenResult {
  opened: boolean;
  detail: string;
  formScopeSelector?: string;
}

export interface BonusActionResult {
  clicked: string[];
  skipped: string[];
}

export type HistoryStatus = 'submitted' | 'skipped' | 'error';

export interface HistoryRecord {
  status: HistoryStatus;
  timestamp: string;
  note?: string;
}

export type HistoryStore = Record<string, Record<string, Record<string, HistoryRecord>>>;

export interface FormFillResult {
  filledFields: string[];
  checkedBoxes: string[];
  skippedFields: string[];
}

export interface CaptchaDetection {
  detected: boolean;
  types: string[];
}

export interface QuizOption {
  index: number;
  label: string;
  frameUrl: string;
}

export interface QuizQuestion {
  question: string;
  options: QuizOption[];
  hasTextInput: boolean;
  frameUrl: string;
}

export interface LlmAnswer {
  answer: string;
  optionIndex: number | null;
  confidence: number;
  reasoning: string;
}
