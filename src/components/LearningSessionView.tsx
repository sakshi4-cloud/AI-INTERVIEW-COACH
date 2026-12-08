import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  HelpCircle,
  Lightbulb,
  RotateCcw,
  Send,
} from 'lucide-react';
import { interviewApi } from '../lib/api';
import type {
  CandidateProfile,
  InterviewSessionRecord,
  LearningDifficulty,
  LearningMessage,
} from '../types';

interface LearningSessionViewProps {
  profile: CandidateProfile;
  userId: string;
  isGuest: boolean;
  initialTopic?: string;
  onExit: () => void;
  onCompleteSession: (session: InterviewSessionRecord) => Promise<void>;
}

const DEFAULT_TOPICS = [
  'Data Structures & Algorithms',
  'Object-Oriented Design & Core CS',
  'Database Design & SQL Queries',
  'Frontend / Web Architecture',
  'Backend APIs & System Design',
  'Behavioral & STAR Storytelling',
  'Resume & Project Deep-Dive',
];

export const LearningSessionView: React.FC<LearningSessionViewProps> = ({
  profile,
  userId,
  isGuest,
  initialTopic,
  onExit,
  onCompleteSession,
}) => {
  const [stage, setStage] = useState<'setup' | 'active'>('setup');
  const [topic, setTopic] = useState(
    initialTopic || profile.preferredTopics[0] || DEFAULT_TOPICS[0]
  );
  const [customTopic, setCustomTopic] = useState('');
  const [difficulty, setDifficulty] = useState<LearningDifficulty>('intermediate');

  const [messages, setMessages] = useState<LearningMessage[]>([]);
  const [currentQuestion, setCurrentQuestion] = useState('');
  const [currentHint, setCurrentHint] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [questionIndex, setQuestionIndex] = useState(1);
  const [askedQuestions, setAskedQuestions] = useState<string[]>([]);
  const [hasFeedbackForCurrent, setHasFeedbackForCurrent] = useState(false);

  const [inputMode, setInputMode] = useState<'answer' | 'ask_coach'>('answer');
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (stage !== 'active') return;
    const timer = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [stage]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const activeTopic = customTopic.trim() || topic;

  const startSession = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await interviewApi.startLearning({
        profile,
        topic: activeTopic,
        difficulty,
      });

      const now = new Date().toISOString();
      setMessages([
        {
          id: `msg_${Date.now()}_1`,
          role: 'coach',
          type: 'primer',
          content: `${res.welcomeNote}\n\nConcept Primer: ${res.conceptPrimer}`,
          timestamp: now,
        },
        {
          id: `msg_${Date.now()}_2`,
          role: 'coach',
          type: 'question',
          questionIndex: 1,
          content: res.firstQuestion,
          timestamp: now,
        },
      ]);
      setCurrentQuestion(res.firstQuestion);
      setCurrentHint(res.hint);
      setAskedQuestions([res.firstQuestion]);
      setQuestionIndex(1);
      setHasFeedbackForCurrent(false);
      setShowHint(false);
      setElapsedSec(0);
      setStage('active');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start Learning Mode.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitInput = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || loading) return;

    const text = inputText.trim();
    const userMsg: LearningMessage = {
      id: `msg_${Date.now()}_u`,
      role: 'candidate',
      type: inputMode === 'answer' ? 'answer' : 'clarification',
      questionIndex,
      content: text,
      timestamp: new Date().toISOString(),
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInputText('');
    setError(null);
    setLoading(true);

    try {
      const res = await interviewApi.respondLearning({
        profile,
        topic: activeTopic,
        difficulty,
        currentQuestion,
        candidateInput: text,
        action: inputMode,
        recentMessages: nextMessages,
      });

      const coachMsg: LearningMessage = {
        id: `msg_${Date.now()}_c`,
        role: 'coach',
        type: inputMode === 'answer' ? 'feedback' : 'clarification',
        questionIndex,
        content: res.coachMessage,
        feedback: res.feedback,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, coachMsg]);
      if (inputMode === 'answer') {
        setHasFeedbackForCurrent(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not get coach response.');
    } finally {
      setLoading(false);
    }
  };

  const handleNextQuestion = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await interviewApi.nextLearningQuestion({
        profile,
        topic: activeTopic,
        difficulty,
        previousQuestions: askedQuestions,
      });
      const nextNum = questionIndex + 1;
      setQuestionIndex(nextNum);
      setCurrentQuestion(res.question);
      setCurrentHint(res.hint);
      setShowHint(false);
      setHasFeedbackForCurrent(false);
      setInputMode('answer');
      setAskedQuestions((prev) => [...prev, res.question]);
      setMessages((prev) => [
        ...prev,
        {
          id: `msg_${Date.now()}_q`,
          role: 'coach',
          type: 'question',
          questionIndex: nextNum,
          content: res.question,
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load next question.');
    } finally {
      setLoading(false);
    }
  };

  const handleFinishSession = async () => {
    setError(null);
    setFinishing(true);
    try {
      const { summary } = await interviewApi.completeLearning({
        profile,
        topic: activeTopic,
        difficulty,
        messages,
      });
      const now = new Date().toISOString();
      const record: InterviewSessionRecord = {
        id: `learn_${Date.now()}`,
        userId,
        isGuest,
        mode: 'learning',
        title: `Learning Session: ${activeTopic}`,
        targetRole: profile.targetRole || 'Candidate',
        topicOrType: activeTopic,
        difficulty,
        createdAt: now,
        completedAt: now,
        durationSec: elapsedSec,
        learningSummary: summary,
        learningMessages: messages,
        recommendedTopics: summary.recommendedTopics,
      };
      await onCompleteSession(record);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not summarize session.');
      setFinishing(false);
    }
  };

  if (stage === 'setup') {
    const mergedTopics = Array.from(
      new Set([...(initialTopic ? [initialTopic] : []), ...profile.preferredTopics, ...DEFAULT_TOPICS])
    );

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
          <span className="text-xs font-medium text-indigo-300">Learning Mode</span>
        </div>

        <form
          onSubmit={startSession}
          className="rounded-xl border border-indigo-500/30 bg-[#0E1525] p-6 sm:p-8 space-y-6"
        >
          <div>
            <div className="flex items-center gap-2 text-indigo-400 text-xs font-medium mb-2">
              <BookOpen className="h-4 w-4" />
              <span>Guided Preparation · Self-Paced</span>
            </div>
            <h1 className="text-2xl font-bold text-slate-50">Configure Your Learning Session</h1>
            <p className="mt-1.5 text-sm text-slate-300">
              Learn how to answer interview questions, understand concepts and improve your
              interview skills at your own pace.
            </p>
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
              Choose Practice Topic
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {mergedTopics.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => {
                    setTopic(item);
                    setCustomTopic('');
                  }}
                  className={`rounded-lg border px-3.5 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                    !customTopic && topic === item
                      ? 'border-indigo-500 bg-indigo-500/15 text-slate-50'
                      : 'border-slate-700 bg-[#070B14] text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="learn-custom-topic" className="block text-sm font-medium text-slate-200 mb-1.5">
              Or Enter a Custom Topic
            </label>
            <input
              id="learn-custom-topic"
              type="text"
              value={customTopic}
              onChange={(e) => setCustomTopic(e.target.value)}
              placeholder="e.g., React Hooks & State Management, Dynamic Programming, REST vs GraphQL"
              className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-200 mb-2">
              Difficulty Level
            </label>
            <div className="grid grid-cols-3 gap-3">
              {(['beginner', 'intermediate', 'advanced'] as LearningDifficulty[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setDifficulty(lvl)}
                  className={`rounded-lg border px-3 py-2.5 text-sm font-medium capitalize transition-colors cursor-pointer ${
                    difficulty === lvl
                      ? 'border-indigo-500 bg-indigo-500/15 text-slate-50'
                      : 'border-slate-700 bg-[#070B14] text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-800 flex items-center justify-between gap-4">
            <span className="text-xs text-slate-400">
              Tailored for {profile.targetRole || 'your target role'}
            </span>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {loading ? 'Preparing Coach...' : 'Start Learning Session'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl flex flex-col gap-5">
      {/* Top Session Bar */}
      <div className="rounded-xl border border-slate-800 bg-[#0E1525] px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <BookOpen className="h-5 w-5 text-indigo-400 shrink-0" />
          <div>
            <h1 className="text-base font-semibold text-slate-50">
              Learning Mode · {activeTopic}
            </h1>
            <p className="text-xs text-slate-400 capitalize">
              {difficulty} level · Question {questionIndex} · Elapsed{' '}
              <span className="font-mono tabular-nums">
                {Math.floor(elapsedSec / 60)}:{String(elapsedSec % 60).padStart(2, '0')}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowHint((h) => !h)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#070B14] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-indigo-400 cursor-pointer"
          >
            <Lightbulb className="h-3.5 w-3.5 text-amber-400" />
            {showHint ? 'Hide Hint' : 'Show Hint'}
          </button>
          <button
            type="button"
            onClick={handleFinishSession}
            disabled={finishing || loading}
            className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {finishing ? 'Saving Summary...' : 'Finish & Save Summary'}
          </button>
        </div>
      </div>

      {showHint && currentHint && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-5 py-3.5 text-sm text-amber-100">
          <span className="font-semibold">Coaching Hint: </span>
          {currentHint}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          {error}
        </div>
      )}

      {/* Conversation Stream */}
      <div className="space-y-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`rounded-xl border p-5 ${
              msg.role === 'candidate'
                ? 'border-blue-500/30 bg-[#0D1A30] ml-auto max-w-2xl'
                : 'border-slate-800 bg-[#0E1525] max-w-3xl'
            }`}
          >
            <div className="flex items-center justify-between gap-4 text-xs text-slate-400 mb-2">
              <span className="font-medium text-slate-300">
                {msg.role === 'candidate'
                  ? msg.type === 'clarification'
                    ? 'Your Question to Coach'
                    : 'Your Answer'
                  : msg.type === 'question'
                  ? `Interview Question ${msg.questionIndex || ''}`
                  : msg.type === 'primer'
                  ? 'Coach Introduction'
                  : msg.type === 'feedback'
                  ? 'Coaching Feedback'
                  : 'Coach Explanation'}
              </span>
              <span className="font-mono tabular-nums">
                {new Date(msg.timestamp).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>

            <p className="text-sm leading-relaxed text-slate-100 whitespace-pre-wrap">
              {msg.content}
            </p>

            {msg.feedback && (
              <div className="mt-4 pt-4 border-t border-slate-800 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-xs font-semibold text-emerald-400 mb-1.5">Strengths</p>
                    <ul className="space-y-1 text-slate-300 text-xs leading-relaxed">
                      {msg.feedback.strengths.map((s, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 mt-0.5 shrink-0" />
                          <span>{s}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-amber-400 mb-1.5">
                      Ways to Strengthen
                    </p>
                    <ul className="space-y-1 text-slate-300 text-xs leading-relaxed">
                      {msg.feedback.improvements.map((imp, idx) => (
                        <li key={idx}>• {imp}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800 bg-[#070B14] p-3.5">
                  <p className="text-xs font-semibold text-indigo-300 mb-1">Concept Breakdown</p>
                  <p className="text-xs leading-relaxed text-slate-300">
                    {msg.feedback.conceptBreakdown}
                  </p>
                </div>

                <div className="rounded-lg border border-indigo-500/20 bg-indigo-500/5 p-3.5">
                  <p className="text-xs font-semibold text-indigo-200 mb-1">
                    Model Strong Answer
                  </p>
                  <p className="text-xs leading-relaxed text-slate-200 whitespace-pre-wrap">
                    {msg.feedback.modelAnswer}
                  </p>
                </div>

                <p className="text-xs text-slate-400">
                  <span className="font-medium text-slate-300">Tip: </span>
                  {msg.feedback.followUpTip}
                </p>
              </div>
            )}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Response Composer */}
      <form
        onSubmit={handleSubmitInput}
        className="rounded-xl border border-slate-800 bg-[#0E1525] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg bg-[#070B14] p-1 border border-slate-800">
            <button
              type="button"
              onClick={() => setInputMode('answer')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                inputMode === 'answer'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Answer Question
            </button>
            <button
              type="button"
              onClick={() => setInputMode('ask_coach')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                inputMode === 'ask_coach'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <HelpCircle className="h-3.5 w-3.5" />
              Ask Coach to Clarify
            </button>
          </div>

          {hasFeedbackForCurrent && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setInputMode('answer');
                  setInputText('');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Retry Question
              </button>
              <button
                type="button"
                onClick={handleNextQuestion}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
              >
                Next Question
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        <textarea
          rows={4}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder={
            inputMode === 'answer'
              ? 'Write your interview answer here. Take your time and focus on structure...'
              : 'Ask your coach to explain a concept, give an example, or review your approach...'
          }
          className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
        />

        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onExit}
            className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            Exit without saving
          </button>
          <button
            type="submit"
            disabled={loading || !inputText.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Send className="h-4 w-4" />
            {loading
              ? 'Coach is reviewing...'
              : inputMode === 'answer'
              ? 'Submit for Coaching'
              : 'Ask Coach'}
          </button>
        </div>
      </form>
    </div>
  );
};
