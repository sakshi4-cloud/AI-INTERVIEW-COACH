import React from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Lightbulb,
  Target,
  XCircle,
} from 'lucide-react';
import type { InterviewSessionRecord } from '../types';

interface SessionReportViewProps {
  session: InterviewSessionRecord;
  onBack: () => void;
  onPracticeTopic: (topic: string) => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

function getSignalStyle(signal?: string): string {
  switch (signal) {
    case 'Strong Hire':
      return 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10';
    case 'Hire':
      return 'text-blue-400 border-blue-500/30 bg-blue-500/10';
    case 'Borderline':
      return 'text-amber-400 border-amber-500/30 bg-amber-500/10';
    default:
      return 'text-rose-400 border-rose-500/30 bg-rose-500/10';
  }
}

export const SessionReportView: React.FC<SessionReportViewProps> = ({
  session,
  onBack,
  onPracticeTopic,
}) => {
  const strictEval = session.strictEvaluation;
  const learningSummary = session.learningSummary;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0E1525] px-3.5 py-2 text-sm font-medium text-slate-200 hover:border-slate-500 hover:text-white cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Dashboard
        </button>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span>{session.mode === 'strict' ? 'Strict Interview Report' : 'Learning Summary'}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {new Date(session.completedAt).toLocaleDateString()}
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
            <Clock className="h-3.5 w-3.5" />
            {formatDuration(session.durationSec)}
          </span>
        </div>
      </div>

      {/* Header Summary Card */}
      <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
              {session.mode === 'strict' ? (
                <ClipboardCheck className="h-4 w-4 text-blue-400" />
              ) : (
                <BookOpen className="h-4 w-4 text-indigo-400" />
              )}
              <span>{session.topicOrType}</span>
              <span aria-hidden="true">·</span>
              <span>{session.targetRole}</span>
              {session.isGuest && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-300">Guest Session</span>
                </>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-50">{session.title}</h1>
            {strictEval && (
              <p className="text-sm leading-relaxed text-slate-300 pt-1">
                {strictEval.executiveSummary}
              </p>
            )}
            {learningSummary && (
              <p className="text-sm leading-relaxed text-slate-300 pt-1">
                {learningSummary.overallReflection}
              </p>
            )}
          </div>

          {strictEval && (
            <div className="shrink-0 rounded-xl border border-slate-800 bg-[#070B14] px-6 py-5 text-center min-w-[170px]">
              <p className="text-xs text-slate-400">Overall Score</p>
              <p className="mt-1 text-4xl font-bold font-mono tabular-nums text-slate-50">
                {strictEval.overallScore}
                <span className="text-lg text-slate-400">/100</span>
              </p>
              <div
                className={`mt-2.5 inline-block rounded-md border px-2.5 py-1 text-xs font-semibold ${getSignalStyle(
                  strictEval.hiringSignal
                )}`}
              >
                {strictEval.hiringSignal}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Strict Interview Detailed Evaluation */}
      {strictEval && (
        <>
          <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-6">
            <h2 className="text-base font-semibold text-slate-50 mb-4">
              Competency Breakdown
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {[
                { label: 'Technical Accuracy', value: strictEval.categoryScores.technicalAccuracy },
                { label: 'Communication', value: strictEval.categoryScores.communicationClarity },
                { label: 'Problem Solving', value: strictEval.categoryScores.problemSolvingDepth },
                { label: 'Role Relevance', value: strictEval.categoryScores.roleRelevance },
                { label: 'Structure', value: strictEval.categoryScores.confidenceStructure },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-lg border border-slate-800 bg-[#070B14] p-4 space-y-2"
                >
                  <p className="text-xs text-slate-400">{item.label}</p>
                  <p className="text-xl font-bold font-mono tabular-nums text-slate-50">
                    {item.value}%
                  </p>
                  <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        item.value >= 75
                          ? 'bg-emerald-500'
                          : item.value >= 55
                          ? 'bg-blue-500'
                          : 'bg-amber-500'
                      }`}
                      style={{ width: `${item.value}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-6">
              <h2 className="text-base font-semibold text-slate-50 mb-3 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                Observed Strengths
              </h2>
              <ul className="space-y-2 text-sm text-slate-300">
                {strictEval.strengths.map((s, idx) => (
                  <li key={idx} className="leading-relaxed">
                    • {s}
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-6">
              <h2 className="text-base font-semibold text-slate-50 mb-3 flex items-center gap-2">
                <Target className="h-4 w-4 text-amber-400" />
                Priority Improvements
              </h2>
              <ul className="space-y-2 text-sm text-slate-300">
                {strictEval.improvements.map((imp, idx) => (
                  <li key={idx} className="leading-relaxed">
                    • {imp}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-slate-50">Question-by-Question Review</h2>
            {strictEval.questionEvaluations.map((qe) => (
              <div
                key={qe.questionNumber}
                className="rounded-xl border border-slate-800 bg-[#0E1525] p-6 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <span className="font-mono tabular-nums">Question {qe.questionNumber}</span>
                      <span aria-hidden="true">·</span>
                      <span>{qe.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{qe.timeSpentSec}s</span>
                    </div>
                    <h3 className="mt-1.5 text-base font-semibold text-slate-50">
                      {qe.question}
                    </h3>
                  </div>
                  <div className="rounded-lg border border-slate-700 bg-[#070B14] px-3 py-1.5 text-sm font-mono tabular-nums font-semibold text-slate-100 shrink-0">
                    {qe.score}/10
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800/90 bg-[#070B14] p-4">
                  <p className="text-xs font-medium text-slate-400 mb-1">Your Response</p>
                  <p className="text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">
                    {qe.answer || 'No response submitted.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-xs font-semibold text-emerald-400 mb-1.5">What Worked</p>
                    <ul className="space-y-1 text-slate-300">
                      {qe.strengths.map((s, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 mt-1 shrink-0" />
                          <span>{s}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-rose-400 mb-1.5">Gaps Identified</p>
                    <ul className="space-y-1 text-slate-300">
                      {qe.gaps.map((g, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <XCircle className="h-3.5 w-3.5 text-rose-400 mt-1 shrink-0" />
                          <span>{g}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="rounded-lg border border-blue-500/20 bg-blue-500/5 p-4">
                  <p className="text-xs font-semibold text-blue-300 mb-1 flex items-center gap-1.5">
                    <Lightbulb className="h-3.5 w-3.5" />
                    Strong Answer Framework
                  </p>
                  <p className="text-sm text-slate-200 leading-relaxed">
                    {qe.strongAnswerFramework}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Learning Mode Detailed Summary */}
      {learningSummary && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-6">
            <h2 className="text-base font-semibold text-slate-50 mb-3">Key Takeaways</h2>
            <ul className="space-y-2 text-sm text-slate-300">
              {learningSummary.keyTakeaways.map((item, idx) => (
                <li key={idx}>• {item}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-6">
            <h2 className="text-base font-semibold text-slate-50 mb-3">Concepts Practised</h2>
            <ul className="space-y-2 text-sm text-slate-300">
              {learningSummary.conceptsCovered.map((item, idx) => (
                <li key={idx}>• {item}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Recommended Next Practice Topics */}
      {session.recommendedTopics.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-[#0E1525] p-6">
          <h2 className="text-base font-semibold text-slate-50 mb-1">
            Recommended Practice Topics
          </h2>
          <p className="text-xs text-slate-400 mb-4">
            Click any topic to launch a guided Learning Mode session focused on closing these gaps.
          </p>
          <div className="flex flex-wrap gap-2.5">
            {session.recommendedTopics.map((topic) => (
              <button
                key={topic}
                type="button"
                onClick={() => onPracticeTopic(topic)}
                className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-2 text-xs font-medium text-indigo-200 hover:border-indigo-400 hover:bg-indigo-500/20 transition-colors cursor-pointer"
              >
                Practise: {topic}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
