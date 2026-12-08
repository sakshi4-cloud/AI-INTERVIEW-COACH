import { useCallback, useEffect, useState } from 'react';
import { AuthView, type AuthScreenMode } from './components/AuthView';
import { DashboardShell } from './components/DashboardShell';
import { ProfileWizard } from './components/ProfileWizard';
import { WelcomePage } from './components/WelcomePage';
import {
  authApi,
  guestStorage,
  profileApi,
  sessionsApi,
  setGuestModeActive,
  setInMemoryToken,
} from './lib/api';
import {
  createEmptyProfile,
  isProfileReady,
  type CandidateProfile,
  type InterviewSessionRecord,
  type UserAccount,
} from './types';

type AppView = 'booting' | 'welcome' | 'auth' | 'onboarding' | 'dashboard';

export default function App() {
  const [view, setView] = useState<AppView>('booting');
  const [authMode, setAuthMode] = useState<AuthScreenMode>('login');
  const [user, setUser] = useState<UserAccount | null>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [profile, setProfile] = useState<CandidateProfile>(createEmptyProfile());
  const [sessions, setSessions] = useState<InterviewSessionRecord[]>([]);

  const loadAccountData = useCallback(async (authedUser: UserAccount) => {
    const [profRes, sesRes] = await Promise.all([profileApi.get(), sessionsApi.list()]);
    const loadedProfile = profRes.profile || createEmptyProfile(authedUser.fullName, authedUser.email);
    setProfile(loadedProfile);
    setSessions(sesRes.sessions || []);
    if (!isProfileReady(loadedProfile)) {
      setView('onboarding');
    } else {
      setView('dashboard');
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await authApi.me();
        if (!active) return;
        setInMemoryToken(res.token);
        setGuestModeActive(false);
        setUser(res.user);
        setIsGuest(false);
        await loadAccountData(res.user);
      } catch {
        if (!active) return;
        setInMemoryToken(null);
        setUser(null);
        setView('welcome');
      }
    })();
    return () => {
      active = false;
    };
  }, [loadAccountData]);

  const handleOpenAuth = (mode: 'login' | 'signup') => {
    setAuthMode(mode);
    setView('auth');
  };

  const handleAuthenticated = async (authedUser: UserAccount, token: string) => {
    setInMemoryToken(token);
    setGuestModeActive(false);
    setIsGuest(false);
    setUser(authedUser);
    await loadAccountData(authedUser);
  };

  const handleStartGuest = () => {
    setInMemoryToken(null);
    setGuestModeActive(true);
    setUser(null);
    setIsGuest(true);
    const guestProf = guestStorage.getProfile();
    const guestSessions = guestStorage.getSessions();
    setProfile(guestProf);
    setSessions(guestSessions);
    if (!isProfileReady(guestProf)) {
      setView('onboarding');
    } else {
      setView('dashboard');
    }
  };

  const handleSaveProfile = async (updated: CandidateProfile) => {
    if (isGuest) {
      const saved = guestStorage.saveProfile(updated);
      setProfile(saved);
      setView('dashboard');
      return;
    }
    const res = await profileApi.save(updated);
    setProfile(res.profile);
    setView('dashboard');
  };

  const handleSaveSession = async (record: InterviewSessionRecord) => {
    if (isGuest) {
      const saved = guestStorage.saveSession(record);
      setSessions((prev) => [saved, ...prev]);
      return;
    }
    const res = await sessionsApi.save(record);
    setSessions((prev) => [res.session, ...prev]);
  };

  const handleDeleteSession = async (id: string) => {
    if (isGuest) {
      guestStorage.deleteSession(id);
      setSessions((prev) => prev.filter((s) => s.id !== id));
      return;
    }
    await sessionsApi.remove(id);
    setSessions((prev) => prev.filter((s) => s.id !== id));
  };

  const handleLogout = async () => {
    if (!isGuest) {
      await authApi.logout().catch(() => {});
    }
    setInMemoryToken(null);
    setGuestModeActive(false);
    setUser(null);
    setIsGuest(false);
    setProfile(createEmptyProfile());
    setSessions([]);
    setView('welcome');
  };

  if (view === 'booting') {
    return (
      <div className="min-h-screen bg-[#070B14] flex items-center justify-center px-6">
        <div className="text-center space-y-3">
          <div className="mx-auto h-8 w-8 rounded-full border-2 border-blue-500 border-t-transparent animate-spin" />
          <p className="text-sm text-slate-400">Loading AI Interview Coach...</p>
        </div>
      </div>
    );
  }

  if (view === 'welcome') {
    return <WelcomePage onOpenAuth={handleOpenAuth} onStartGuest={handleStartGuest} />;
  }

  if (view === 'auth') {
    return (
      <AuthView
        initialMode={authMode}
        onBack={() => setView('welcome')}
        onAuthenticated={handleAuthenticated}
        onContinueGuest={handleStartGuest}
      />
    );
  }

  if (view === 'onboarding') {
    return (
      <div className="min-h-screen bg-[#070B14] text-slate-100 px-6 py-10">
        <div className="mx-auto max-w-3xl mb-6 flex items-center justify-between">
          <span className="text-base font-bold text-slate-50">AI Interview Coach</span>
          <button
            type="button"
            onClick={() => setView('dashboard')}
            className="text-xs font-medium text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            Skip for now
          </button>
        </div>
        <ProfileWizard
          initialProfile={profile}
          isGuest={isGuest}
          onSave={handleSaveProfile}
          title="Before We Begin — Tell Us About Yourself"
        />
      </div>
    );
  }

  return (
    <DashboardShell
      user={user}
      isGuest={isGuest}
      profile={profile}
      sessions={sessions}
      onSaveProfile={handleSaveProfile}
      onSaveSession={handleSaveSession}
      onDeleteSession={handleDeleteSession}
      onLogout={handleLogout}
      onSwitchToAuth={handleOpenAuth}
    />
  );
}
