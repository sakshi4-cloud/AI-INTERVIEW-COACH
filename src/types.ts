export type InterviewMode = 'learning' | 'strict';
export type LearningDifficulty = 'beginner' | 'intermediate' | 'advanced';

export interface UserAccount {
  id: string;
  fullName: string;
  email: string;
  createdAt: string;
}

export interface CandidateProfile {
  fullName: string;
  email: string;
  qualification: string;
  college: string;
  yearOrSemester: string;
  targetRole: string;
  experienceLevel: string;
  experienceSummary: string;
  skills: string[];
  projectsSummary: string;
  preferredTopics: string[];
  resumeFileName: string;
  resumeText: string;
  updatedAt: string;
}

export interface LearningFeedback {
  strengths: string[];
  improvements: string[];
  conceptBreakdown: string;
  modelAnswer: string;
  followUpTip: string;
  masterySignal: 'strong' | 'developing' | 'needs_work';
}

export interface LearningMessage {
  id: string;
  role: 'coach' | 'candidate';
  type: 'primer' | 'question' | 'answer' | 'feedback' | 'clarification';
  content: string;
  questionIndex?: number;
  feedback?: LearningFeedback;
  timestamp: string;
}

export interface LearningSessionSummary {
  keyTakeaways: string[];
  conceptsCovered: string[];
  recommendedTopics: string[];
  overallReflection: string;
  questionsPracticed: number;
}

export interface StrictQuestionTurn {
  questionNumber: number;
  category: string;
  question: string;
  answer: string;
  timeSpentSec: number;
}

export interface StrictQuestionEvaluation {
  questionNumber: number;
  category: string;
  question: string;
  answer: string;
  timeSpentSec: number;
  score: number;
  strengths: string[];
  gaps: string[];
  strongAnswerFramework: string;
}

export interface StrictCategoryScores {
  technicalAccuracy: number;
  communicationClarity: number;
  problemSolvingDepth: number;
  roleRelevance: number;
  confidenceStructure: number;
}

export interface StrictEvaluation {
  overallScore: number;
  hiringSignal: 'Strong Hire' | 'Hire' | 'Borderline' | 'Needs Preparation';
  executiveSummary: string;
  categoryScores: StrictCategoryScores;
  questionEvaluations: StrictQuestionEvaluation[];
  strengths: string[];
  improvements: string[];
  recommendedTopics: string[];
}

export interface InterviewSessionRecord {
  id: string;
  userId: string;
  isGuest: boolean;
  mode: InterviewMode;
  title: string;
  targetRole: string;
  topicOrType: string;
  difficulty?: LearningDifficulty;
  createdAt: string;
  completedAt: string;
  durationSec: number;
  overallScore?: number;
  hiringSignal?: StrictEvaluation['hiringSignal'];
  learningSummary?: LearningSessionSummary;
  learningMessages?: LearningMessage[];
  strictEvaluation?: StrictEvaluation;
  recommendedTopics: string[];
}

export function createEmptyProfile(fullName = '', email = ''): CandidateProfile {
  return {
    fullName,
    email,
    qualification: '',
    college: '',
    yearOrSemester: '',
    targetRole: '',
    experienceLevel: 'Fresher (0 years)',
    experienceSummary: '',
    skills: [],
    projectsSummary: '',
    preferredTopics: [],
    resumeFileName: '',
    resumeText: '',
    updatedAt: new Date().toISOString(),
  };
}

export function isProfileReady(profile: CandidateProfile | null | undefined): boolean {
  if (!profile) return false;
  return Boolean(
    profile.fullName.trim() &&
      profile.qualification.trim() &&
      profile.targetRole.trim()
  );
}
