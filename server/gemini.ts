import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import type {
  CandidateProfile,
  LearningDifficulty,
  LearningFeedback,
  LearningMessage,
  LearningSessionSummary,
  StrictEvaluation,
  StrictQuestionTurn,
} from '../src/types.ts';

const MODEL_NAME = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error('GEMINI_API_KEY is not configured in server secrets.') as Error & {
      statusCode?: number;
    };
    err.statusCode = 503;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatCandidateContext(profile: CandidateProfile): string {
  const parts = [
    `Candidate Name: ${profile.fullName || 'Candidate'}`,
    `Education: ${profile.qualification || 'Not specified'} at ${profile.college || 'Not specified'} (${profile.yearOrSemester || 'Current level not specified'})`,
    `Target Job Role: ${profile.targetRole || 'Software / General Graduate Role'}`,
    `Experience Level: ${profile.experienceLevel || 'Fresher'}`,
    profile.experienceSummary ? `Experience Summary: ${profile.experienceSummary.slice(0, 1500)}` : '',
    profile.skills.length > 0 ? `Skills: ${profile.skills.join(', ')}` : '',
    profile.projectsSummary ? `Projects & Achievements: ${profile.projectsSummary.slice(0, 2000)}` : '',
    profile.resumeText ? `Resume Excerpt:\n${profile.resumeText.slice(0, 8000)}` : '',
  ];
  return parts.filter(Boolean).join('\n');
}

function safeJsonParse<T>(raw: string | undefined, fallbackMsg: string): T {
  if (!raw) {
    throw new Error(fallbackMsg);
  }
  const cleaned = raw.trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  return JSON.parse(cleaned) as T;
}

export interface ParsedResumeResult {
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
}

export async function parseResumeWithGemini(params: {
  mimeType: string;
  base64Data?: string;
  rawText?: string;
}): Promise<ParsedResumeResult> {
  const ai = getAiClient();
  const prompt = `Extract structured candidate profile details from the provided resume document.
Return clean, accurate values directly grounded in the resume. If a field is not mentioned, return an empty string (or empty array for skills).
For experienceLevel, pick the closest match from: "Fresher (0 years)", "Internship Experience", "1-2 years", "3+ years".
For extractedText, provide a clean, readable plain-text summary of the resume's full content (max 6000 characters).`;

  const contents =
    params.base64Data && params.mimeType === 'application/pdf'
      ? {
          parts: [
            { inlineData: { mimeType: 'application/pdf', data: params.base64Data } },
            { text: prompt },
          ],
        }
      : `${prompt}\n\nRESUME TEXT:\n${(params.rawText || '').slice(0, 16000)}`;

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          fullName: { type: Type.STRING },
          email: { type: Type.STRING },
          qualification: { type: Type.STRING },
          college: { type: Type.STRING },
          yearOrSemester: { type: Type.STRING },
          targetRole: { type: Type.STRING },
          experienceLevel: { type: Type.STRING },
          experienceSummary: { type: Type.STRING },
          skills: { type: Type.ARRAY, items: { type: Type.STRING } },
          projectsSummary: { type: Type.STRING },
          extractedText: { type: Type.STRING },
        },
        required: [
          'fullName',
          'email',
          'qualification',
          'college',
          'yearOrSemester',
          'targetRole',
          'experienceLevel',
          'experienceSummary',
          'skills',
          'projectsSummary',
          'extractedText',
        ],
      },
    },
  });

  return safeJsonParse<ParsedResumeResult>(response.text, 'Failed to parse resume content.');
}

export async function startLearningSessionAI(params: {
  profile: CandidateProfile;
  topic: string;
  difficulty: LearningDifficulty;
}): Promise<{ welcomeNote: string; conceptPrimer: string; firstQuestion: string; hint: string }> {
  const ai = getAiClient();
  const context = formatCandidateContext(params.profile);

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `Candidate Profile:\n${context}\n\nTopic Focus: ${params.topic}\nDifficulty: ${params.difficulty}\n\nCreate an encouraging Learning Mode kickoff with a short concept primer and the first tailored interview question.`,
    config: {
      systemInstruction:
        'You are an empathetic, senior technical & career interview coach in Learning Mode. Your goal is to help college students, freshers, and job seekers understand how to structure strong interview answers without pressure. Be warm, clear, practical, and specific to their role and background.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          welcomeNote: {
            type: Type.STRING,
            description: 'Warm 1-2 sentence greeting referencing their target role and chosen topic.',
          },
          conceptPrimer: {
            type: Type.STRING,
            description:
              'Concise 3-4 sentence conceptual overview and answering framework (e.g. STAR, trade-offs, core principle) before Question 1.',
          },
          firstQuestion: {
            type: Type.STRING,
            description: 'The first clear, realistic interview question tailored to their level and topic.',
          },
          hint: {
            type: Type.STRING,
            description: 'A gentle 1-2 sentence structural hint on what to keep in mind when answering.',
          },
        },
        required: ['welcomeNote', 'conceptPrimer', 'firstQuestion', 'hint'],
      },
    },
  });

  return safeJsonParse(response.text, 'Failed to start Learning Mode session.');
}

export async function respondLearningModeAI(params: {
  profile: CandidateProfile;
  topic: string;
  difficulty: LearningDifficulty;
  currentQuestion: string;
  candidateInput: string;
  action: 'answer' | 'ask_coach';
  recentMessages: LearningMessage[];
}): Promise<{ coachMessage: string; feedback?: LearningFeedback }> {
  const ai = getAiClient();
  const context = formatCandidateContext(params.profile);
  const recentTranscript = params.recentMessages
    .slice(-8)
    .map((m) => `${m.role.toUpperCase()} (${m.type}): ${m.content}`)
    .join('\n');

  if (params.action === 'ask_coach') {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: `Candidate Profile:\n${context}\n\nTopic: ${params.topic} (${params.difficulty})\nCurrent Question: ${params.currentQuestion}\n\nRecent Session Conversation:\n${recentTranscript}\n\nCandidate's Clarifying Question:\n${params.candidateInput}`,
      config: {
        systemInstruction:
          'You are a patient AI Interview Coach in Learning Mode. Answer the candidate’s clarifying question clearly using simple analogies or short examples, and encourage them to try answering the interview question in their own words. Keep response under 180 words.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    return {
      coachMessage: response.text?.trim() || 'Let me clarify that for you so you can structure a strong response.',
    };
  }

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `Candidate Profile:\n${context}\n\nTopic: ${params.topic} (${params.difficulty})\nInterview Question: ${params.currentQuestion}\n\nCandidate's Answer:\n${params.candidateInput}\n\nEvaluate this answer constructively as a supportive coach.`,
    config: {
      systemInstruction:
        'You are an expert AI Interview Coach in Learning Mode. Give honest yet encouraging coaching. Point out what worked well, explain what key points or structure were missing, break down the underlying concept clearly, and provide a tailored Model Strong Answer suited to a student/fresher or their exact experience level.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          coachSummary: {
            type: Type.STRING,
            description: 'Conversational 2-3 sentence coaching response addressing the candidate directly.',
          },
          strengths: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2-3 specific things the candidate did well.',
          },
          improvements: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2-3 specific gaps or ways to elevate the answer.',
          },
          conceptBreakdown: {
            type: Type.STRING,
            description: 'Clear explanation of the core concept or framework behind this question.',
          },
          modelAnswer: {
            type: Type.STRING,
            description: 'A concrete, natural sample strong answer tailored to the candidate profile.',
          },
          followUpTip: {
            type: Type.STRING,
            description: 'One actionable tip for next time or a quick practice prompt.',
          },
          masterySignal: {
            type: Type.STRING,
            enum: ['strong', 'developing', 'needs_work'],
          },
        },
        required: [
          'coachSummary',
          'strengths',
          'improvements',
          'conceptBreakdown',
          'modelAnswer',
          'followUpTip',
          'masterySignal',
        ],
      },
    },
  });

  const parsed = safeJsonParse<
    LearningFeedback & { coachSummary: string }
  >(response.text, 'Failed to evaluate learning answer.');

  return {
    coachMessage: parsed.coachSummary,
    feedback: {
      strengths: parsed.strengths,
      improvements: parsed.improvements,
      conceptBreakdown: parsed.conceptBreakdown,
      modelAnswer: parsed.modelAnswer,
      followUpTip: parsed.followUpTip,
      masterySignal: parsed.masterySignal,
    },
  };
}

export async function nextLearningQuestionAI(params: {
  profile: CandidateProfile;
  topic: string;
  difficulty: LearningDifficulty;
  previousQuestions: string[];
}): Promise<{ question: string; hint: string }> {
  const ai = getAiClient();
  const context = formatCandidateContext(params.profile);

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `Candidate Profile:\n${context}\n\nTopic: ${params.topic} (${params.difficulty})\nQuestions already asked:\n${params.previousQuestions.map((q, i) => `${i + 1}. ${q}`).join('\n')}\n\nGenerate the next distinct, progressive interview question and a brief hint.`,
    config: {
      systemInstruction:
        'You are an AI Interview Coach in Learning Mode. Generate a fresh, non-repetitive interview question that builds naturally in depth and stays tailored to the candidate’s target role and resume.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING },
          hint: { type: Type.STRING },
        },
        required: ['question', 'hint'],
      },
    },
  });

  return safeJsonParse(response.text, 'Failed to generate next learning question.');
}

export async function completeLearningSessionAI(params: {
  profile: CandidateProfile;
  topic: string;
  difficulty: LearningDifficulty;
  messages: LearningMessage[];
}): Promise<LearningSessionSummary> {
  const ai = getAiClient();
  const context = formatCandidateContext(params.profile);
  const transcript = params.messages
    .map((m) => `${m.role.toUpperCase()} (${m.type}): ${m.content}`)
    .join('\n')
    .slice(0, 12000);

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `Candidate Profile:\n${context}\n\nTopic: ${params.topic} (${params.difficulty})\nSession Transcript:\n${transcript}\n\nSummarize this Learning Mode session and recommend 3 focused next practice topics.`,
    config: {
      systemInstruction:
        'Summarize what the candidate learned, key concepts practiced, and concrete next steps based strictly on their actual transcript.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          keyTakeaways: { type: Type.ARRAY, items: { type: Type.STRING } },
          conceptsCovered: { type: Type.ARRAY, items: { type: Type.STRING } },
          recommendedTopics: { type: Type.ARRAY, items: { type: Type.STRING } },
          overallReflection: { type: Type.STRING },
          questionsPracticed: { type: Type.INTEGER },
        },
        required: [
          'keyTakeaways',
          'conceptsCovered',
          'recommendedTopics',
          'overallReflection',
          'questionsPracticed',
        ],
      },
    },
  });

  return safeJsonParse(response.text, 'Failed to summarize learning session.');
}

export async function startStrictInterviewAI(params: {
  profile: CandidateProfile;
  interviewType: string;
  totalQuestions: number;
}): Promise<{ interviewerGreeting: string; category: string; question: string }> {
  const ai = getAiClient();
  const context = formatCandidateContext(params.profile);

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `Candidate Profile:\n${context}\n\nInterview Format: ${params.interviewType}\nTotal Questions Planned: ${params.totalQuestions}\n\nBegin the formal interview with a brief professional greeting and Question 1.`,
    config: {
      systemInstruction:
        'You are a realistic, professional hiring interviewer conducting a Strict Interview. Do NOT offer coaching, hints, answers, or praise. Keep your greeting crisp and realistic, then ask Question 1 tailored to the candidate’s target role and background.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          interviewerGreeting: {
            type: Type.STRING,
            description: 'Crisp, realistic 1-2 sentence interviewer opening without coaching.',
          },
          category: {
            type: Type.STRING,
            description: 'Short round label such as Introduction, Core Technical, Project Deep-Dive, Problem Solving, or Behavioral.',
          },
          question: {
            type: Type.STRING,
            description: 'Question 1 for the candidate.',
          },
        },
        required: ['interviewerGreeting', 'category', 'question'],
      },
    },
  });

  return safeJsonParse(response.text, 'Failed to initialize Strict Interview.');
}

export async function nextStrictQuestionAI(params: {
  profile: CandidateProfile;
  interviewType: string;
  turns: StrictQuestionTurn[];
  totalQuestions: number;
}): Promise<{ transitionNote: string; category: string; question: string }> {
  const ai = getAiClient();
  const context = formatCandidateContext(params.profile);
  const nextNumber = params.turns.length + 1;
  const historyText = params.turns
    .map(
      (t) =>
        `Q${t.questionNumber} [${t.category}]: ${t.question}\nCandidate Answer: ${t.answer}`
    )
    .join('\n\n')
    .slice(0, 10000);

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `Candidate Profile:\n${context}\n\nInterview Format: ${params.interviewType}\nProgress: Question ${nextNumber} of ${params.totalQuestions}\n\nCompleted Turns:\n${historyText}\n\nAsk Question ${nextNumber}. Either probe deeper on a claim from their previous answer/resume or transition to the next core interview dimension (Technical Depth, Project/Resume Verification, Problem Solving, or Behavioral).`,
    config: {
      systemInstruction:
        'You are a realistic, composed hiring interviewer in Strict Interview Mode. NEVER give feedback, hints, scores, or indicate whether the previous answer was right or wrong. Use a brief neutral transition (e.g. "Thank you. Moving on..." or "Let us explore that further.") and ask one clear, challenging question.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          transitionNote: {
            type: Type.STRING,
            description: 'Brief neutral 1-sentence transition without grading or hints.',
          },
          category: { type: Type.STRING },
          question: { type: Type.STRING },
        },
        required: ['transitionNote', 'category', 'question'],
      },
    },
  });

  return safeJsonParse(response.text, 'Failed to generate next strict interview question.');
}

export async function evaluateStrictInterviewAI(params: {
  profile: CandidateProfile;
  interviewType: string;
  turns: StrictQuestionTurn[];
}): Promise<StrictEvaluation> {
  const ai = getAiClient();
  const context = formatCandidateContext(params.profile);
  const transcript = params.turns
    .map(
      (t) =>
        `Q${t.questionNumber} [${t.category}] (${t.timeSpentSec}s):\nQuestion: ${t.question}\nCandidate Answer: ${
          t.answer.trim() ? t.answer : '[No answer provided]'
        }`
    )
    .join('\n\n')
    .slice(0, 14000);

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `Candidate Profile:\n${context}\n\nInterview Format: ${params.interviewType}\n\nFull Interview Transcript:\n${transcript}\n\nProvide a rigorous, honest, fair, and constructive post-interview performance evaluation calibrated to the candidate's target role and experience level.`,
    config: {
      systemInstruction:
        'You are a senior hiring committee evaluator. Score honestly and rigorously based strictly on the actual answers given—do not inflate scores for vague, incomplete, or skipped answers. If an answer is strong, recognize why. For every question, give concrete gaps and a strong answer framework. Calibrate expectations fairly to the candidate’s experience level.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          overallScore: { type: Type.INTEGER, description: 'Score from 0 to 100.' },
          hiringSignal: {
            type: Type.STRING,
            enum: ['Strong Hire', 'Hire', 'Borderline', 'Needs Preparation'],
          },
          executiveSummary: { type: Type.STRING },
          categoryScores: {
            type: Type.OBJECT,
            properties: {
              technicalAccuracy: { type: Type.INTEGER },
              communicationClarity: { type: Type.INTEGER },
              problemSolvingDepth: { type: Type.INTEGER },
              roleRelevance: { type: Type.INTEGER },
              confidenceStructure: { type: Type.INTEGER },
            },
            required: [
              'technicalAccuracy',
              'communicationClarity',
              'problemSolvingDepth',
              'roleRelevance',
              'confidenceStructure',
            ],
          },
          questionEvaluations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                questionNumber: { type: Type.INTEGER },
                category: { type: Type.STRING },
                question: { type: Type.STRING },
                answer: { type: Type.STRING },
                timeSpentSec: { type: Type.INTEGER },
                score: { type: Type.INTEGER, description: 'Score from 0 to 10.' },
                strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
                gaps: { type: Type.ARRAY, items: { type: Type.STRING } },
                strongAnswerFramework: { type: Type.STRING },
              },
              required: [
                'questionNumber',
                'category',
                'question',
                'answer',
                'timeSpentSec',
                'score',
                'strengths',
                'gaps',
                'strongAnswerFramework',
              ],
            },
          },
          strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
          improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
          recommendedTopics: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'overallScore',
          'hiringSignal',
          'executiveSummary',
          'categoryScores',
          'questionEvaluations',
          'strengths',
          'improvements',
          'recommendedTopics',
        ],
      },
    },
  });

  const evaluation = safeJsonParse<StrictEvaluation>(
    response.text,
    'Failed to evaluate Strict Interview.'
  );

  // Clamp scores defensively
  evaluation.overallScore = Math.max(0, Math.min(100, Math.round(evaluation.overallScore)));
  for (const key of Object.keys(evaluation.categoryScores) as Array<
    keyof StrictEvaluation['categoryScores']
  >) {
    evaluation.categoryScores[key] = Math.max(
      0,
      Math.min(100, Math.round(evaluation.categoryScores[key]))
    );
  }
  evaluation.questionEvaluations = evaluation.questionEvaluations.map((qe) => ({
    ...qe,
    score: Math.max(0, Math.min(10, Math.round(qe.score))),
  }));

  return evaluation;
}
