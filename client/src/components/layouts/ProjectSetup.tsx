/**
 * RepoLens AI — Project Setup
 * -------------------------------------------
 * Color palette aligned 1:1 with Dashboard.tsx
 *
 * @tech  React 18 · TypeScript · Tailwind CSS
 */

import React, { useState, useCallback, ChangeEvent } from "react";
import { useNavigate } from "react-router-dom";
import { projectsApi, scansApi, ApiError } from "../../lib/api";
import AppNavbar from "../AppNavbar";

// ─── Types ────────────────────────────────────────────────────────────────────

type RepoSource = "github" | "gitlab" | "bitbucket";
type TechStack = "typescript" | "python" | "go" | "java";

interface FormState {
  projectName: string;
  repoSource: RepoSource;
  repoUrl: string;
  branch: string;
  techStack: TechStack[];
}

// ─── SVG Icons ────────────────────────────────────────────────────────────────

const IconGitHub = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
    <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
  </svg>
);

const IconGitLab = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
    <path d="M22.65 14.39L12 22.13 1.35 14.39a.84.84 0 01-.3-.94l1.22-3.78 2.44-7.51A.42.42 0 014.82 2a.43.43 0 01.58 0 .42.42 0 01.11.18l2.44 7.49h8.1l2.44-7.51A.42.42 0 0118.6 2a.43.43 0 01.58 0 .42.42 0 01.11.18l2.44 7.51L23 13.45a.84.84 0 01-.35.94z" />
  </svg>
);

const IconBitbucket = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
    <path d="M.778 1.213a.768.768 0 00-.768.892l3.263 19.81c.084.5.515.868 1.022.873H19.95a.772.772 0 00.77-.646l3.27-20.03a.768.768 0 00-.768-.891L.778 1.213zM14.52 15.53H9.522L8.17 8.466h7.561l-1.211 7.064z" />
  </svg>
);

const IconLock = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
    <path d="M7 11V7a5 5 0 0110 0v4" />
  </svg>
);

const IconBranch = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <line x1="6" y1="3" x2="6" y2="15" />
    <circle cx="18" cy="6" r="3" />
    <circle cx="6" cy="18" r="3" />
    <path d="M18 9a9 9 0 01-9 9" />
  </svg>
);

const IconLink = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" />
    <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" />
  </svg>
);

const IconScan = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
    <path d="M3 7V5a2 2 0 012-2h2M17 3h2a2 2 0 012 2v2M21 17v2a2 2 0 01-2 2h-2M7 21H5a2 2 0 01-2-2v-2" />
    <rect x="7" y="7" width="10" height="10" rx="1" />
  </svg>
);

const IconSpinner = () => (
  <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
  </svg>
);

// ─── Reusable Input ───────────────────────────────────────────────────────────

interface InputProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  icon?: React.ReactNode;
  type?: string;
  disabled?: boolean;
}

const Input: React.FC<InputProps> = ({
  label, value, onChange, placeholder, icon, type = "text", disabled = false,
}) => (
  <div className="flex flex-col gap-2">
    <label className="text-xs font-semibold uppercase tracking-widest text-slate-400">
      {label}
    </label>
    <div className="relative">
      {icon && (
        <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none">
          {icon}
        </div>
      )}
      <input
        type={type}
        value={value}
        onChange={(e: ChangeEvent<HTMLInputElement>) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className={[
          "w-full rounded-xl border border-white/[0.08] bg-white/[0.04]",
          "text-white placeholder-slate-500 text-sm",
          "py-3 pr-4 outline-none",
          "transition-all duration-200",
          "focus:border-blue-500/50 focus:ring-2 focus:ring-blue-500/20 focus:bg-white/[0.06]",
          "hover:border-white/[0.12] hover:bg-white/[0.05]",
          "disabled:opacity-40 disabled:cursor-not-allowed",
          icon ? "pl-10" : "pl-4",
        ].join(" ")}
      />
    </div>
  </div>
);

// ─── Step Indicator ───────────────────────────────────────────────────────────

interface StepProps { number: number; label: string; active: boolean; done: boolean; }

const Step: React.FC<StepProps> = ({ number, label, active, done }) => (
  <div className="flex items-center gap-2.5">
    <div className={[
      "w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all duration-300",
      active
        ? "bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-lg shadow-blue-900/40"
        : done
          ? "bg-blue-500/20 text-blue-400 ring-1 ring-blue-500/30"
          : "bg-white/[0.04] text-slate-500 ring-1 ring-white/[0.08]",
    ].join(" ")}>
      {done ? (
        <svg viewBox="0 0 16 16" fill="none" className="w-3 h-3">
          <path d="M3 8l3.5 3.5L13 5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : number}
    </div>
    <span className={`text-xs font-semibold hidden sm:block tracking-wide transition-colors duration-200 ${active ? "text-slate-200" : "text-slate-600"}`}>
      {label}
    </span>
  </div>
);

const StepDivider: React.FC = () => (
  <div className="w-10 h-px bg-white/[0.08] hidden sm:block" />
);

// ─── Data ─────────────────────────────────────────────────────────────────────

// `available` mirrors the backend: project.controller.js rejects anything other
// than "github" with a 400. Offering the others as live choices only produced a
// confusing failure after the form was already filled in.
const REPO_SOURCES: { id: RepoSource; label: string; icon: React.ReactNode; available: boolean }[] = [
  { id: "github",    label: "GitHub",    icon: <IconGitHub />,    available: true  },
  { id: "gitlab",    label: "GitLab",    icon: <IconGitLab />,    available: false },
  { id: "bitbucket", label: "Bitbucket", icon: <IconBitbucket />, available: false },
];

const TECH_STACKS: { id: TechStack; label: string }[] = [
  { id: "typescript", label: "TypeScript" },
  { id: "python",     label: "Python"     },
  { id: "go",         label: "Go"         },
  { id: "java",       label: "Java"       },
];

// ─── Section Header ───────────────────────────────────────────────────────────

interface SectionHeaderProps {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  badge?: string;
}

const SectionHeader: React.FC<SectionHeaderProps> = ({ icon, title, subtitle, badge }) => (
  <div className="flex items-center gap-3 pb-5 border-b border-white/[0.06]">
    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/10 text-blue-400 ring-1 ring-blue-500/20">
      {icon}
    </div>
    <div>
      <div className="flex items-center gap-2">
        <h2 className="text-sm font-semibold text-white">{title}</h2>
        {badge && (
          <span className="rounded-md bg-white/[0.06] border border-white/[0.08] px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
            {badge}
          </span>
        )}
      </div>
      <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
    </div>
  </div>
);

// ─── Page ─────────────────────────────────────────────────────────────────────

const ProjectSetupPage: React.FC = () => {
  const navigate = useNavigate();
  const [form, setForm] = useState<FormState>({
    projectName: "",
    repoSource: "github",
    repoUrl: "",
    branch: "main",
    techStack: [],
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setField = useCallback(<K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm(prev => ({ ...prev, [key]: value }));
  }, []);

  const toggleTech = useCallback((id: TechStack) => {
    setForm(prev => ({
      ...prev,
      techStack: prev.techStack.includes(id)
        ? prev.techStack.filter(t => t !== id)
        : [...prev.techStack, id],
    }));
  }, []);

  // Same shape the backend enforces in githubService.extractRepoInfo — checked here
  // too so a typo is caught before a round trip instead of after one.
  const GITHUB_URL_RE = /^https?:\/\/(www\.)?github\.com\/[^/\s]+\/[^/\s#?]+?(\.git)?\/?$/i;

  const urlTouched = form.repoUrl.trim() !== "";
  const urlValid = GITHUB_URL_RE.test(form.repoUrl.trim());
  const urlError = urlTouched && !urlValid
    ? "Use a public GitHub repository URL, e.g. https://github.com/owner/repo"
    : null;

  const isValid = form.projectName.trim() !== "" && urlValid;

  // Drives the three-step header so it reflects where the user actually is.
  const currentStep = loading ? 3 : isValid ? 2 : 1;

  const handleSubmit = async () => {
    if (!isValid || loading) return;

    setLoading(true);
    setError(null);

    try {
      const project = await projectsApi.create({
        name: form.projectName,
        repoUrl: form.repoUrl,
        branch: form.branch,
        repoSource: form.repoSource,
        techStack: form.techStack,
      });
      await scansApi.start(project._id);
      navigate(`/scan-progress/${project._id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to create project. Please try again.");
      setLoading(false);
    }
  };
  return (
    <div className="min-h-screen bg-[#060d1a] text-white">

      {/* Background decoration — identical to Dashboard */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-[600px] w-[900px] -translate-x-1/2 rounded-full bg-blue-900/20 blur-3xl" />
        <div className="absolute top-0 right-0 h-96 w-96 bg-indigo-900/10 blur-3xl" />
        <div className="absolute bottom-0 left-1/4 h-80 w-80 bg-blue-900/10 blur-3xl" />
      </div>

      <AppNavbar section="New Project" />

      <main className="relative mx-auto max-w-screen-xl px-4 pb-6 pt-5 sm:px-6 lg:px-8">

        {/* Step Indicator */}
        <div className="mb-4 flex items-center justify-center gap-3">
          <Step number={1} label="Connect Repo"   active={currentStep === 1} done={currentStep > 1} />
          <StepDivider />
          <Step number={2} label="Configure"      active={currentStep === 2} done={currentStep > 2} />
          <StepDivider />
          <Step number={3} label="Scan & Analyze" active={currentStep === 3} done={false} />
        </div>

        {/* Page Header — mirrors DashboardHeader typography exactly */}
        <div className="mb-5 text-center">
          <p className="mb-1 text-xs font-semibold uppercase tracking-widest text-blue-500">
            Project Setup
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Create New Project
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Connect a repository to begin architecture discovery
          </p>
        </div>

        {/* ── Main Card ──
            Uses same gradient + border treatment as Dashboard stat cards:
            bg-gradient-to-br from-[#16213e] to-[#1a2a50]
            border border-blue-400/20
            shadow-2xl shadow-black/40
        */}
        <div className="relative overflow-hidden rounded-2xl border border-blue-400/20 bg-gradient-to-br from-[#16213e] to-[#0f1a32] shadow-2xl shadow-black/40">

          {/* Top shimmer — identical to stat cards */}
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-blue-400/50 to-transparent" />

          {/* Ambient glow — mirrors stat card glow */}
          <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-blue-500/10 blur-2xl" />

          {/* Panel column-header row — matches project table header */}
          <div className="border-b border-white/[0.06] bg-white/[0.02] px-6 py-3 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-widest text-slate-400">
              Repository Connection
            </span>
            {/* Uses same cyan badge style as language tags in Dashboard */}
            <span className="rounded-full bg-cyan-500/10 px-2.5 py-0.5 text-xs font-semibold text-cyan-400 ring-1 ring-cyan-500/20">
              Step {currentStep} of 3
            </span>
          </div>

          <div className="relative grid gap-8 p-6 lg:grid-cols-2 lg:gap-0 lg:p-0">

            <div className="space-y-6 lg:p-6 lg:pr-8">

            {/* ── Section 1: Project Details ── */}
            <section className="space-y-5">
              <SectionHeader
                icon={
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="w-5 h-5">
                    <rect x="2" y="3" width="20" height="14" rx="2" />
                    <path d="M8 21h8M12 17v4" />
                  </svg>
                }
                title="Project Details"
                subtitle="Basic information about your project"
              />

              <Input
                label="Project Name"
                value={form.projectName}
                onChange={v => setField("projectName", v)}
                placeholder="e.g. Nexus API Gateway"
              />

              {/* Repo Source — active state uses Dashboard's primary gradient button style */}
              <div className="flex flex-col gap-2.5">
                <label className="text-xs font-semibold uppercase tracking-widest text-slate-400">
                  Repository Source
                </label>
                <div className="flex gap-2 flex-wrap">
                  {REPO_SOURCES.map(src => (
                    <button
                      key={src.id}
                      type="button"
                      disabled={!src.available}
                      title={src.available ? undefined : `${src.label} support is not available yet`}
                      onClick={() => src.available && setField("repoSource", src.id)}
                      className={[
                        "flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold",
                        "border transition-all duration-200",
                        !src.available
                          ? "border-white/[0.06] bg-white/[0.02] text-slate-600 cursor-not-allowed"
                          : form.repoSource === src.id
                            ? "bg-gradient-to-r from-blue-600 to-indigo-600 border-blue-500/40 text-white shadow-lg shadow-blue-900/40 cursor-pointer"
                            : "border-white/[0.08] bg-white/[0.04] text-slate-400 hover:bg-white/[0.08] hover:text-white hover:border-white/[0.12] cursor-pointer",
                      ].join(" ")}
                    >
                      {src.icon}
                      {src.label}
                      {!src.available && (
                        <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                          Soon
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <Input
                  label="Repository URL"
                  value={form.repoUrl}
                  onChange={v => setField("repoUrl", v)}
                  placeholder="https://github.com/username/repo"
                  icon={<IconLink />}
                />
                {urlError && (
                  <p className="pl-1 text-xs text-rose-400">{urlError}</p>
                )}
              </div>

              <Input
                label="Branch"
                value={form.branch}
                onChange={v => setField("branch", v)}
                placeholder="main"
                icon={<IconBranch />}
              />
            </section>

            </div>

            <div className="space-y-6 lg:border-l lg:border-white/[0.06] lg:p-6 lg:pl-8">
            {/* Divider — mirrors Dashboard section divider exactly */}
            <div className="flex items-center gap-4 lg:hidden">
              <div className="h-px flex-1 bg-gradient-to-r from-transparent via-slate-700/60 to-transparent" />
              <span className="rounded-full border border-slate-700/50 bg-slate-800/60 px-3 py-1 text-[10px] uppercase tracking-widest text-slate-500">
                Optional
              </span>
              <div className="h-px flex-1 bg-gradient-to-r from-transparent via-slate-700/60 to-transparent" />
            </div>

            {/* ── Section 2: Tech Stack ── */}
            <section className="space-y-5">
              <SectionHeader
                icon={
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="w-5 h-5">
                    <path d="M12 2L2 7l10 5 10-5-10-5z" />
                    <path d="M2 17l10 5 10-5M2 12l10 5 10-5" />
                  </svg>
                }
                title="Tech Stack"
                subtitle="Helps improve architecture inference accuracy"
                badge="Optional"
              />

              <div className="flex flex-wrap gap-2">
                {TECH_STACKS.map(tech => {
                  const selected = form.techStack.includes(tech.id);
                  return (
                    <button
                      key={tech.id}
                      onClick={() => toggleTech(tech.id)}
                      className={[
                        "flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold",
                        "border transition-all duration-200 cursor-pointer tracking-wide",
                        selected
                          ? "bg-gradient-to-r from-blue-600 to-indigo-600 border-blue-500/40 text-white shadow-md shadow-blue-900/30"
                          : "border-white/[0.08] bg-white/[0.04] text-slate-400 hover:bg-white/[0.08] hover:text-white hover:border-white/[0.12]",
                      ].join(" ")}
                    >
                      {selected && (
                        <svg viewBox="0 0 16 16" fill="none" className="w-3 h-3">
                          <path d="M3 8l3.5 3.5L13 5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                      {tech.label}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* ── Permissions Notice — uses cyan accent like Dashboard language badges ── */}
            <div className="relative overflow-hidden rounded-xl border border-cyan-500/20 bg-cyan-500/[0.05] p-4">
              <div className="pointer-events-none absolute -right-4 -top-4 h-20 w-20 rounded-full bg-cyan-500/10 blur-xl" />
              <div className="relative flex gap-3 items-start">
                <div className="flex-shrink-0 mt-0.5 text-cyan-400">
                  <IconLock />
                </div>
                <div>
                  <p className="text-sm font-semibold text-cyan-300 mb-1">Read-only access</p>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Your code is{" "}
                    <strong className="text-cyan-300 font-semibold">never uploaded or stored</strong>.
                    {" "}RepoLens AI requests read-only access to scan repository structure,
                    dependency graphs, and file metadata only. No source files leave your environment.
                  </p>
                </div>
              </div>
            </div>

            {/* ── CTA — exact copy of Dashboard's "Create New Project" button ── */}
            <div className="pt-1">
              {error && (
                <div className="mb-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
                  {error}
                </div>
              )}
              <button
                onClick={handleSubmit}
                disabled={!isValid || loading}
                className={[
                  "group w-full inline-flex items-center justify-center gap-2.5",
                  "rounded-xl px-5 py-3.5 text-sm font-semibold text-white",
                  "transition-all duration-200",
                  isValid && !loading
                    ? "bg-gradient-to-r from-blue-600 to-indigo-600 shadow-lg shadow-blue-900/40 hover:from-blue-500 hover:to-indigo-500 hover:shadow-blue-800/50 active:scale-[0.98] cursor-pointer"
                    : "bg-white/[0.04] text-slate-600 border border-white/[0.06] cursor-not-allowed",
                ].join(" ")}
              >
                {loading ? (
                  <>
                    <IconSpinner />
                    <span>Connecting &amp; Scanning…</span>
                  </>
                ) : (
                  <>
                    <IconScan />
                    <span>Connect &amp; Scan Repository</span>
                  </>
                )}
              </button>

              {!isValid && (
                <p className="text-center text-xs text-slate-600 mt-3">
                  Enter a project name and repository URL to continue
                </p>
              )}
            </div>
            </div>
          </div>

          {/* Panel footer row */}
          <div className="border-t border-white/[0.06] bg-white/[0.02] px-6 py-3 flex items-center justify-between">
            <span className="text-xs text-slate-600">RepoLens AI</span>
            <div className="flex items-center gap-1.5">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />
              <span className="text-xs text-slate-600">All systems operational</span>
            </div>
          </div>
        </div>

        {/* Footer hint */}
        <p className="mt-3 text-center text-xs text-slate-600">
          Need help?{" "}
          <span className="text-blue-500/70 hover:text-blue-400 cursor-pointer transition-colors duration-200">
            View documentation →
          </span>
        </p>
      </main>
    </div>
  );
};

export default ProjectSetupPage;