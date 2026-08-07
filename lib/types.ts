export type Domain =
  | "Regulations"
  | "Airspace Classification and Operating Requirements"
  | "Weather"
  | "Loading and Performance"
  | "Operations";

export type Confidence = "guessed" | "unsure" | "confident";
export type Difficulty = "foundation" | "intermediate" | "advanced";
export type QuestionType = "regulation" | "scenario" | "weather" | "chart" | "calculation" | "acs-coverage";

export interface SourceRecord {
  id: string;
  title: string;
  url: string;
  publicationDate: string;
  effectiveDate: string;
  retrievalDate: string;
  authority: string;
  topics: string[];
  superseded: boolean;
}
export interface Choice {
  id: string;
  text: string;
  explanation: string;
}

export interface Question {
  id: string;
  templateId?: string;
  conceptId: string;
  stem: string;
  choices: Choice[];
  correctChoiceId: string;
  explanation: string;
  domain: Domain;
  acsCodes: string[];
  difficulty: Difficulty;
  type: QuestionType;
  sourceIds: string[];
  sourceLocator: string;
  lastVerified: string;
  label: "Official FAA Sample" | "Original practice question";
  parameters?: Record<string, string | number>;
  seed?: number;
  version: number;
  scoringEligible: boolean;
  image?: { src: string; alt: string };
}

export interface Attempt {
  id: string;
  questionId: string;
  conceptId: string;
  domain: Domain;
  acsCodes: string[];
  type: QuestionType;
  difficulty: Difficulty;
  correct: boolean;
  firstAttempt: boolean;
  confidence: Confidence;
  responseTimeMs: number;
  mode: "adaptive" | "quick" | "topic" | "mock" | "review" | "weather" | "chart";
  at: string;
}

export interface MockResult {
  id: string;
  score: number;
  completed: boolean;
  at: string;
  durationSeconds: number;
}

export interface ProgressData {
  version: 1;
  attempts: Attempt[];
  mockResults: MockResult[];
  bookmarks: Record<string, string>;
  reports: { questionId: string; note: string; at: string }[];
  studiedDates: string[];
  totalStudySeconds: number;
  leitner: Record<string, { box: number; dueAt: string; priority: "normal" | "high" }>;
}
