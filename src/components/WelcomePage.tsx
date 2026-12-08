import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  ShieldCheck,
} from 'lucide-react';

interface WelcomePageProps {
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onStartGuest: () => void;
}

export const WelcomePage: React.FC<WelcomePageProps> = ({ onOpenAuth, onStartGuest }) => {
  const [imageError, setImageError] = useState(false);

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#070B14]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0"
          >
            AI Interview Coach
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            <a
              href="#modes"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Modes
            </a>
            <a
              href="#workflow"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#evaluation"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Evaluation
            </a>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              Create Account
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Section */}
        <section className="mx-auto max-w-[1200px] px-6 pt-14 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm font-medium text-blue-400 mb-3">
                Your Personal AI-Powered Interview Preparation Partner
              </p>
              <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-slate-50 leading-[1.1]">
                Your Next Interview Starts Here.
              </h1>
              <p className="mt-5 max-w-xl text-base sm:text-lg leading-relaxed text-slate-300">
                Learn, practise and experience realistic interviews with your personal AI
                Interview Coach. Built for college students, freshers, and job seekers preparing
                for real hiring conversations.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                >
                  Start Preparing Free
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onStartGuest}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0E1525] px-5 py-3 text-sm font-medium text-slate-200 hover:border-slate-500 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                >
                  Try Guest Mode
                </button>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                <span>Resume-Aware Questioning</span>
                <span aria-hidden="true">·</span>
                <span>Guided Learning Mode</span>
                <span aria-hidden="true">·</span>
                <span>Honest Strict Evaluations</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[280px] overflow-hidden rounded-xl border border-slate-800 bg-[#0E1525]">
                {!imageError ? (
                  <img
                    src="/src/assets/images/hero_interview_studio_1796752547438.jpg"
                    alt="Minimalist deep-navy interview preparation workspace with laptop analytics"
                    referrerPolicy="no-referrer"
                    onError={() => setImageError(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full min-h-[320px] flex-col justify-between bg-gradient-to-br from-[#0E1525] via-[#121D34] to-[#171B36] p-8">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>AI Interview Coach Studio</span>
                      <span className="font-mono tabular-nums">Learning · Strict</span>
                    </div>
                    <div className="space-y-3">
                      <p className="text-lg font-semibold text-slate-100">
                        Two Focused Environments
                      </p>
                      <p className="text-sm text-slate-300">
                        Switch seamlessly between collaborative coaching and unassisted interview
                        simulation tailored to your resume.
                      </p>
                    </div>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#070B14]/85 via-[#070B14]/20 to-transparent" />
                <div className="absolute bottom-0 left-0 right-0 p-6">
                  <p className="text-xs text-slate-300">
                    Tailored to Your Resume · Real-Time Coaching or Strict Assessment
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Two Core Modes Section */}
        <section id="modes" className="border-t border-slate-800/80 bg-[#0A101E] py-16 lg:py-20">
          <div className="mx-auto max-w-[1200px] px-6">
            <div className="max-w-2xl">
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-50">
                Two Distinct Modes Built for Real Readiness
              </h2>
              <p className="mt-3 text-sm sm:text-base text-slate-300">
                Practice at your own pace when building foundational clarity, then switch to Strict
                Interview Mode when you want an honest measure of your readiness.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-xl border border-indigo-500/30 bg-[#0E1525] p-7 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-xs font-medium text-indigo-400">
                      Guided Preparation
                    </span>
                    <BookOpen className="h-5 w-5 text-indigo-400 shrink-0" />
                  </div>
                  <h3 className="mt-3 text-xl font-bold text-slate-50">Learning Mode</h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-300">
                    Learn how to answer interview questions, understand concepts and improve your
                    interview skills at your own pace.
                  </p>
                  <ul className="mt-6 space-y-2.5 text-sm text-slate-300">
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="h-4 w-4 text-indigo-400 mt-0.5 shrink-0" />
                      <span>Concept primers and optional structural hints before answering</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="h-4 w-4 text-indigo-400 mt-0.5 shrink-0" />
                      <span>Ask follow-up clarifying questions to your AI coach anytime</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="h-4 w-4 text-indigo-400 mt-0.5 shrink-0" />
                      <span>Receive tailored model answers and retry until confident</span>
                    </li>
                  </ul>
                </div>

                <div className="mt-8 pt-5 border-t border-slate-800/80 flex items-center justify-between gap-4">
                  <span className="text-xs text-slate-400">Self-paced · Interactive Coaching</span>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('signup')}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Start Learning
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-blue-500/30 bg-[#0E1525] p-7 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-xs font-medium text-blue-400">
                      Realistic Simulation
                    </span>
                    <ClipboardCheck className="h-5 w-5 text-blue-400 shrink-0" />
                  </div>
                  <h3 className="mt-3 text-xl font-bold text-slate-50">Strict Interview Mode</h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-300">
                    Experience a realistic professional interview. Answer independently and receive
                    an honest performance evaluation after completion.
                  </p>
                  <ul className="mt-6 space-y-2.5 text-sm text-slate-300">
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="h-4 w-4 text-blue-400 mt-0.5 shrink-0" />
                      <span>Zero hints or mid-interview coaching — authentic hiring pacing</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="h-4 w-4 text-blue-400 mt-0.5 shrink-0" />
                      <span>Contextual follow-up probes based on your answers and resume</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="h-4 w-4 text-blue-400 mt-0.5 shrink-0" />
                      <span>Comprehensive post-interview scorecard and per-question critique</span>
                    </li>
                  </ul>
                </div>

                <div className="mt-8 pt-5 border-t border-slate-800/80 flex items-center justify-between gap-4">
                  <span className="text-xs text-slate-400">Timed · Unassisted Evaluation</span>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('signup')}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Start Strict Interview
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="workflow" className="border-t border-slate-800/80 py-16 lg:py-20">
          <div className="mx-auto max-w-[1200px] px-6">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-50">
              How Your Preparation Works
            </h2>
            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
              <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-6">
                <FileText className="h-5 w-5 text-blue-400" />
                <h3 className="mt-4 text-base font-semibold text-slate-50">
                  01. Share Profile & Resume
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">
                  Complete a quick multi-step profile or upload your PDF/DOCX resume so questions
                  adapt to your education, projects, and target role.
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-6">
                <BookOpen className="h-5 w-5 text-indigo-400" />
                <h3 className="mt-4 text-base font-semibold text-slate-50">
                  02. Master Concepts & Structure
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">
                  Use Learning Mode to practise difficult topics, clarify concepts interactively,
                  and refine strong answers without pressure.
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-6">
                <ShieldCheck className="h-5 w-5 text-blue-400" />
                <h3 className="mt-4 text-base font-semibold text-slate-50">
                  03. Measure Real Readiness
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">
                  Complete a Strict Interview, track real score trends on your dashboard, and focus
                  on recommended practice topics derived from your gaps.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Evaluation CTA */}
        <section id="evaluation" className="border-t border-slate-800/80 bg-[#0A101E] py-14">
          <div className="mx-auto max-w-[1200px] px-6 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="max-w-xl">
              <h2 className="text-2xl font-bold text-slate-50">
                Ready to practise with honest, actionable feedback?
              </h2>
              <p className="mt-2 text-sm text-slate-300">
                Create an account to save your candidate profile, resume insights, and full
                interview history, or explore first in Guest Mode.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-200 hover:border-slate-500 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Create Free Account
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800/80 py-8">
        <div className="mx-auto max-w-[1200px] px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <span>AI Interview Coach — Personal Interview Preparation Platform</span>
          <span>Account sessions secured · Guest practice stored locally</span>
        </div>
      </footer>
    </div>
  );
};
