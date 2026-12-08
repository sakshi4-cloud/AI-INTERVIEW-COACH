import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ClipboardCheck,
  Clock,
  Mic,
  MicOff,
  ShieldAlert,
} from 'lucide-react';
import { interviewApi } from '../lib/api';
import type {
  CandidateProfile,
  InterviewSessionRecord,
  StrictQuestionTurn,
} from '../types';

interface StrictInterviewViewProps {
  profile: CandidateProfile;
  userId: string;
  isGuest: boolean;
  onExit: () => void;
  onCompleteSession: (session: InterviewSessionRecord) => Promise<void>;
}

const INTERVIEW_FORMATS = [
  {
    id: 'Comprehensive Role Interview',
    desc: 'Balanced mix of introduction, core technical depth, resume deep-dive, and behavioral scenarios.',
  },
  {
    id: 'Technical & Problem Solving',
    desc: 'Focused assessment of role-specific technical concepts, debugging, and engineering trade-offs.',
  },
  {
    id: 'Resume & Project Deep-Dive',
    desc: 'Detailed verification of your listed projects, architectural decisions, and hands-on contributions.',
  },
  {
    id: 'Behavioral & HR Assessment',
    desc: 'Structured situational and collaboration questions evaluated for ownership, clarity, and impact.',
  },
];

export const StrictInterviewView: React.FC<StrictInterviewViewProps> = ({
  profile,
  userId,
  isGuest,
  onExit,
  onCompleteSession,
}) => {
  const [stage, setStage] = useState<'briefing' | 'live' | 'evaluating'>('briefing');
  const [interviewType, setInterviewType] = useState(INTERVIEW_FORMATS[0].id);
  const [totalQuestions, setTotalQuestions] = useState(5);

  const [interviewerNote, setInterviewerNote] = useState('');
  const [currentCategory, setCurrentCategory] = useState('');
  const [currentQuestion, setCurrentQuestion] = useState('');
  const [turns, setTurns] = useState<StrictQuestionTurn[]>([]);
  const [answerText, setAnswerText] = useState('');

  const [questionElapsedSec, setQuestionElapsedSec] = useState(0);
  const [totalElapsedSec, setTotalElapsedSec] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [speechSupported, setSpeechSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => unknown;
      webkitSpeechRecognition?: new () => unknown;
    };
    setSpeechSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
  }, []);

  useEffect(() => {
    if (stage !== 'live') return;
    const timer = window.setInterval(() => {
      setQuestionElapsedSec((s) => s + 1);
      setTotalElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [stage]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const toggleDictation = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        continuous: boolean;
        interimResults: boolean;
        lang: string;
        onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        continuous: boolean;
        interimResults: boolean;
        lang: string;
        onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    const rec = new SpeechRec();
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = 'en-US';
    rec.onresult = (event) => {
      const last = event.results[event.results.length - 1];
      const transcript = last?.[0]?.transcript;
      if (transcript) {
        setAnswerText((prev) => (prev ? `${prev.trim()} ${transcript.trim()}` : transcript.trim()));
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
    recognitionRef.current = rec;
    setListening(true);
  };

  const beginInterview = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await interviewApi.startStrict({
        profile,
        interviewType,
        totalQuestions,
      });
      setInterviewerNote(res.interviewerGreeting);
      setCurrentCategory(res.category);
      setCurrentQuestion(res.question);
      setTurns([]);
      setAnswerText('');
      setQuestionElapsedSec(0);
      setTotalElapsedSec(0);
      setStage('live');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start Strict Interview.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
    }

    const recordedTurn: StrictQuestionTurn = {
      questionNumber: turns.length + 1,
      category: currentCategory,
      question: currentQuestion,
      answer: answerText.trim(),
      timeSpentSec: questionElapsedSec,
    };

    const nextTurns = [...turns, recordedTurn];
    setTurns(nextTurns);
    setAnswerText('');
    setError(null);

    if (nextTurns.length >= totalQuestions) {
      await finishAndEvaluate(nextTurns);
      return;
    }

    setLoading(true);
    try {
      const res = await interviewApi.nextStrict({
        profile,
        interviewType,
        turns: nextTurns,
        totalQuestions,
      });
      setInterviewerNote(res.transitionNote);
      setCurrentCategory(res.category);
      setCurrentQuestion(res.question);
      setQuestionElapsedSec(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load next question.');
    } finally {
      setLoading(false);
    }
  };

  const finishAndEvaluate = async (finalTurns: StrictQuestionTurn[]) => {
    setStage('evaluating');
    setError(null);
    try {
      const { evaluation } = await interviewApi.evaluateStrict({
        profile,
        interviewType,
        turns: finalTurns,
      });

      const now = new Date().toISOString();
      const record: InterviewSessionRecord = {
        id: `strict_${Date.now()}`,
        userId,
        isGuest,
        mode: 'strict',
        title: `${interviewType} (${profile.targetRole || 'Candidate'})`,
        targetRole: profile.targetRole || 'Candidate',
        topicOrType: interviewType,
        createdAt: now,
        completedAt: now,
        durationSec: totalElapsedSec,
        overallScore: evaluation.overallScore,
        hiringSignal: evaluation.hiringSignal,
        strictEvaluation: evaluation,
        recommendedTopics: evaluation.recommendedTopics,
      };
      await onCompleteSession(record);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete interview evaluation.');
      setStage('live');
    }
  };

  if (stage === 'briefing') {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0E1525] px-3.5 py-2 text-sm font-medium text-slate-200 hover:border-slate-500 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Dashboard
          </button>
          <span className="text-xs font-medium text-blue-400">Strict Interview Mode</span>
        </div>

        <div className="rounded-xl border border-blue-500/30 bg-[#0E1525] p-6 sm:p-8 space-y-6">
          <div>
            <div className="flex items-center gap-2 text-blue-400 text-xs font-medium mb-2">
              <ClipboardCheck className="h-4 w-4" />
              <span>Formal Assessment · Unassisted</span>
            </div>
            <h1 className="text-2xl font-bold text-slate-50">Strict Interview Briefing</h1>
            <p className="mt-1.5 text-sm text-slate-300">
              Experience a realistic professional interview. Answer independently and receive an
              honest performance evaluation after completion.
            </p>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#070B14] p-4 space-y-2 text-xs text-slate-300">
            <p className="font-semibold text-slate-100 flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-blue-400" />
              Interview Conditions
            </p>
            <p>• No hints, sample answers, or mid-interview coaching are provided.</p>
            <p>• Each answer is timed and recorded toward your final hiring evaluation.</p>
            <p>• Honest scoring reflects accuracy, clarity, depth, and role alignment.</p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
            >
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-200 mb-2">
              Select Interview Format
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {INTERVIEW_FORMATS.map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => setInterviewType(fmt.id)}
                  className={`rounded-lg border p-3.5 text-left transition-colors cursor-pointer ${
                    interviewType === fmt.id
                      ? 'border-blue-500 bg-blue-500/15 text-slate-50'
                      : 'border-slate-700 bg-[#070B14] text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <p className="text-sm font-semibold">{fmt.id}</p>
                  <p className="mt-1 text-xs text-slate-400 leading-relaxed">{fmt.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-200 mb-2">
              Interview Length
            </label>
            <div className="grid grid-cols-2 gap-3 max-w-sm">
              {[5, 7].map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => setTotalQuestions(count)}
                  className={`rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                    totalQuestions === count
                      ? 'border-blue-500 bg-blue-500/15 text-slate-50'
                      : 'border-slate-700 bg-[#070B14] text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <span className="font-mono tabular-nums">{count}</span> Questions
                </button>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-800 flex items-center justify-between gap-4">
            <span className="text-xs text-slate-400">
              Candidate: {profile.fullName || 'Guest'} · Role: {profile.targetRole || 'General'}
            </span>
            <button
              type="button"
              onClick={beginInterview}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {loading ? 'Starting Interview...' : 'Begin Strict Interview'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (stage === 'evaluating') {
    return (
      <div className="mx-auto max-w-2xl py-20 text-center">
        <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-10 space-y-4">
          <div className="mx-auto h-10 w-10 rounded-full border-2 border-blue-500 border-t-transparent animate-spin" />
          <h2 className="text-xl font-bold text-slate-50">Evaluating Your Interview Performance</h2>
          <p className="text-sm text-slate-300 max-w-md mx-auto">
            Reviewing each response across technical accuracy, clarity, depth, and role alignment to
            prepare your honest scorecard.
          </p>
        </div>
      </div>
    );
  }

  const currentNumber = turns.length + 1;
  const isFinalQuestion = currentNumber >= totalQuestions;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Live Interview Header */}
      <div className="rounded-xl border border-slate-800 bg-[#0E1525] px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs text-blue-400 font-medium">{interviewType}</p>
          <p className="text-sm font-semibold text-slate-100 mt-0.5 font-mono tabular-nums">
            Question {currentNumber} of {totalQuestions} · {currentCategory}
          </p>
        </div>

        <div className="flex items-center gap-5 text-xs font-mono tabular-nums text-slate-300">
          <div className="flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            <span>
              Q: {Math.floor(questionElapsedSec / 60)}:
              {String(questionElapsedSec % 60).padStart(2, '0')}
            </span>
          </div>
          <div>
            Total: {Math.floor(totalElapsedSec / 60)}:
            {String(totalElapsedSec % 60).padStart(2, '0')}
          </div>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
        <div
          className="h-full bg-blue-500 transition-transform duration-300"
          style={{ width: `${(currentNumber / totalQuestions) * 100}%` }}
        />
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          {error}
        </div>
      )}

      {/* Interviewer Prompt */}
      <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-6 sm:p-8 space-y-4">
        {interviewerNote && (
          <p className="text-sm text-slate-400 italic">{interviewerNote}</p>
        )}
        <h2 className="text-xl font-semibold text-slate-50 leading-snug">{currentQuestion}</h2>
      </div>

      {/* Candidate Answer Area */}
      <form
        onSubmit={handleSubmitAnswer}
        className="rounded-xl border border-slate-800 bg-[#0E1525] p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-4">
          <label htmlFor="strict-answer" className="text-sm font-medium text-slate-200">
            Your Independent Response
          </label>
          {speechSupported && (
            <button
              type="button"
              onClick={toggleDictation}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                listening
                  ? 'border-rose-500/50 bg-rose-500/15 text-rose-200'
                  : 'border-slate-700 bg-[#070B14] text-slate-300 hover:border-slate-500'
              }`}
            >
              {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              {listening ? 'Stop Voice Input' : 'Voice Dictation'}
            </button>
          )}
        </div>

        <textarea
          id="strict-answer"
          rows={7}
          value={answerText}
          onChange={(e) => setAnswerText(e.target.value)}
          placeholder="Present your response clearly and concisely as you would in a live interview..."
          className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <button
            type="button"
            onClick={() => {
              if (turns.length > 0) {
                finishAndEvaluate(turns);
              } else {
                onExit();
              }
            }}
            className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            {turns.length > 0 ? 'End Interview Early & Evaluate' : 'Cancel Interview'}
          </button>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {loading
              ? 'Submitting...'
              : isFinalQuestion
              ? 'Submit Final Answer & Evaluate'
              : 'Submit & Next Question'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </form>
    </div>
  );
};
