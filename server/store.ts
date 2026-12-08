import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { CandidateProfile, InterviewSessionRecord, UserAccount } from '../src/types.ts';
import { createEmptyProfile } from '../src/types.ts';

interface StoredUser {
  id: string;
  fullName: string;
  email: string;
  passwordHash: string;
  createdAt: string;
}

interface ResetRecord {
  email: string;
  tokenHash: string;
  expiresAt: number;
}

interface StoreData {
  users: StoredUser[];
  profiles: Record<string, CandidateProfile>;
  sessions: Record<string, InterviewSessionRecord[]>;
  resetTokens: ResetRecord[];
  revokedTokens: Record<string, number>;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 15 * 60 * 1000;

let writeQueue: Promise<void> = Promise.resolve();

function ensureStoreFile(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const initial: StoreData = {
      users: [],
      profiles: {},
      sessions: {},
      resetTokens: [],
      revokedTokens: {},
    };
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
  }
}

function readStore(): StoreData {
  ensureStoreFile();
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      profiles: parsed.profiles && typeof parsed.profiles === 'object' ? parsed.profiles : {},
      sessions: parsed.sessions && typeof parsed.sessions === 'object' ? parsed.sessions : {},
      resetTokens: Array.isArray(parsed.resetTokens) ? parsed.resetTokens : [],
      revokedTokens:
        parsed.revokedTokens && typeof parsed.revokedTokens === 'object' ? parsed.revokedTokens : {},
    };
  } catch {
    return {
      users: [],
      profiles: {},
      sessions: {},
      resetTokens: [],
      revokedTokens: {},
    };
  }
}

function writeStore(data: StoreData): Promise<void> {
  writeQueue = writeQueue.then(async () => {
    ensureStoreFile();
    const now = Date.now();
    // Prune expired reset tokens and expired revocations
    data.resetTokens = data.resetTokens.filter((t) => t.expiresAt > now);
    for (const [sid, exp] of Object.entries(data.revokedTokens)) {
      if (exp < now) delete data.revokedTokens[sid];
    }
    const tmpPath = path.resolve(DATA_DIR, `store.${crypto.randomBytes(6).toString('hex')}.tmp`);
    await fs.promises.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    await fs.promises.rename(tmpPath, STORE_PATH);
  });
  return writeQueue;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(hashHex, 'hex');
  if (derivedBuf.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, storedBuf);
}

export function validatePasswordStrength(password: string): string | null {
  if (typeof password !== 'string' || password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (password.length > 128) {
    return 'Password must be 128 characters or fewer.';
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must include at least one uppercase letter.';
  }
  if (!/[a-z]/.test(password)) {
    return 'Password must include at least one lowercase letter.';
  }
  if (!/[0-9]/.test(password)) {
    return 'Password must include at least one number.';
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return 'Password must include at least one special character.';
  }
  return null;
}

export function validateEmail(email: string): boolean {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && email.length <= 254;
}

export interface SessionPayload {
  uid: string;
  sid: string;
  exp: number;
}

export function issueSessionToken(userId: string): string {
  const payload: SessionPayload = {
    uid: userId,
    sid: crypto.randomBytes(16).toString('hex'),
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!payload.uid || !payload.sid || typeof payload.exp !== 'number') return null;
    if (payload.exp <= Date.now()) return null;

    const store = readStore();
    if (store.revokedTokens[payload.sid]) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function revokeSessionToken(token: string): Promise<void> {
  const payload = verifySessionToken(token);
  if (!payload) return;
  const store = readStore();
  store.revokedTokens[payload.sid] = payload.exp;
  await writeStore(store);
}

function toPublicUser(u: StoredUser): UserAccount {
  return {
    id: u.id,
    fullName: u.fullName,
    email: u.email,
    createdAt: u.createdAt,
  };
}

export async function createUserAccount(
  fullName: string,
  email: string,
  password: string
): Promise<{ user: UserAccount } | { error: string; status: number }> {
  const normalizedEmail = email.trim().toLowerCase();
  const cleanName = fullName.trim();
  if (!cleanName || cleanName.length < 2 || cleanName.length > 100) {
    return { error: 'Full name must be between 2 and 100 characters.', status: 400 };
  }
  if (!validateEmail(normalizedEmail)) {
    return { error: 'Please enter a valid email address.', status: 400 };
  }
  const pwdError = validatePasswordStrength(password);
  if (pwdError) {
    return { error: pwdError, status: 400 };
  }

  const store = readStore();
  const existing = store.users.find((u) => u.email === normalizedEmail);
  if (existing) {
    return { error: 'An account with this email already exists.', status: 409 };
  }

  const newUser: StoredUser = {
    id: `usr_${crypto.randomUUID()}`,
    fullName: cleanName,
    email: normalizedEmail,
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  };

  store.users.push(newUser);
  store.profiles[newUser.id] = createEmptyProfile(cleanName, normalizedEmail);
  store.sessions[newUser.id] = [];
  await writeStore(store);

  return { user: toPublicUser(newUser) };
}

export function authenticateUser(email: string, password: string): UserAccount | null {
  const normalizedEmail = email.trim().toLowerCase();
  const store = readStore();
  const user = store.users.find((u) => u.email === normalizedEmail);
  if (!user) return null;
  if (!verifyPassword(password, user.passwordHash)) return null;
  return toPublicUser(user);
}

export function getUserById(userId: string): UserAccount | null {
  const store = readStore();
  const user = store.users.find((u) => u.id === userId);
  return user ? toPublicUser(user) : null;
}

export async function createPasswordResetToken(
  email: string
): Promise<{ exists: boolean; rawToken?: string; userName?: string }> {
  const normalizedEmail = email.trim().toLowerCase();
  const store = readStore();
  const user = store.users.find((u) => u.email === normalizedEmail);
  if (!user) {
    return { exists: false };
  }

  const rawToken = crypto.randomBytes(24).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

  store.resetTokens = store.resetTokens.filter((t) => t.email !== normalizedEmail);
  store.resetTokens.push({
    email: normalizedEmail,
    tokenHash,
    expiresAt: Date.now() + RESET_TTL_MS,
  });
  await writeStore(store);

  return { exists: true, rawToken, userName: user.fullName };
}

export async function resetPasswordWithToken(
  email: string,
  rawToken: string,
  newPassword: string
): Promise<{ ok: boolean; error?: string }> {
  const normalizedEmail = email.trim().toLowerCase();
  const pwdError = validatePasswordStrength(newPassword);
  if (pwdError) {
    return { ok: false, error: pwdError };
  }

  const tokenHash = crypto.createHash('sha256').update(rawToken.trim()).digest('hex');
  const store = readStore();
  const now = Date.now();
  const matchIndex = store.resetTokens.findIndex(
    (t) => t.email === normalizedEmail && t.tokenHash === tokenHash && t.expiresAt > now
  );

  if (matchIndex === -1) {
    return { ok: false, error: 'Reset token is invalid or has expired.' };
  }

  const user = store.users.find((u) => u.email === normalizedEmail);
  if (!user) {
    return { ok: false, error: 'Account not found.' };
  }

  user.passwordHash = hashPassword(newPassword);
  store.resetTokens.splice(matchIndex, 1);
  await writeStore(store);
  return { ok: true };
}

export async function changeUserPassword(
  userId: string,
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; error?: string }> {
  const pwdError = validatePasswordStrength(newPassword);
  if (pwdError) {
    return { ok: false, error: pwdError };
  }

  const store = readStore();
  const user = store.users.find((u) => u.id === userId);
  if (!user) {
    return { ok: false, error: 'Account not found.' };
  }
  if (!verifyPassword(currentPassword, user.passwordHash)) {
    return { ok: false, error: 'Current password is incorrect.' };
  }

  user.passwordHash = hashPassword(newPassword);
  await writeStore(store);
  return { ok: true };
}

export function getCandidateProfile(userId: string): CandidateProfile {
  const store = readStore();
  const user = store.users.find((u) => u.id === userId);
  const existing = store.profiles[userId];
  if (existing) return existing;
  return createEmptyProfile(user?.fullName ?? '', user?.email ?? '');
}

export async function saveCandidateProfile(
  userId: string,
  input: Partial<CandidateProfile>
): Promise<CandidateProfile> {
  const store = readStore();
  const current = store.profiles[userId] || getCandidateProfile(userId);

  const cleanStr = (v: unknown, max = 400) =>
    typeof v === 'string' ? v.trim().slice(0, max) : '';

  const updated: CandidateProfile = {
    fullName: cleanStr(input.fullName, 120) || current.fullName,
    email: cleanStr(input.email, 254) || current.email,
    qualification: cleanStr(input.qualification, 120),
    college: cleanStr(input.college, 180),
    yearOrSemester: cleanStr(input.yearOrSemester, 80),
    targetRole: cleanStr(input.targetRole, 120),
    experienceLevel: cleanStr(input.experienceLevel, 80) || 'Fresher (0 years)',
    experienceSummary: cleanStr(input.experienceSummary, 2500),
    skills: Array.isArray(input.skills)
      ? input.skills
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .map((s) => s.trim().slice(0, 60))
          .slice(0, 35)
      : current.skills,
    projectsSummary: cleanStr(input.projectsSummary, 3500),
    preferredTopics: Array.isArray(input.preferredTopics)
      ? input.preferredTopics
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .map((s) => s.trim().slice(0, 80))
          .slice(0, 15)
      : current.preferredTopics,
    resumeFileName: cleanStr(input.resumeFileName, 160),
    resumeText: cleanStr(input.resumeText, 16000),
    updatedAt: new Date().toISOString(),
  };

  store.profiles[userId] = updated;
  const user = store.users.find((u) => u.id === userId);
  if (user && updated.fullName) {
    user.fullName = updated.fullName;
  }
  await writeStore(store);
  return updated;
}

export function getUserSessions(userId: string): InterviewSessionRecord[] {
  const store = readStore();
  const list = store.sessions[userId] || [];
  return [...list].sort(
    (a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
  );
}

export async function addUserSession(
  userId: string,
  session: InterviewSessionRecord
): Promise<InterviewSessionRecord> {
  const store = readStore();
  if (!Array.isArray(store.sessions[userId])) {
    store.sessions[userId] = [];
  }
  const safeSession: InterviewSessionRecord = {
    ...session,
    id: session.id || `ses_${crypto.randomUUID()}`,
    userId,
    isGuest: false,
  };
  store.sessions[userId].unshift(safeSession);
  store.sessions[userId] = store.sessions[userId].slice(0, 100);
  await writeStore(store);
  return safeSession;
}

export async function deleteUserSession(userId: string, sessionId: string): Promise<boolean> {
  const store = readStore();
  const list = store.sessions[userId] || [];
  const next = list.filter((s) => s.id !== sessionId);
  if (next.length === list.length) return false;
  store.sessions[userId] = next;
  await writeStore(store);
  return true;
}
