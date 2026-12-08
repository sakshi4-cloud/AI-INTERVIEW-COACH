import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FileUp,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { profileApi } from '../lib/api';
import type { CandidateProfile } from '../types';

interface ProfileWizardProps {
  initialProfile: CandidateProfile;
  isGuest: boolean;
  onSave: (profile: CandidateProfile) => Promise<void>;
  onCancel?: () => void;
  title?: string;
}

const ROLE_PRESETS = [
  'Software Engineer (Fresher)',
  'Frontend Developer',
  'Backend Developer',
  'Full Stack Developer',
  'Data Analyst',
  'Machine Learning Engineer',
  'Product Management Intern',
  'QA / SDET Engineer',
];

const TOPIC_PRESETS = [
  'Data Structures & Algorithms',
  'Object-Oriented Programming',
  'Database & SQL',
  'Web Development (React / APIs)',
  'System Design Basics',
  'Operating Systems & Networks',
  'Behavioral & HR (STAR)',
  'Project Deep-Dive',
];

export const ProfileWizard: React.FC<ProfileWizardProps> = ({
  initialProfile,
  isGuest,
  onSave,
  onCancel,
  title = 'Candidate Profile & Resume Setup',
}) => {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<CandidateProfile>(initialProfile);
  const [skillInput, setSkillInput] = useState('');
  const [parsingResume, setParsingResume] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resumeNotice, setResumeNotice] = useState<string | null>(null);

  const steps = [
    'Personal Details',
    'Career Goals',
    'Resume & Skills',
    'Topics & Review',
  ];

  const updateField = <K extends keyof CandidateProfile>(
    key: K,
    value: CandidateProfile[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const addSkill = () => {
    const clean = skillInput.trim();
    if (!clean) return;
    if (!form.skills.includes(clean) && form.skills.length < 35) {
      updateField('skills', [...form.skills, clean]);
    }
    setSkillInput('');
  };

  const removeSkill = (skill: string) => {
    updateField(
      'skills',
      form.skills.filter((s) => s !== skill)
    );
  };

  const toggleTopic = (topic: string) => {
    if (form.preferredTopics.includes(topic)) {
      updateField(
        'preferredTopics',
        form.preferredTopics.filter((t) => t !== topic)
      );
    } else {
      updateField('preferredTopics', [...form.preferredTopics, topic]);
    }
  };

  const handleResumeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setResumeNotice(null);

    if (file.size > 4 * 1024 * 1024) {
      setError('Please upload a resume file smaller than 4 MB.');
      return;
    }

    setParsingResume(true);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          const idx = result.indexOf(',');
          resolve(idx >= 0 ? result.slice(idx + 1) : result);
        };
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.readAsDataURL(file);
      });

      const res = await profileApi.parseResume({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64Data,
      });

      const p = res.parsed;
      setForm((prev) => ({
        ...prev,
        fullName: prev.fullName || p.fullName || prev.fullName,
        email: prev.email || p.email || prev.email,
        qualification: prev.qualification || p.qualification || prev.qualification,
        college: prev.college || p.college || prev.college,
        yearOrSemester: prev.yearOrSemester || p.yearOrSemester || prev.yearOrSemester,
        targetRole: prev.targetRole || p.targetRole || prev.targetRole,
        experienceLevel: p.experienceLevel || prev.experienceLevel,
        experienceSummary: p.experienceSummary || prev.experienceSummary,
        skills:
          p.skills && p.skills.length > 0
            ? Array.from(new Set([...prev.skills, ...p.skills])).slice(0, 35)
            : prev.skills,
        projectsSummary: p.projectsSummary || prev.projectsSummary,
        resumeFileName: res.fileName,
        resumeText: p.extractedText || prev.resumeText,
      }));
      setResumeNotice(
        `Analyzed "${res.fileName}" and extracted skills, education, and project context.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse resume.');
    } finally {
      setParsingResume(false);
    }
  };

  const handleParsePastedResume = async () => {
    if (form.resumeText.trim().length < 30) {
      setError('Paste at least a few lines of your resume first.');
      return;
    }
    setError(null);
    setResumeNotice(null);
    setParsingResume(true);
    try {
      const res = await profileApi.parseResume({
        fileName: form.resumeFileName || 'pasted-resume.txt',
        mimeType: 'text/plain',
        rawText: form.resumeText,
      });
      const p = res.parsed;
      setForm((prev) => ({
        ...prev,
        qualification: prev.qualification || p.qualification,
        college: prev.college || p.college,
        targetRole: prev.targetRole || p.targetRole,
        experienceSummary: prev.experienceSummary || p.experienceSummary,
        skills:
          p.skills && p.skills.length > 0
            ? Array.from(new Set([...prev.skills, ...p.skills])).slice(0, 35)
            : prev.skills,
        projectsSummary: prev.projectsSummary || p.projectsSummary,
      }));
      setResumeNotice('Extracted skills and background details from your resume text.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not extract resume fields.');
    } finally {
      setParsingResume(false);
    }
  };

  const validateStep = (): boolean => {
    setError(null);
    if (step === 0) {
      if (!form.fullName.trim()) {
        setError('Please enter your full name.');
        return false;
      }
      if (!form.qualification.trim()) {
        setError('Please enter your educational qualification.');
        return false;
      }
    }
    if (step === 1) {
      if (!form.targetRole.trim()) {
        setError('Please enter or select your target job role.');
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (validateStep()) {
      setStep((s) => Math.min(steps.length - 1, s + 1));
    }
  };

  const handleFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep()) return;
    setSaving(true);
    setError(null);
    try {
      await onSave(form);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-50">{title}</h2>
          <p className="mt-1 text-sm text-slate-400">
            {isGuest
              ? 'Stored locally for your Guest session. Your AI coach tailors every question to these details.'
              : 'Saved to your account so every interview adapts to your education, target role, and resume.'}
          </p>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
          >
            Back to Dashboard
          </button>
        )}
      </div>

      {/* Stepper */}
      <div className="mb-6 grid grid-cols-2 sm:grid-cols-4 gap-2">
        {steps.map((label, idx) => {
          const active = idx === step;
          const completed = idx < step;
          return (
            <button
              key={label}
              type="button"
              onClick={() => idx <= step && setStep(idx)}
              className={`rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                active
                  ? 'border-blue-500 bg-blue-500/10 text-slate-50'
                  : completed
                  ? 'border-slate-700 bg-[#0E1525] text-slate-300 hover:border-slate-600'
                  : 'border-slate-800/80 bg-[#0A101E] text-slate-500'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                <span>0{idx + 1}</span>
                {completed && <Check className="h-3.5 w-3.5 text-emerald-400" />}
              </div>
              <p className="mt-1 text-xs font-medium truncate">{label}</p>
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          {error}
        </div>
      )}

      {resumeNotice && (
        <div
          role="status"
          className="mb-5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200"
        >
          {resumeNotice}
        </div>
      )}

      <form
        onSubmit={handleFinish}
        className="rounded-xl border border-slate-800 bg-[#0E1525] p-6 sm:p-8 space-y-6"
      >
        {step === 0 && (
          <div className="space-y-5">
            <div>
              <h3 className="text-lg font-semibold text-slate-50">
                Let&apos;s start with your academic &amp; personal details
              </h3>
              <p className="mt-1 text-sm text-slate-400">
                This helps the interviewer calibrate questions appropriately for your academic stage.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="pf-name" className="block text-sm font-medium text-slate-200 mb-1.5">
                  Full Name *
                </label>
                <input
                  id="pf-name"
                  type="text"
                  value={form.fullName}
                  onChange={(e) => updateField('fullName', e.target.value)}
                  placeholder="Your full name"
                  className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="pf-email" className="block text-sm font-medium text-slate-200 mb-1.5">
                  Email Address
                </label>
                <input
                  id="pf-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="pf-qual" className="block text-sm font-medium text-slate-200 mb-1.5">
                  Educational Qualification *
                </label>
                <input
                  id="pf-qual"
                  type="text"
                  value={form.qualification}
                  onChange={(e) => updateField('qualification', e.target.value)}
                  placeholder="e.g., B.Tech Computer Science, BCA, MBA"
                  className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="pf-year" className="block text-sm font-medium text-slate-200 mb-1.5">
                  Current Year or Semester
                </label>
                <select
                  id="pf-year"
                  value={form.yearOrSemester}
                  onChange={(e) => updateField('yearOrSemester', e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                >
                  <option value="">Select year / status</option>
                  <option value="1st Year / Sem 1-2">1st Year / Sem 1-2</option>
                  <option value="2nd Year / Sem 3-4">2nd Year / Sem 3-4</option>
                  <option value="3rd Year / Sem 5-6">3rd Year / Sem 5-6</option>
                  <option value="Final Year / Sem 7-8">Final Year / Sem 7-8</option>
                  <option value="Recent Graduate / Job Seeker">Recent Graduate / Job Seeker</option>
                  <option value="Working Professional">Working Professional</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="pf-college" className="block text-sm font-medium text-slate-200 mb-1.5">
                College / University
              </label>
              <input
                id="pf-college"
                type="text"
                value={form.college}
                onChange={(e) => updateField('college', e.target.value)}
                placeholder="e.g., GLA University, Mathura"
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5">
            <div>
              <h3 className="text-lg font-semibold text-slate-50">
                What role are you preparing for?
              </h3>
              <p className="mt-1 text-sm text-slate-400">
                Choose a target role or enter your own, along with your experience level.
              </p>
            </div>

            <div>
              <label htmlFor="pf-role" className="block text-sm font-medium text-slate-200 mb-1.5">
                Target Job Role *
              </label>
              <input
                id="pf-role"
                type="text"
                value={form.targetRole}
                onChange={(e) => updateField('targetRole', e.target.value)}
                placeholder="e.g., Full Stack Developer, Data Analyst"
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
              />
              <div className="mt-2.5 flex flex-wrap gap-2">
                {ROLE_PRESETS.map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => updateField('targetRole', role)}
                    className={`rounded-md border px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                      form.targetRole === role
                        ? 'border-blue-500 bg-blue-500/15 text-blue-200'
                        : 'border-slate-700 bg-[#070B14] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {role}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="pf-exp-level" className="block text-sm font-medium text-slate-200 mb-1.5">
                Experience Level
              </label>
              <select
                id="pf-exp-level"
                value={form.experienceLevel}
                onChange={(e) => updateField('experienceLevel', e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                <option value="Fresher (0 years)">Fresher (0 years)</option>
                <option value="Internship Experience">Internship Experience</option>
                <option value="1-2 years">1-2 years</option>
                <option value="3+ years">3+ years</option>
              </select>
            </div>

            <div>
              <label htmlFor="pf-exp-summary" className="block text-sm font-medium text-slate-200 mb-1.5">
                Experience / Internship Summary
              </label>
              <textarea
                id="pf-exp-summary"
                rows={4}
                value={form.experienceSummary}
                onChange={(e) => updateField('experienceSummary', e.target.value)}
                placeholder="Briefly describe internships, part-time roles, hackathons, or coursework experience..."
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h3 className="text-lg font-semibold text-slate-50">
                Upload your resume &amp; highlight key skills
              </h3>
              <p className="mt-1 text-sm text-slate-400">
                Upload a PDF, DOCX, or TXT resume to auto-extract skills and project context, or
                enter them manually.
              </p>
            </div>

            <div className="rounded-lg border border-dashed border-slate-700 bg-[#070B14] p-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-start gap-3">
                  <FileUp className="h-5 w-5 text-blue-400 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-slate-100">
                      {form.resumeFileName
                        ? `Uploaded: ${form.resumeFileName}`
                        : 'Upload Resume (PDF, DOCX, TXT, MD)'}
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Max 4 MB · Extracted securely to tailor your interview questions
                    </p>
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 rounded-lg bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-100 hover:bg-slate-700 cursor-pointer whitespace-nowrap shrink-0">
                  <Upload className="h-3.5 w-3.5" />
                  {parsingResume ? 'Analyzing Resume...' : 'Choose File'}
                  <input
                    type="file"
                    accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                    onChange={handleResumeUpload}
                    disabled={parsingResume}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="pf-resume-text" className="block text-sm font-medium text-slate-200">
                  Resume Text / Key Highlights (Optional)
                </label>
                <button
                  type="button"
                  onClick={handleParsePastedResume}
                  disabled={parsingResume || form.resumeText.trim().length < 30}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-400 hover:text-blue-300 disabled:opacity-40 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Extract Skills from Text
                </button>
              </div>
              <textarea
                id="pf-resume-text"
                rows={4}
                value={form.resumeText}
                onChange={(e) => updateField('resumeText', e.target.value)}
                placeholder="Paste your resume text here if you prefer not to upload a file..."
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3.5 py-2.5 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="pf-skill-input" className="block text-sm font-medium text-slate-200 mb-1.5">
                Technical &amp; Core Skills
              </label>
              <div className="flex gap-2">
                <input
                  id="pf-skill-input"
                  type="text"
                  value={skillInput}
                  onChange={(e) => setSkillInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addSkill();
                    }
                  }}
                  placeholder="Add a skill (e.g., React, Python, SQL, Communication)"
                  className="flex-1 rounded-lg border border-slate-700 bg-[#070B14] px-3.5 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addSkill}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#070B14] px-3.5 py-2 text-sm font-medium text-slate-200 hover:border-slate-500 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  Add
                </button>
              </div>
              {form.skills.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {form.skills.map((skill) => (
                    <span
                      key={skill}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#070B14] px-2.5 py-1 text-xs text-slate-200"
                    >
                      {skill}
                      <button
                        type="button"
                        onClick={() => removeSkill(skill)}
                        aria-label={`Remove ${skill}`}
                        className="text-slate-400 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label htmlFor="pf-projects" className="block text-sm font-medium text-slate-200 mb-1.5">
                Key Projects &amp; Achievements
              </label>
              <textarea
                id="pf-projects"
                rows={3}
                value={form.projectsSummary}
                onChange={(e) => updateField('projectsSummary', e.target.value)}
                placeholder="Mention 1-2 projects you built, tech stack used, and measurable outcomes..."
                className="w-full rounded-lg border border-slate-700 bg-[#070B14] px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <div>
              <h3 className="text-lg font-semibold text-slate-50">
                Preferred interview topics &amp; final check
              </h3>
              <p className="mt-1 text-sm text-slate-400">
                Select focus areas you want prioritized in your recommendations and practice rooms.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {TOPIC_PRESETS.map((topic) => {
                const selected = form.preferredTopics.includes(topic);
                return (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => toggleTopic(topic)}
                    className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                      selected
                        ? 'border-blue-500 bg-blue-500/15 text-slate-50'
                        : 'border-slate-700 bg-[#070B14] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <span>{topic}</span>
                    {selected && <Check className="h-4 w-4 text-blue-400 shrink-0" />}
                  </button>
                );
              })}
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#070B14] p-4 space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Candidate</span>
                <span className="font-medium text-slate-100">{form.fullName || 'Not set'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Education</span>
                <span className="font-medium text-slate-100">
                  {form.qualification || 'Not set'}
                  {form.college ? ` · ${form.college}` : ''}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Target Role</span>
                <span className="font-medium text-slate-100">{form.targetRole || 'Not set'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Skills Listed</span>
                <span className="font-mono tabular-nums text-slate-100">
                  {form.skills.length}
                </span>
              </div>
            </div>
          </div>
        )}

        <div className="pt-4 border-t border-slate-800 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            disabled={step === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Previous
          </button>

          {step < steps.length - 1 ? (
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-500 transition-colors cursor-pointer"
            >
              Continue
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {saving ? 'Saving Profile...' : 'Save Candidate Profile'}
              <Check className="h-4 w-4" />
            </button>
          )}
        </div>
      </form>
    </div>
  );
};
