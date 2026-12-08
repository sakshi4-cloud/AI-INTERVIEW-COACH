import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  Eye,
  EyeOff,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { authApi } from '../lib/api';
import type { CandidateProfile, InterviewSessionRecord, UserAccount } from '../types';
import { isProfileReady } from '../types';
import { LearningSessionView } from './LearningSessionView';
import { ProfileWizard } from './ProfileWizard';
import { SessionReportView } from './SessionReportView';
import { StrictInterviewView } from './StrictInterviewView';

type DashboardTab = 'overview' | 'history' | 'profile' | 'account';
type ActiveWorkspace =
  | { type: 'tab'; tab: DashboardTab }
  | { type: 'learning'; initialTopic?: string }
  | { type: 'strict' }
  | { type: 'report'; session: InterviewSessionRecord };

interface DashboardShellProps {
  user: UserAccount | null;
  isGuest: boolean;
  profile: CandidateProfile;
  sessions: InterviewSessionRecord[];
  onSaveProfile: (profile: CandidateProfile) => Promise<void>;
  onSaveSession: (session: InterviewSessionRecord) => Promise<void>;
  onDeleteSession: (id: string) => Promise<void>;
  onLogout: () => Promise<void>;
  onSwitchToAuth: (mode: 'login' | 'signup') => void;
}

export const DashboardShell: React.FC<DashboardShellProps> = ({
  user,
  isGuest,
  profile,
  sessions,
  onSaveProfile,
  onSaveSession,
  onDeleteSession,
  onLogout,
  onSwitchToAuth,
}) => {
  const [workspace, setWorkspace] = useState<ActiveWorkspace>({
    type: 'tab',
    tab: 'overview',
  });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<'all' | 'strict' | 'learning'>('all');
  const [historySearch, setHistorySearch] = useState('');

  // Change password state (authenticated accounts)
  const [currPwd, setCurrPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [pwdStatus, setPwdStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [pwdSaving, setPwdSaving] = useState(false);

  const stats = useMemo(() => {
    const strictSessions = sessions.filter(
      (s) => s.mode === 'strict' && typeof s.overallScore === 'number'
    );
    const learningSessions = sessions.filter((s) => s.mode === 'learning');
    const avgScore =
      strictSessions.length > 0
        ? Math.round(
            strictSessions.reduce((sum, s) => sum + (s.overallScore ?? 0), 0) /
              strictSessions.length
          )
        : null;
    const totalDurationSec = sessions.reduce((sum, s) => sum + (s.durationSec || 0), 0);
    const totalMinutes = Math.round(totalDurationSec / 60);

    const learningQuestionsCount = learningSessions.reduce(
      (sum, s) => sum + (s.learningSummary?.questionsPracticed || 0),
      0
    );

    // Real category averages across strict interviews
    const categoryTotals = {
      technicalAccuracy: 0,
      communicationClarity: 0,
      problemSolvingDepth: 0,
      roleRelevance: 0,
      confidenceStructure: 0,
    };
    let catCount = 0;
    for (const s of strictSessions) {
      if (s.strictEvaluation?.categoryScores) {
        catCount += 1;
        categoryTotals.technicalAccuracy += s.strictEvaluation.categoryScores.technicalAccuracy;
        categoryTotals.communicationClarity +=
          s.strictEvaluation.categoryScores.communicationClarity;
        categoryTotals.problemSolvingDepth +=
          s.strictEvaluation.categoryScores.problemSolvingDepth;
        categoryTotals.roleRelevance += s.strictEvaluation.categoryScores.roleRelevance;
        categoryTotals.confidenceStructure +=
          s.strictEvaluation.categoryScores.confidenceStructure;
      }
    }

    const categoryAverages =
      catCount > 0
        ? [
            {
              label: 'Technical Accuracy',
              score: Math.round(categoryTotals.technicalAccuracy / catCount),
            },
            {
              label: 'Communication',
              score: Math.round(categoryTotals.communicationClarity / catCount),
            },
            {
              label: 'Problem Solving',
              score: Math.round(categoryTotals.problemSolvingDepth / catCount),
            },
            {
              label: 'Role Relevance',
              score: Math.round(categoryTotals.roleRelevance / catCount),
            },
            {
              label: 'Structure',
              score: Math.round(categoryTotals.confidenceStructure / catCount),
            },
          ]
        : [];

    // Recommended topics derived from actual sessions first, then profile preferred topics
    const recMap = new Map<string, number>();
    for (const s of sessions) {
      for (const topic of s.recommendedTopics || []) {
        const clean = topic.trim();
        if (clean) recMap.set(clean, (recMap.get(clean) || 0) + 1);
      }
    }
    const derivedRecommendations = Array.from(recMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([t]) => t)
      .slice(0, 6);

    const recommendedTopics =
      derivedRecommendations.length > 0
        ? derivedRecommendations
        : profile.preferredTopics.slice(0, 6);

    return {
      totalSessions: sessions.length,
      strictCount: strictSessions.length,
      learningCount: learningSessions.length,
      avgScore,
      totalMinutes,
      learningQuestionsCount,
      recentStrict: strictSessions.slice(0, 5),
      categoryAverages,
      recommendedTopics,
    };
  }, [sessions, profile.preferredTopics]);

  const filteredSessions = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return sessions.filter((s) => {
      if (historyFilter !== 'all' && s.mode !== historyFilter) return false;
      if (
        q &&
        !s.title.toLowerCase().includes(q) &&
        !s.topicOrType.toLowerCase().includes(q) &&
        !s.targetRole.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [sessions, historyFilter, historySearch]);

  const profileComplete = isProfileReady(profile);

  const navigateTab = (tab: DashboardTab) => {
    setWorkspace({ type: 'tab', tab });
    setMobileNavOpen(false);
  };

  const handleCompleteAndViewReport = async (record: InterviewSessionRecord) => {
    await onSaveSession(record);
    setWorkspace({ type: 'report', session: record });
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdStatus(null);
    setPwdSaving(true);
    try {
      await authApi.changePassword({ currentPassword: currPwd, newPassword: newPwd });
      setPwdStatus({ type: 'ok', text: 'Your password has been updated.' });
      setCurrPwd('');
      setNewPwd('');
    } catch (err) {
      setPwdStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not update password.',
      });
    } finally {
      setPwdSaving(false);
    }
  };

  const navItems: Array<{ id: DashboardTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: 'history', label: 'Interview History', icon: <History className="h-4 w-4" /> },
    { id: 'profile', label: 'Profile & Resume', icon: <FileText className="h-4 w-4" /> },
    { id: 'account', label: 'Account Settings', icon: <Settings className="h-4 w-4" /> },
  ];

  const activeTab = workspace.type === 'tab' ? workspace.tab : null;

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[260px] lg:shrink-0 lg:flex-col border-r border-slate-800/90 bg-[#0A101E]">
        <div className="px-6 py-5 border-b border-slate-800/80">
          <button
            type="button"
            onClick={() => navigateTab('overview')}
            className="text-left text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap cursor-pointer"
          >
            AI Interview Coach
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTab(item.id)}
                className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-blue-600/15 text-blue-300 border border-blue-500/30'
                    : 'text-slate-300 hover:bg-slate-800/50 hover:text-white border border-transparent'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800/80 space-y-3">
          <div className="rounded-lg border border-slate-800 bg-[#070B14] p-3">
            <p className="text-xs font-medium text-slate-200 truncate">
              {isGuest ? 'Guest Practice Session' : user?.fullName || profile.fullName}
            </p>
            <p className="text-xs text-slate-400 truncate mt-0.5">
              {isGuest ? 'Local browser storage only' : user?.email}
            </p>
          </div>
          {isGuest ? (
            <button
              type="button"
              onClick={() => onSwitchToAuth('signup')}
              className="w-full rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-500 transition-colors cursor-pointer"
            >
              Create Account to Save
            </button>
          ) : (
            <button
              type="button"
              onClick={onLogout}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 hover:border-slate-500 hover:text-white transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Log Out
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-[260px] bg-[#0A101E] border-r border-slate-800 flex flex-col">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <span className="text-base font-bold text-slate-50">AI Interview Coach</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close menu"
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTab(item.id)}
                  className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium cursor-pointer ${
                    activeTab === item.id
                      ? 'bg-blue-600/15 text-blue-300'
                      : 'text-slate-300 hover:bg-slate-800/50'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
            <div className="p-4 border-t border-slate-800">
              {isGuest ? (
                <button
                  type="button"
                  onClick={() => onSwitchToAuth('signup')}
                  className="w-full rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Create Account
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onLogout}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Log Out
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-[#070B14]/90 backdrop-blur-md px-5 sm:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden rounded-lg border border-slate-700 p-2 text-slate-300 hover:text-white cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="text-xs sm:text-sm text-slate-400 truncate">
              <span>AI Interview Coach</span>
              <span className="mx-2" aria-hidden="true">
                /
              </span>
              <span className="text-slate-100 font-medium">
                {workspace.type === 'learning'
                  ? 'Learning Mode'
                  : workspace.type === 'strict'
                  ? 'Strict Interview Mode'
                  : workspace.type === 'report'
                  ? 'Session Report'
                  : workspace.tab === 'overview'
                  ? 'Dashboard'
                  : workspace.tab === 'history'
                  ? 'Interview History'
                  : workspace.tab === 'profile'
                  ? 'Profile & Resume'
                  : 'Account Settings'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {workspace.type === 'tab' && (
              <button
                type="button"
                onClick={() => setWorkspace({ type: 'strict' })}
                className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                New Strict Interview
              </button>
            )}
          </div>
        </header>

        {/* Guest Mode Notice */}
        {isGuest && (
          <div className="border-b border-amber-500/20 bg-amber-500/10 px-5 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-100">
            <span>
              You are in <strong>Guest Mode</strong>. Practice sessions are stored locally in your
              browser and remain separate from authenticated accounts.
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onSwitchToAuth('signup')}
                className="font-semibold text-amber-200 underline hover:text-white cursor-pointer"
              >
                Sign Up for Permanent Account
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="text-amber-300/80 hover:text-white cursor-pointer"
              >
                Exit Guest Mode
              </button>
            </div>
          </div>
        )}

        {/* Viewport Content */}
        <main className="flex-1 px-5 sm:px-8 py-8">
          {workspace.type === 'learning' && (
            <LearningSessionView
              profile={profile}
              userId={user?.id || 'guest'}
              isGuest={isGuest}
              initialTopic={workspace.initialTopic}
              onExit={() => navigateTab('overview')}
              onCompleteSession={handleCompleteAndViewReport}
            />
          )}

          {workspace.type === 'strict' && (
            <StrictInterviewView
              profile={profile}
              userId={user?.id || 'guest'}
              isGuest={isGuest}
              onExit={() => navigateTab('overview')}
              onCompleteSession={handleCompleteAndViewReport}
            />
          )}

          {workspace.type === 'report' && (
            <SessionReportView
              session={workspace.session}
              onBack={() => navigateTab('overview')}
              onPracticeTopic={(topic) =>
                setWorkspace({ type: 'learning', initialTopic: topic })
              }
            />
          )}

          {workspace.type === 'tab' && workspace.tab === 'overview' && (
            <div className="mx-auto max-w-6xl space-y-8">
              {/* Main Dashboard Heading */}
              <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
                <div>
                  <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-50">
                    Your Next Interview Starts Here.
                  </h1>
                  <p className="mt-2 text-base text-slate-300 max-w-2xl">
                    Learn, practise and experience realistic interviews with your personal AI
                    Interview Coach.
                  </p>
                </div>
                {!profileComplete && (
                  <button
                    type="button"
                    onClick={() => navigateTab('profile')}
                    className="inline-flex items-center gap-2 rounded-lg border border-blue-500/40 bg-blue-500/10 px-4 py-2 text-xs font-medium text-blue-200 hover:bg-blue-500/20 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <UserCheck className="h-4 w-4" />
                    Complete Profile &amp; Resume
                  </button>
                )}
              </div>

              {/* Two Prominent Mode-Selection Cards */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* CARD 1: LEARNING MODE */}
                <div className="rounded-xl border border-indigo-500/35 bg-[#0E1525] p-7 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-xs font-medium text-indigo-400">
                        Mode 01 · Guided Coaching
                      </span>
                      <BookOpen className="h-5 w-5 text-indigo-400 shrink-0" />
                    </div>
                    <h2 className="mt-3 text-2xl font-bold text-slate-50">LEARNING MODE</h2>
                    <p className="mt-3 text-sm leading-relaxed text-slate-300">
                      Learn how to answer interview questions, understand concepts and improve your
                      interview skills at your own pace.
                    </p>
                  </div>
                  <div className="mt-7 pt-5 border-t border-slate-800/80 flex items-center justify-between gap-4">
                    <span className="text-xs text-slate-400">
                      Concept primers · Interactive Q&amp;A · Model answers
                    </span>
                    <button
                      type="button"
                      onClick={() => setWorkspace({ type: 'learning' })}
                      className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Start Learning
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* CARD 2: STRICT INTERVIEW MODE */}
                <div className="rounded-xl border border-blue-500/35 bg-[#0E1525] p-7 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-xs font-medium text-blue-400">
                        Mode 02 · Realistic Assessment
                      </span>
                      <ClipboardCheck className="h-5 w-5 text-blue-400 shrink-0" />
                    </div>
                    <h2 className="mt-3 text-2xl font-bold text-slate-50">
                      STRICT INTERVIEW MODE
                    </h2>
                    <p className="mt-3 text-sm leading-relaxed text-slate-300">
                      Experience a realistic professional interview. Answer independently and
                      receive an honest performance evaluation after completion.
                    </p>
                  </div>
                  <div className="mt-7 pt-5 border-t border-slate-800/80 flex items-center justify-between gap-4">
                    <span className="text-xs text-slate-400">
                      Timed · Unassisted · Full hiring scorecard
                    </span>
                    <button
                      type="button"
                      onClick={() => setWorkspace({ type: 'strict' })}
                      className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Start Strict Interview
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Interview Statistics Strip (Real Data Only) */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-5">
                  <p className="text-xs text-slate-400">Completed Sessions</p>
                  <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-50">
                    {stats.totalSessions}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                    {stats.strictCount} Strict · {stats.learningCount} Learning
                  </p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-5">
                  <p className="text-xs text-slate-400">Average Strict Score</p>
                  <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-50">
                    {stats.avgScore !== null ? `${stats.avgScore}%` : '—'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {stats.strictCount > 0
                      ? `Across ${stats.strictCount} evaluated interview${
                          stats.strictCount > 1 ? 's' : ''
                        }`
                      : 'Complete a Strict Interview'}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-5">
                  <p className="text-xs text-slate-400">Learning Progress</p>
                  <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-50">
                    {stats.learningQuestionsCount}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Coached questions practiced
                  </p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-5">
                  <p className="text-xs text-slate-400">Total Practice Time</p>
                  <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-50">
                    {stats.totalMinutes}m
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Recorded across sessions</p>
                </div>
              </div>

              {/* Performance Breakdown & Resume/Profile Card */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-[#0E1525] p-6 space-y-5">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h2 className="text-base font-semibold text-slate-50 flex items-center gap-2">
                        <BarChart3 className="h-4 w-4 text-blue-400" />
                        Recent Performance &amp; Competency Trends
                      </h2>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Calculated strictly from your completed Strict Interview evaluations.
                      </p>
                    </div>
                  </div>

                  {stats.categoryAverages.length > 0 ? (
                    <div className="space-y-3.5">
                      {stats.categoryAverages.map((cat) => (
                        <div key={cat.label} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-slate-300">{cat.label}</span>
                            <span className="font-mono tabular-nums font-semibold text-slate-100">
                              {cat.score}%
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-[#070B14] overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                cat.score >= 75
                                  ? 'bg-emerald-500'
                                  : cat.score >= 55
                                  ? 'bg-blue-500'
                                  : 'bg-amber-500'
                              }`}
                              style={{ width: `${cat.score}%` }}
                            />
                          </div>
                        </div>
                      ))}

                      {stats.recentStrict.length > 0 && (
                        <div className="pt-4 border-t border-slate-800">
                          <p className="text-xs font-medium text-slate-400 mb-2.5">
                            Recent Strict Scores
                          </p>
                          <div className="flex flex-wrap gap-3">
                            {stats.recentStrict.map((s) => (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => setWorkspace({ type: 'report', session: s })}
                                className="rounded-lg border border-slate-800 bg-[#070B14] px-3 py-2 text-left hover:border-slate-600 transition-colors cursor-pointer"
                              >
                                <p className="text-xs font-mono tabular-nums font-bold text-slate-100">
                                  {s.overallScore}/100
                                </p>
                                <p className="text-xs text-slate-400 truncate max-w-[140px]">
                                  {s.topicOrType}
                                </p>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-lg border border-slate-800/80 bg-[#070B14] p-6 text-center space-y-3">
                      <p className="text-sm font-medium text-slate-200">
                        No Strict Interview evaluations recorded yet
                      </p>
                      <p className="text-xs text-slate-400 max-w-md mx-auto">
                        Once you complete your first Strict Interview, your real competency
                        averages and score history will appear here.
                      </p>
                      <button
                        type="button"
                        onClick={() => setWorkspace({ type: 'strict' })}
                        className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 cursor-pointer"
                      >
                        Take First Strict Interview
                      </button>
                    </div>
                  )}
                </div>

                {/* Resume / Profile Summary + Recommended Topics */}
                <div className="lg:col-span-5 space-y-6">
                  <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-6 space-y-4">
                    <div className="flex items-center justify-between gap-4">
                      <h2 className="text-base font-semibold text-slate-50">
                        Candidate Profile &amp; Resume
                      </h2>
                      <button
                        type="button"
                        onClick={() => navigateTab('profile')}
                        className="text-xs font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
                      >
                        Edit Profile
                      </button>
                    </div>

                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-400">Target Role</span>
                        <span className="font-medium text-slate-100 text-right">
                          {profile.targetRole || 'Not specified'}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-400">Education</span>
                        <span className="text-slate-200 text-right">
                          {profile.qualification || 'Not specified'}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-400">Experience</span>
                        <span className="text-slate-200 text-right">
                          {profile.experienceLevel || 'Fresher'}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-400">Resume</span>
                        <span className="text-slate-200 text-right truncate max-w-[180px]">
                          {profile.resumeFileName ||
                            (profile.resumeText ? 'Resume text added' : 'Not uploaded')}
                        </span>
                      </div>
                    </div>

                    {profile.skills.length > 0 && (
                      <p className="text-xs text-slate-400 leading-relaxed pt-2 border-t border-slate-800">
                        <span className="text-slate-300 font-medium">Skills: </span>
                        {profile.skills.slice(0, 8).join(' · ')}
                        {profile.skills.length > 8 ? ` +${profile.skills.length - 8} more` : ''}
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-6 space-y-3">
                    <h2 className="text-base font-semibold text-slate-50">
                      Recommended Practice Topics
                    </h2>
                    {stats.recommendedTopics.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {stats.recommendedTopics.map((topic) => (
                          <button
                            key={topic}
                            type="button"
                            onClick={() =>
                              setWorkspace({ type: 'learning', initialTopic: topic })
                            }
                            className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3 py-1.5 text-xs font-medium text-indigo-200 hover:border-indigo-400 hover:bg-indigo-500/20 transition-colors cursor-pointer"
                          >
                            {topic}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Complete a Learning or Strict session—or select preferred topics in your
                        profile—to see tailored practice recommendations here.
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Previous Interview History Preview */}
              <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-6 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-base font-semibold text-slate-50">
                    Previous Interview History
                  </h2>
                  {sessions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => navigateTab('history')}
                      className="text-xs font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
                    >
                      View All ({sessions.length})
                    </button>
                  )}
                </div>

                {sessions.length === 0 ? (
                  <p className="text-sm text-slate-400">
                    No completed sessions yet. Start with Learning Mode to practise concepts or
                    Strict Interview Mode to receive your first performance report.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-800 text-xs text-slate-400">
                          <th className="pb-2.5 font-medium">Session</th>
                          <th className="pb-2.5 font-medium">Mode</th>
                          <th className="pb-2.5 font-medium">Date</th>
                          <th className="pb-2.5 font-medium text-right">Score / Outcome</th>
                          <th className="pb-2.5 font-medium text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {sessions.slice(0, 5).map((s) => (
                          <tr key={s.id} className="hover:bg-slate-800/25">
                            <td className="py-3 pr-4">
                              <p className="font-medium text-slate-100">{s.title}</p>
                              <p className="text-xs text-slate-400">{s.targetRole}</p>
                            </td>
                            <td className="py-3 pr-4 text-xs text-slate-300">
                              {s.mode === 'strict' ? 'Strict Interview' : 'Learning Mode'}
                            </td>
                            <td className="py-3 pr-4 text-xs font-mono tabular-nums text-slate-400">
                              {new Date(s.completedAt).toLocaleDateString()}
                            </td>
                            <td className="py-3 pr-4 text-right text-xs font-mono tabular-nums text-slate-200">
                              {typeof s.overallScore === 'number'
                                ? `${s.overallScore}/100 · ${s.hiringSignal}`
                                : `${s.learningSummary?.questionsPracticed || 0} Qs Practised`}
                            </td>
                            <td className="py-3 text-right">
                              <button
                                type="button"
                                onClick={() => setWorkspace({ type: 'report', session: s })}
                                className="text-xs font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
                              >
                                View Report
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {workspace.type === 'tab' && workspace.tab === 'history' && (
            <div className="mx-auto max-w-5xl space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold text-slate-50">Interview History</h1>
                  <p className="text-sm text-slate-400 mt-1">
                    Review transcripts, coaching takeaways, and Strict Interview scorecards.
                  </p>
                </div>
                <div className="flex items-center gap-2 rounded-lg bg-[#0E1525] p-1 border border-slate-800">
                  {(['all', 'strict', 'learning'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setHistoryFilter(tab)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize cursor-pointer ${
                        historyFilter === tab
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {tab === 'all' ? 'All' : tab === 'strict' ? 'Strict' : 'Learning'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative max-w-md">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Search by topic, role, or title..."
                  className="w-full rounded-lg border border-slate-800 bg-[#0E1525] pl-10 pr-4 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
              </div>

              {filteredSessions.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-10 text-center space-y-3">
                  <p className="text-sm font-medium text-slate-200">No matching sessions found</p>
                  <p className="text-xs text-slate-400">
                    Start a Learning Mode or Strict Interview session to build your history.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredSessions.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-xl border border-slate-800 bg-[#0E1525] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                          <span className="font-medium text-slate-200">
                            {s.mode === 'strict' ? 'Strict Interview' : 'Learning Mode'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{s.topicOrType}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {new Date(s.completedAt).toLocaleString([], {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })}
                          </span>
                        </div>
                        <h3 className="text-base font-semibold text-slate-50">{s.title}</h3>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        {typeof s.overallScore === 'number' && (
                          <span className="rounded-md border border-slate-700 bg-[#070B14] px-2.5 py-1 text-xs font-mono tabular-nums font-semibold text-slate-100">
                            {s.overallScore}/100
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => setWorkspace({ type: 'report', session: s })}
                          className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 cursor-pointer"
                        >
                          View Report
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSession(s.id)}
                          aria-label={`Delete ${s.title}`}
                          className="rounded-lg border border-slate-700 p-2 text-slate-400 hover:border-rose-500/50 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {workspace.type === 'tab' && workspace.tab === 'profile' && (
            <ProfileWizard
              initialProfile={profile}
              isGuest={isGuest}
              onSave={async (updated) => {
                await onSaveProfile(updated);
                navigateTab('overview');
              }}
              onCancel={() => navigateTab('overview')}
              title="Edit Candidate Profile & Resume"
            />
          )}

          {workspace.type === 'tab' && workspace.tab === 'account' && (
            <div className="mx-auto max-w-2xl space-y-6">
              <div>
                <h1 className="text-2xl font-bold text-slate-50">Account &amp; Security</h1>
                <p className="text-sm text-slate-400 mt-1">
                  Manage your authentication session and credentials.
                </p>
              </div>

              {isGuest ? (
                <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-6 space-y-4">
                  <h2 className="text-base font-semibold text-slate-50">Guest Mode Active</h2>
                  <p className="text-sm text-slate-300">
                    You are currently practising in Guest Mode. Your profile and interview records
                    exist only in this browser and are separate from registered accounts.
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => onSwitchToAuth('signup')}
                      className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 cursor-pointer"
                    >
                      Create Free Account
                    </button>
                    <button
                      type="button"
                      onClick={() => onSwitchToAuth('login')}
                      className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 hover:border-slate-500 cursor-pointer"
                    >
                      Sign In to Existing Account
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-6 space-y-3 text-sm">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Account Holder</span>
                      <span className="font-medium text-slate-100">{user?.fullName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Email</span>
                      <span className="text-slate-200">{user?.email}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Member Since</span>
                      <span className="font-mono tabular-nums text-slate-300">
                        {user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : '—'}
                      </span>
                    </div>
                  </div>

                  <form
                    onSubmit={handleChangePassword}
                    className="rounded-xl border border-slate-800 bg-[#0E1525] p-6 space-y-4"
                  >
                    <h2 className="text-base font-semibold text-slate-50">Change Password</h2>
                    {pwdStatus && (
                      <div
                        className={`rounded-lg border px-4 py-2.5 text-sm ${
                          pwdStatus.type === 'ok'
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                            : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                        }`}
                      >
                        {pwdStatus.text}
                      </div>
                    )}

                    <div>
                      <label htmlFor="acc-curr-pwd" className="block text-xs font-medium text-slate-300 mb-1.5">
                        Current Password
                      </label>
                      <input
                        id="acc-curr-pwd"
                        type={showPwd ? 'text' : 'password'}
                        required
                        value={currPwd}
                        onChange={(e) => setCurrPwd(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3.5 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label htmlFor="acc-new-pwd" className="block text-xs font-medium text-slate-300">
                          New Password (8+ chars, upper, lower, number, symbol)
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowPwd((p) => !p)}
                          className="text-xs text-slate-400 hover:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          {showPwd ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          {showPwd ? 'Hide' : 'Show'}
                        </button>
                      </div>
                      <input
                        id="acc-new-pwd"
                        type={showPwd ? 'text' : 'password'}
                        required
                        value={newPwd}
                        onChange={(e) => setNewPwd(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3.5 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                      />
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <button
                        type="button"
                        onClick={onLogout}
                        className="text-xs text-rose-400 hover:text-rose-300 cursor-pointer"
                      >
                        Log out of this session
                      </button>
                      <button
                        type="submit"
                        disabled={pwdSaving}
                        className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
                      >
                        {pwdSaving ? 'Updating...' : 'Update Password'}
                      </button>
                    </div>
                  </form>
                </>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
