import type {
  CandidateProfile,
  InterviewSessionRecord,
  LearningDifficulty,
  LearningFeedback,
  LearningMessage,
  LearningSessionSummary,
  StrictEvaluation,
  StrictQuestionTurn,
  UserAccount,
} from '../types';
import { createEmptyProfile } from '../types';

let inMemoryToken: string | null = null;
let guestModeActive = false;

export function setInMemoryToken(token: string | null) {
  inMemoryToken = token;
}

export function setGuestModeActive(active: boolean) {
  guestModeActive = active;
}

export function isGuestModeActive(): boolean {
  return guestModeActive;
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  if (guestModeActive) {
    headers.set('X-Guest-Session', 'true');
  }

  const res = await fetch(url, {
    ...options,
    credentials: 'include',
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const authApi = {
  health: () =>
    request<{ ok: boolean; geminiConfigured: boolean; emailConfigured: boolean }>('/api/health'),

  me: () => request<{ user: UserAccount; token: string }>('/api/auth/me'),

  signup: (payload: { fullName: string; email: string; password: string }) =>
    request<{ user: UserAccount; token: string }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    request<{ user: UserAccount; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: () =>
    request<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),

  forgotPassword: (email: string) =>
    request<{ ok: boolean; emailConfigured: boolean; message: string }>(
      '/api/auth/forgot-password',
      {
        method: 'POST',
        body: JSON.stringify({ email }),
      }
    ),

  resetPassword: (payload: { email: string; token: string; newPassword: string }) =>
    request<{ ok: boolean; message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    request<{ ok: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export const profileApi = {
  get: () => request<{ profile: CandidateProfile }>('/api/profile'),

  save: (profile: Partial<CandidateProfile>) =>
    request<{ profile: CandidateProfile }>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(profile),
    }),

  parseResume: (payload: {
    fileName: string;
    mimeType: string;
    base64Data?: string;
    rawText?: string;
  }) =>
    request<{
      fileName: string;
      parsed: {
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
        extractedText: string;
      };
    }>('/api/profile/parse-resume', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export const sessionsApi = {
  list: () => request<{ sessions: InterviewSessionRecord[] }>('/api/sessions'),

  save: (session: InterviewSessionRecord) =>
    request<{ session: InterviewSessionRecord }>('/api/sessions', {
      method: 'POST',
      body: JSON.stringify(session),
    }),

  remove: (id: string) =>
    request<{ ok: boolean }>(`/api/sessions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
};

export const interviewApi = {
  startLearning: (payload: {
    profile: CandidateProfile;
    topic: string;
    difficulty: LearningDifficulty;
  }) =>
    request<{
      welcomeNote: string;
      conceptPrimer: string;
      firstQuestion: string;
      hint: string;
    }>('/api/interview/learning/start', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  respondLearning: (payload: {
    profile: CandidateProfile;
    topic: string;
    difficulty: LearningDifficulty;
    currentQuestion: string;
    candidateInput: string;
    action: 'answer' | 'ask_coach';
    recentMessages: LearningMessage[];
  }) =>
    request<{ coachMessage: string; feedback?: LearningFeedback }>(
      '/api/interview/learning/respond',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  nextLearningQuestion: (payload: {
    profile: CandidateProfile;
    topic: string;
    difficulty: LearningDifficulty;
    previousQuestions: string[];
  }) =>
    request<{ question: string; hint: string }>('/api/interview/learning/next', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  completeLearning: (payload: {
    profile: CandidateProfile;
    topic: string;
    difficulty: LearningDifficulty;
    messages: LearningMessage[];
  }) =>
    request<{ summary: LearningSessionSummary }>('/api/interview/learning/complete', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  startStrict: (payload: {
    profile: CandidateProfile;
    interviewType: string;
    totalQuestions: number;
  }) =>
    request<{ interviewerGreeting: string; category: string; question: string }>(
      '/api/interview/strict/start',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  nextStrict: (payload: {
    profile: CandidateProfile;
    interviewType: string;
    turns: StrictQuestionTurn[];
    totalQuestions: number;
  }) =>
    request<{ transitionNote: string; category: string; question: string }>(
      '/api/interview/strict/next',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  evaluateStrict: (payload: {
    profile: CandidateProfile;
    interviewType: string;
    turns: StrictQuestionTurn[];
  }) =>
    request<{ evaluation: StrictEvaluation }>('/api/interview/strict/evaluate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

const GUEST_PROFILE_KEY = 'aic_guest_profile_v1';
const GUEST_SESSIONS_KEY = 'aic_guest_sessions_v1';

export const guestStorage = {
  getProfile(): CandidateProfile {
    try {
      const raw = localStorage.getItem(GUEST_PROFILE_KEY);
      if (!raw) return createEmptyProfile('Guest Candidate', '');
      return { ...createEmptyProfile('Guest Candidate', ''), ...JSON.parse(raw) };
    } catch {
      return createEmptyProfile('Guest Candidate', '');
    }
  },
  saveProfile(profile: CandidateProfile): CandidateProfile {
    const next = { ...profile, updatedAt: new Date().toISOString() };
    localStorage.setItem(GUEST_PROFILE_KEY, JSON.stringify(next));
    return next;
  },
  getSessions(): InterviewSessionRecord[] {
    try {
      const raw = localStorage.getItem(GUEST_SESSIONS_KEY);
      if (!raw) return [];
      const list = JSON.parse(raw) as InterviewSessionRecord[];
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  },
  saveSession(session: InterviewSessionRecord): InterviewSessionRecord {
    const list = guestStorage.getSessions();
    const record: InterviewSessionRecord = {
      ...session,
      userId: 'guest',
      isGuest: true,
    };
    const next = [record, ...list].slice(0, 40);
    localStorage.setItem(GUEST_SESSIONS_KEY, JSON.stringify(next));
    return record;
  },
  deleteSession(id: string): void {
    const next = guestStorage.getSessions().filter((s) => s.id !== id);
    localStorage.setItem(GUEST_SESSIONS_KEY, JSON.stringify(next));
  },
  clearAll(): void {
    localStorage.removeItem(GUEST_PROFILE_KEY);
    localStorage.removeItem(GUEST_SESSIONS_KEY);
  },
};
