import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import mammoth from 'mammoth';
import { createServer as createViteServer } from 'vite';
import {
  addUserSession,
  authenticateUser,
  changeUserPassword,
  createPasswordResetToken,
  createUserAccount,
  deleteUserSession,
  getCandidateProfile,
  getUserById,
  getUserSessions,
  issueSessionToken,
  resetPasswordWithToken,
  revokeSessionToken,
  saveCandidateProfile,
  validateEmail,
  verifySessionToken,
} from './server/store.ts';
import {
  completeLearningSessionAI,
  evaluateStrictInterviewAI,
  nextLearningQuestionAI,
  nextStrictQuestionAI,
  parseResumeWithGemini,
  respondLearningModeAI,
  startLearningSessionAI,
  startStrictInterviewAI,
} from './server/gemini.ts';
import type {
  CandidateProfile,
  InterviewSessionRecord,
  LearningDifficulty,
  LearningMessage,
  StrictQuestionTurn,
  UserAccount,
} from './src/types.ts';
import { createEmptyProfile } from './src/types.ts';

const COOKIE_NAME = 'aic_session';
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

interface AuthedRequest extends Request {
  authUser?: UserAccount;
  authToken?: string;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    if (key) out[key] = val;
  }
  return out;
}

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[COOKIE_NAME] || null;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const attrs = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${7 * 24 * 60 * 60}`,
  ];
  if (isHttps) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const attrs = [`${COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttps) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function hasValidCsrfCheck(req: Request): boolean {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return true;
  }
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') {
    return true;
  }
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
  if (origin && host) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  return false;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !hasValidCsrfCheck(req)) {
    res.status(403).json({ error: 'Invalid request origin.' });
    return;
  }
  const token = extractToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  const user = getUserById(payload.uid);
  if (!user) {
    res.status(401).json({ error: 'Account no longer exists.' });
    return;
  }
  req.authUser = user;
  req.authToken = token;
  next();
}

function requireUserOrGuest(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !hasValidCsrfCheck(req)) {
    res.status(403).json({ error: 'Invalid request origin.' });
    return;
  }
  const token = extractToken(req);
  if (token) {
    const payload = verifySessionToken(token);
    if (payload) {
      const user = getUserById(payload.uid);
      if (user) {
        req.authUser = user;
        req.authToken = token;
        next();
        return;
      }
    }
  }
  if (req.headers['x-guest-session'] === 'true') {
    next();
    return;
  }
  res.status(401).json({ error: 'Please sign in or continue in Guest Mode to run an interview.' });
}

function sanitizeProfileInput(input: unknown): CandidateProfile {
  const raw = (input && typeof input === 'object' ? input : {}) as Partial<CandidateProfile>;
  const base = createEmptyProfile();
  return {
    fullName: typeof raw.fullName === 'string' ? raw.fullName.slice(0, 120) : base.fullName,
    email: typeof raw.email === 'string' ? raw.email.slice(0, 254) : base.email,
    qualification: typeof raw.qualification === 'string' ? raw.qualification.slice(0, 120) : '',
    college: typeof raw.college === 'string' ? raw.college.slice(0, 180) : '',
    yearOrSemester: typeof raw.yearOrSemester === 'string' ? raw.yearOrSemester.slice(0, 80) : '',
    targetRole: typeof raw.targetRole === 'string' ? raw.targetRole.slice(0, 120) : '',
    experienceLevel: typeof raw.experienceLevel === 'string' ? raw.experienceLevel.slice(0, 80) : 'Fresher (0 years)',
    experienceSummary: typeof raw.experienceSummary === 'string' ? raw.experienceSummary.slice(0, 2500) : '',
    skills: Array.isArray(raw.skills)
      ? raw.skills.filter((s): s is string => typeof s === 'string').slice(0, 35)
      : [],
    projectsSummary: typeof raw.projectsSummary === 'string' ? raw.projectsSummary.slice(0, 3500) : '',
    preferredTopics: Array.isArray(raw.preferredTopics)
      ? raw.preferredTopics.filter((s): s is string => typeof s === 'string').slice(0, 15)
      : [],
    resumeFileName: typeof raw.resumeFileName === 'string' ? raw.resumeFileName.slice(0, 160) : '',
    resumeText: typeof raw.resumeText === 'string' ? raw.resumeText.slice(0, 16000) : '',
    updatedAt: new Date().toISOString(),
  };
}

function handleApiError(res: Response, err: unknown, fallback: string): void {
  const error = err as Error & { statusCode?: number; status?: number };
  const status = error.statusCode || error.status || 500;
  const message = error?.message || fallback;
  if (status >= 500) {
    console.error('[API Error]', message);
  }
  res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '6mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      emailConfigured: Boolean(process.env.RESEND_API_KEY),
    });
  });

  // --- Auth Routes ---
  app.post('/api/auth/signup', async (req, res) => {
    try {
      const { fullName, email, password } = req.body ?? {};
      const result = await createUserAccount(String(fullName || ''), String(email || ''), String(password || ''));
      if ('error' in result) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      const token = issueSessionToken(result.user.id);
      setSessionCookie(req, res, token);
      res.status(201).json({ user: result.user, token });
    } catch (err) {
      handleApiError(res, err, 'Failed to create account.');
    }
  });

  app.post('/api/auth/login', (req, res) => {
    try {
      const { email, password } = req.body ?? {};
      if (!validateEmail(String(email || '')) || typeof password !== 'string' || !password) {
        res.status(400).json({ error: 'Please enter a valid email and password.' });
        return;
      }
      const user = authenticateUser(String(email), password);
      if (!user) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }
      const token = issueSessionToken(user.id);
      setSessionCookie(req, res, token);
      res.json({ user, token });
    } catch (err) {
      handleApiError(res, err, 'Failed to sign in.');
    }
  });

  app.post('/api/auth/logout', async (req: AuthedRequest, res) => {
    try {
      const token = extractToken(req);
      if (token) {
        await revokeSessionToken(token);
      }
      clearSessionCookie(req, res);
      res.json({ ok: true });
    } catch (err) {
      handleApiError(res, err, 'Failed to log out.');
    }
  });

  app.get('/api/auth/me', (req: AuthedRequest, res) => {
    const token = extractToken(req);
    if (!token) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }
    const payload = verifySessionToken(token);
    if (!payload) {
      clearSessionCookie(req, res);
      res.status(401).json({ error: 'Session expired.' });
      return;
    }
    const user = getUserById(payload.uid);
    if (!user) {
      clearSessionCookie(req, res);
      res.status(401).json({ error: 'Account not found.' });
      return;
    }
    res.json({ user, token });
  });

  app.post('/api/auth/forgot-password', async (req, res) => {
    try {
      const { email } = req.body ?? {};
      if (!validateEmail(String(email || ''))) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      const resetInfo = await createPasswordResetToken(String(email));
      const resendKey = process.env.RESEND_API_KEY;

      if (resetInfo.exists && resetInfo.rawToken) {
        if (resendKey) {
          const appUrl = process.env.APP_URL || 'http://localhost:3000';
          const emailRes = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${resendKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: 'AI Interview Coach <onboarding@resend.dev>',
              to: [String(email).trim().toLowerCase()],
              subject: 'Reset your AI Interview Coach password',
              html: `<p>Hello ${resetInfo.userName || ''},</p><p>Use this one-time password reset code within 15 minutes:</p><p><strong>${resetInfo.rawToken}</strong></p><p>Return to <a href="${appUrl}">${appUrl}</a> and enter this code in the Reset Password form.</p>`,
            }),
          });
          if (!emailRes.ok) {
            console.error('[Resend Error]', await emailRes.text());
          }
        } else {
          // Never send reset token in HTTP response; log on server only when email provider is unconfigured
          console.info(
            `[Password Reset] Email service (RESEND_API_KEY) not configured. Reset token generated for ${String(email).trim().toLowerCase()}: ${resetInfo.rawToken}`
          );
        }
      }

      res.json({
        ok: true,
        emailConfigured: Boolean(resendKey),
        message: resendKey
          ? 'If an account matches that email, a password reset code has been sent.'
          : 'Reset request recorded. Configure RESEND_API_KEY in Settings > Secrets to dispatch password reset emails automatically, or enter a reset code issued by your administrator.',
      });
    } catch (err) {
      handleApiError(res, err, 'Failed to process password reset request.');
    }
  });

  app.post('/api/auth/reset-password', async (req, res) => {
    try {
      const { email, token, newPassword } = req.body ?? {};
      if (!validateEmail(String(email || '')) || typeof token !== 'string' || !token.trim()) {
        res.status(400).json({ error: 'Valid email and reset code are required.' });
        return;
      }
      const result = await resetPasswordWithToken(String(email), token, String(newPassword || ''));
      if (!result.ok) {
        res.status(400).json({ error: result.error || 'Could not reset password.' });
        return;
      }
      res.json({ ok: true, message: 'Your password has been updated. You can now sign in.' });
    } catch (err) {
      handleApiError(res, err, 'Failed to reset password.');
    }
  });

  app.post('/api/auth/change-password', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const { currentPassword, newPassword } = req.body ?? {};
      const result = await changeUserPassword(
        req.authUser!.id,
        String(currentPassword || ''),
        String(newPassword || '')
      );
      if (!result.ok) {
        res.status(400).json({ error: result.error || 'Could not change password.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      handleApiError(res, err, 'Failed to update password.');
    }
  });

  // --- Candidate Profile & Resume Routes ---
  app.get('/api/profile', requireAuth, (req: AuthedRequest, res) => {
    const profile = getCandidateProfile(req.authUser!.id);
    res.json({ profile });
  });

  app.put('/api/profile', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const profile = await saveCandidateProfile(req.authUser!.id, req.body ?? {});
      res.json({ profile });
    } catch (err) {
      handleApiError(res, err, 'Failed to save candidate profile.');
    }
  });

  app.post('/api/profile/parse-resume', requireUserOrGuest, async (req: AuthedRequest, res) => {
    try {
      const { fileName, mimeType, base64Data, rawText } = req.body ?? {};
      const safeName = typeof fileName === 'string' ? fileName.slice(0, 160) : 'resume';
      const lowerName = safeName.toLowerCase();

      if (typeof rawText === 'string' && rawText.trim().length > 20) {
        const parsed = await parseResumeWithGemini({
          mimeType: 'text/plain',
          rawText: rawText.slice(0, 16000),
        });
        res.json({ parsed, fileName: safeName });
        return;
      }

      if (typeof base64Data !== 'string' || !base64Data) {
        res.status(400).json({ error: 'Please upload a resume file or paste resume text.' });
        return;
      }

      const buffer = Buffer.from(base64Data, 'base64');
      if (buffer.byteLength > 4 * 1024 * 1024) {
        res.status(400).json({ error: 'Resume file must be 4 MB or smaller.' });
        return;
      }

      if (mimeType === 'application/pdf' || lowerName.endsWith('.pdf')) {
        const parsed = await parseResumeWithGemini({
          mimeType: 'application/pdf',
          base64Data,
        });
        res.json({ parsed, fileName: safeName });
        return;
      }

      if (
        mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
        lowerName.endsWith('.docx')
      ) {
        const extracted = await mammoth.extractRawText({ buffer });
        if (!extracted.value || extracted.value.trim().length < 20) {
          res.status(400).json({ error: 'Could not extract readable text from this DOCX file.' });
          return;
        }
        const parsed = await parseResumeWithGemini({
          mimeType: 'text/plain',
          rawText: extracted.value,
        });
        res.json({ parsed, fileName: safeName });
        return;
      }

      if (
        mimeType === 'text/plain' ||
        mimeType === 'text/markdown' ||
        lowerName.endsWith('.txt') ||
        lowerName.endsWith('.md')
      ) {
        const text = buffer.toString('utf8');
        const parsed = await parseResumeWithGemini({
          mimeType: 'text/plain',
          rawText: text,
        });
        res.json({ parsed, fileName: safeName });
        return;
      }

      res.status(400).json({ error: 'Unsupported file type. Please upload PDF, DOCX, TXT, or Markdown.' });
    } catch (err) {
      handleApiError(res, err, 'Failed to analyze resume.');
    }
  });

  // --- Interview History Routes ---
  app.get('/api/sessions', requireAuth, (req: AuthedRequest, res) => {
    const sessions = getUserSessions(req.authUser!.id);
    res.json({ sessions });
  });

  app.post('/api/sessions', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const body = req.body as Partial<InterviewSessionRecord>;
      if (!body || (body.mode !== 'learning' && body.mode !== 'strict')) {
        res.status(400).json({ error: 'Valid interview mode is required.' });
        return;
      }
      const saved = await addUserSession(req.authUser!.id, {
        id: body.id || `ses_${Date.now()}`,
        userId: req.authUser!.id,
        isGuest: false,
        mode: body.mode,
        title: typeof body.title === 'string' ? body.title.slice(0, 140) : 'Interview Session',
        targetRole: typeof body.targetRole === 'string' ? body.targetRole.slice(0, 120) : 'Candidate',
        topicOrType: typeof body.topicOrType === 'string' ? body.topicOrType.slice(0, 120) : 'General',
        difficulty: body.difficulty,
        createdAt: body.createdAt || new Date().toISOString(),
        completedAt: body.completedAt || new Date().toISOString(),
        durationSec: typeof body.durationSec === 'number' ? Math.max(0, Math.round(body.durationSec)) : 0,
        overallScore: typeof body.overallScore === 'number' ? body.overallScore : undefined,
        hiringSignal: body.hiringSignal,
        learningSummary: body.learningSummary,
        learningMessages: Array.isArray(body.learningMessages) ? body.learningMessages.slice(0, 100) : undefined,
        strictEvaluation: body.strictEvaluation,
        recommendedTopics: Array.isArray(body.recommendedTopics)
          ? body.recommendedTopics.filter((t): t is string => typeof t === 'string').slice(0, 8)
          : [],
      });
      res.status(201).json({ session: saved });
    } catch (err) {
      handleApiError(res, err, 'Failed to save interview session.');
    }
  });

  app.delete('/api/sessions/:id', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const sessionId = String(req.params.id || '');
      const deleted = await deleteUserSession(req.authUser!.id, sessionId);
      if (!deleted) {
        res.status(404).json({ error: 'Session not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      handleApiError(res, err, 'Failed to delete session.');
    }
  });

  // --- AI Interview Routes: Learning Mode ---
  app.post('/api/interview/learning/start', requireUserOrGuest, async (req: AuthedRequest, res) => {
    try {
      const { profile, topic, difficulty } = req.body ?? {};
      const resolvedProfile = req.authUser
        ? getCandidateProfile(req.authUser.id)
        : sanitizeProfileInput(profile);
      const validDiff: LearningDifficulty =
        difficulty === 'beginner' || difficulty === 'advanced' ? difficulty : 'intermediate';
      const data = await startLearningSessionAI({
        profile: resolvedProfile,
        topic: typeof topic === 'string' && topic.trim() ? topic.trim().slice(0, 120) : 'Core Role Concepts',
        difficulty: validDiff,
      });
      res.json(data);
    } catch (err) {
      handleApiError(res, err, 'Could not start Learning Mode session.');
    }
  });

  app.post('/api/interview/learning/respond', requireUserOrGuest, async (req: AuthedRequest, res) => {
    try {
      const { profile, topic, difficulty, currentQuestion, candidateInput, action, recentMessages } =
        req.body ?? {};
      if (typeof candidateInput !== 'string' || !candidateInput.trim()) {
        res.status(400).json({ error: 'Please write your response or question first.' });
        return;
      }
      const resolvedProfile = req.authUser
        ? getCandidateProfile(req.authUser.id)
        : sanitizeProfileInput(profile);
      const validDiff: LearningDifficulty =
        difficulty === 'beginner' || difficulty === 'advanced' ? difficulty : 'intermediate';
      const data = await respondLearningModeAI({
        profile: resolvedProfile,
        topic: typeof topic === 'string' ? topic.slice(0, 120) : 'Core Concepts',
        difficulty: validDiff,
        currentQuestion: String(currentQuestion || ''),
        candidateInput: candidateInput.slice(0, 5000),
        action: action === 'ask_coach' ? 'ask_coach' : 'answer',
        recentMessages: Array.isArray(recentMessages) ? (recentMessages as LearningMessage[]) : [],
      });
      res.json(data);
    } catch (err) {
      handleApiError(res, err, 'Could not process your response.');
    }
  });

  app.post('/api/interview/learning/next', requireUserOrGuest, async (req: AuthedRequest, res) => {
    try {
      const { profile, topic, difficulty, previousQuestions } = req.body ?? {};
      const resolvedProfile = req.authUser
        ? getCandidateProfile(req.authUser.id)
        : sanitizeProfileInput(profile);
      const validDiff: LearningDifficulty =
        difficulty === 'beginner' || difficulty === 'advanced' ? difficulty : 'intermediate';
      const data = await nextLearningQuestionAI({
        profile: resolvedProfile,
        topic: typeof topic === 'string' ? topic.slice(0, 120) : 'Core Concepts',
        difficulty: validDiff,
        previousQuestions: Array.isArray(previousQuestions)
          ? previousQuestions.filter((q): q is string => typeof q === 'string').slice(0, 20)
          : [],
      });
      res.json(data);
    } catch (err) {
      handleApiError(res, err, 'Could not generate next question.');
    }
  });

  app.post('/api/interview/learning/complete', requireUserOrGuest, async (req: AuthedRequest, res) => {
    try {
      const { profile, topic, difficulty, messages } = req.body ?? {};
      const resolvedProfile = req.authUser
        ? getCandidateProfile(req.authUser.id)
        : sanitizeProfileInput(profile);
      const validDiff: LearningDifficulty =
        difficulty === 'beginner' || difficulty === 'advanced' ? difficulty : 'intermediate';
      const summary = await completeLearningSessionAI({
        profile: resolvedProfile,
        topic: typeof topic === 'string' ? topic.slice(0, 120) : 'Core Concepts',
        difficulty: validDiff,
        messages: Array.isArray(messages) ? (messages as LearningMessage[]) : [],
      });
      res.json({ summary });
    } catch (err) {
      handleApiError(res, err, 'Could not complete Learning Mode summary.');
    }
  });

  // --- AI Interview Routes: Strict Interview Mode ---
  app.post('/api/interview/strict/start', requireUserOrGuest, async (req: AuthedRequest, res) => {
    try {
      const { profile, interviewType, totalQuestions } = req.body ?? {};
      const resolvedProfile = req.authUser
        ? getCandidateProfile(req.authUser.id)
        : sanitizeProfileInput(profile);
      const count = Math.max(3, Math.min(8, Number(totalQuestions) || 5));
      const data = await startStrictInterviewAI({
        profile: resolvedProfile,
        interviewType:
          typeof interviewType === 'string' && interviewType.trim()
            ? interviewType.trim().slice(0, 120)
            : 'Comprehensive Role Interview',
        totalQuestions: count,
      });
      res.json(data);
    } catch (err) {
      handleApiError(res, err, 'Could not start Strict Interview.');
    }
  });

  app.post('/api/interview/strict/next', requireUserOrGuest, async (req: AuthedRequest, res) => {
    try {
      const { profile, interviewType, turns, totalQuestions } = req.body ?? {};
      const resolvedProfile = req.authUser
        ? getCandidateProfile(req.authUser.id)
        : sanitizeProfileInput(profile);
      const count = Math.max(3, Math.min(8, Number(totalQuestions) || 5));
      const data = await nextStrictQuestionAI({
        profile: resolvedProfile,
        interviewType:
          typeof interviewType === 'string' && interviewType.trim()
            ? interviewType.trim().slice(0, 120)
            : 'Comprehensive Role Interview',
        turns: Array.isArray(turns) ? (turns as StrictQuestionTurn[]) : [],
        totalQuestions: count,
      });
      res.json(data);
    } catch (err) {
      handleApiError(res, err, 'Could not advance Strict Interview.');
    }
  });

  app.post('/api/interview/strict/evaluate', requireUserOrGuest, async (req: AuthedRequest, res) => {
    try {
      const { profile, interviewType, turns } = req.body ?? {};
      const resolvedProfile = req.authUser
        ? getCandidateProfile(req.authUser.id)
        : sanitizeProfileInput(profile);
      const evaluation = await evaluateStrictInterviewAI({
        profile: resolvedProfile,
        interviewType:
          typeof interviewType === 'string' && interviewType.trim()
            ? interviewType.trim().slice(0, 120)
            : 'Comprehensive Role Interview',
        turns: Array.isArray(turns) ? (turns as StrictQuestionTurn[]) : [],
      });
      res.json({ evaluation });
    } catch (err) {
      handleApiError(res, err, 'Could not evaluate Strict Interview.');
    }
  });

  // --- Vite / Static SPA Serving ---
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AI Interview Coach server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
