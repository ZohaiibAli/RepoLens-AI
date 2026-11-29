/**
 * RepoLens AI — AI assistant
 * Streaming chat grounded in the scanned repository's findings and source.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowUp, Bot, FileCode2, Loader2, Square, Trash2, User, X } from "lucide-react";
import {
  analysisApi, chatApi, projectsApi, ApiError,
  type ChatMessage, type Finding, type Project,
} from "../../lib/api";
import AppNavbar from "../AppNavbar";
import Markdown from "../ui/Markdown";
import { SeverityPill } from "../analysis/common";

const SUGGESTIONS = [
  "Give me a prioritized plan to make this project secure and production-ready",
  "What are the biggest risks in this codebase and why?",
  "Explain how this project is structured and what I should refactor first",
  "Show me improved code for the most critical issue",
];

const FINDING_PROMPTS = [
  "Explain this issue in plain language and show how it could be exploited or break",
  "Write the improved code for this and explain what changed",
  "What else in the project is affected by the same problem?",
];

interface Bubble {
  id: string;
  role: "user" | "assistant";
  content: string;
  files?: string[];
  provider?: string;
  interrupted?: boolean;
  streaming?: boolean;
  failed?: boolean;
}

const fromServer = (m: ChatMessage): Bubble => ({
  id: m._id, role: m.role, content: m.content, files: m.contextFiles, provider: m.provider, interrupted: m.interrupted,
});

const AssistantPage: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const [project, setProject] = useState<Project | null>(null);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const stickToBottom = useRef(true);

  const focusId = params.get("finding");
  const focus = findings.find(f => f._id === focusId) || null;
  const scanned = project?.status === "completed" || !!project?.quality;

  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    (async () => {
      try {
        const [proj, history] = await Promise.all([projectsApi.get(projectId), chatApi.history(projectId)]);
        if (cancelled) return;
        setProject(proj);
        setBubbles(history.messages.map(fromServer));
        // Findings only power the "discuss a finding" picker, so a failure here is not fatal.
        analysisApi.findings(projectId).then(r => !cancelled && setFindings(r.findings)).catch(() => {});
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Failed to load the assistant");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; abortRef.current?.abort(); };
  }, [projectId]);

  // Follow new text unless the reader has scrolled up to re-read something.
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [bubbles]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (el) stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  const resize = () => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  };

  const send = useCallback(async (text: string) => {
    const message = text.trim();
    if (!message || sending || !projectId) return;

    setError(null);
    setSending(true);
    setInput("");
    requestAnimationFrame(resize);
    stickToBottom.current = true;

    const replyId = `reply-${Date.now()}`;
    setBubbles(b => [
      ...b,
      { id: `user-${Date.now()}`, role: "user", content: message },
      { id: replyId, role: "assistant", content: "", streaming: true },
    ]);

    const controller = new AbortController();
    abortRef.current = controller;
    const patchReply = (patch: Partial<Bubble> | ((b: Bubble) => Partial<Bubble>)) =>
      setBubbles(list => list.map(b => (b.id === replyId ? { ...b, ...(typeof patch === "function" ? patch(b) : patch) } : b)));

    try {
      await chatApi.send(
        projectId,
        { message, findingId: focusId || undefined },
        {
          onToken: token => patchReply(b => ({ content: b.content + token })),
          onDone: saved => setBubbles(list => list.map(b => (b.id === replyId ? fromServer(saved) : b))),
        },
        controller.signal
      );
      patchReply({ streaming: false });
    } catch (err) {
      if (controller.signal.aborted) {
        patchReply({ streaming: false, interrupted: true });
      } else {
        const msg = err instanceof ApiError ? err.message : "The assistant could not reply.";
        setError(msg);
        // Keep whatever arrived; drop the bubble only if nothing did.
        setBubbles(list => list.flatMap(b => (b.id !== replyId ? [b] : b.content ? [{ ...b, streaming: false, interrupted: true }] : [])));
      }
    } finally {
      setSending(false);
      abortRef.current = null;
      inputRef.current?.focus();
    }
  }, [sending, projectId, focusId]);

  const clear = async () => {
    if (!projectId || sending || !window.confirm("Clear this entire conversation?")) return;
    try {
      await chatApi.clear(projectId);
      setBubbles([]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not clear the conversation");
    }
  };

  const topFindings = findings.filter(f => f.status === "open").slice(0, 8);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#060d1a]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-[#060d1a] text-white">
      <AppNavbar section="AI Assistant" projectName={project?.name} />

      <div className="relative mx-auto flex min-h-0 w-full max-w-screen-xl flex-1 gap-6 px-4 pb-4 pt-6 sm:px-8">
        {/* Sidebar */}
        <aside className="hidden w-72 shrink-0 flex-col gap-4 overflow-y-auto lg:flex">
          <div className="rounded-2xl border border-blue-400/20 bg-gradient-to-br from-[#16213e] to-[#0f1a32] p-4">
            <h2 className="mb-1 text-sm font-semibold">Discuss a finding</h2>
            <p className="mb-3 text-xs text-slate-500">Pick one and the assistant focuses on it.</p>
            {topFindings.length === 0 ? (
              <p className="text-xs text-slate-500">No open findings.</p>
            ) : (
              <ul className="space-y-1.5">
                {topFindings.map(f => (
                  <li key={f._id}>
                    <button
                      onClick={() => setParams({ finding: f._id }, { replace: true })}
                      className={`w-full rounded-lg border px-3 py-2 text-left transition ${f._id === focusId ? "border-blue-400/50 bg-blue-500/10" : "border-white/[0.06] bg-white/[0.03] hover:bg-white/[0.07]"}`}
                    >
                      <SeverityPill severity={f.severity} />
                      <p className="mt-1.5 line-clamp-2 text-xs font-medium text-slate-200">{f.title}</p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <button onClick={() => navigate(`/analysis/${projectId}`)} className="rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-white/[0.09]">
            ← Back to report
          </button>
        </aside>

        {/* Conversation */}
        <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-blue-400/20 bg-gradient-to-br from-[#111a30] to-[#0b1426] shadow-2xl shadow-black/40">
          <div className="flex items-center justify-between border-b border-white/[0.06] bg-white/[0.02] px-5 py-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600"><Bot className="h-4 w-4" /></span>
              <div>
                <p className="text-sm font-semibold">RepoLens Assistant</p>
                <p className="text-[11px] text-slate-500">Answers from your code and findings</p>
              </div>
            </div>
            {bubbles.length > 0 && (
              <button onClick={clear} disabled={sending} className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-400 transition hover:bg-white/[0.08] hover:text-rose-300 disabled:opacity-40">
                <Trash2 className="h-3.5 w-3.5" />Clear
              </button>
            )}
          </div>

          <div ref={scrollRef} onScroll={onScroll} className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-6" aria-live="polite">
            {!scanned && (
              <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-4 py-3 text-sm text-amber-200">
                This project has not been analyzed yet. <button className="font-semibold underline" onClick={() => navigate(`/analysis/${projectId}`)}>Run a scan</button> so the assistant has your code to work with.
              </div>
            )}

            {bubbles.length === 0 && scanned && (
              <div className="mx-auto max-w-xl py-6 text-center">
                <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 shadow-lg shadow-blue-900/40"><Bot className="h-6 w-6" /></span>
                <h1 className="text-xl font-bold">{focus ? "Let’s dig into this finding" : "Ask anything about your project"}</h1>
                <p className="mt-1.5 text-sm text-slate-400">
                  {focus ? focus.title : "Understand issues, generate improved code, and plan what to do first."}
                </p>
                <div className="mt-6 grid gap-2 text-left sm:grid-cols-2">
                  {(focus ? FINDING_PROMPTS : SUGGESTIONS).map(s => (
                    <button key={s} onClick={() => send(s)} className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-4 py-3 text-xs leading-relaxed text-slate-300 transition hover:border-blue-400/40 hover:bg-white/[0.08]">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {bubbles.map(b => (
              <div key={b.id} className={`flex gap-3 ${b.role === "user" ? "flex-row-reverse" : ""}`}>
                <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${b.role === "user" ? "bg-white/[0.08]" : "bg-gradient-to-br from-blue-500 to-indigo-600"}`}>
                  {b.role === "user" ? <User className="h-4 w-4 text-slate-300" /> : <Bot className="h-4 w-4" />}
                </span>
                <div className={`min-w-0 max-w-[85%] ${b.role === "user" ? "rounded-2xl rounded-tr-md bg-blue-600/20 px-4 py-3 ring-1 ring-blue-400/20" : ""}`}>
                  {b.role === "user" ? (
                    <p className="whitespace-pre-wrap text-sm text-slate-100">{b.content}</p>
                  ) : b.content ? (
                    <>
                      <Markdown>{b.content}</Markdown>
                      {b.streaming && <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse rounded-sm bg-blue-400 align-middle" />}
                    </>
                  ) : (
                    <span className="flex items-center gap-2 text-sm text-slate-400"><Loader2 className="h-4 w-4 animate-spin" />Reading your code…</span>
                  )}
                  {b.role === "assistant" && !b.streaming && (
                    <div className="mt-2 space-y-1.5">
                      {b.interrupted && <p className="text-[11px] text-amber-400/80">This reply was cut short.</p>}
                      {b.files && b.files.length > 0 && (
                        <details className="text-[11px] text-slate-500">
                          <summary className="flex cursor-pointer items-center gap-1.5 hover:text-slate-300"><FileCode2 className="h-3 w-3" />Based on {b.files.length} file{b.files.length === 1 ? "" : "s"}</summary>
                          <ul className="mt-1 space-y-0.5 pl-4 font-mono">{b.files.map(f => <li key={f}>{f}</li>)}</ul>
                        </details>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {error && (
            <div className="mx-5 mb-2 flex items-start justify-between gap-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              <span>{error}</span>
              <button onClick={() => setError(null)} aria-label="Dismiss"><X className="h-3.5 w-3.5" /></button>
            </div>
          )}

          <div className="border-t border-white/[0.06] p-4">
            {focus && (
              <div className="mb-2 flex items-center gap-2 rounded-lg bg-blue-500/10 px-3 py-1.5 text-xs text-blue-200 ring-1 ring-blue-400/20">
                <span className="shrink-0 font-semibold">Focused on</span>
                <span className="min-w-0 flex-1 truncate">{focus.title}</span>
                <button onClick={() => setParams({}, { replace: true })} aria-label="Remove focus" className="shrink-0 text-blue-300 hover:text-white"><X className="h-3.5 w-3.5" /></button>
              </div>
            )}
            <form onSubmit={e => { e.preventDefault(); send(input); }} className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                value={input}
                rows={1}
                maxLength={8000}
                disabled={!scanned}
                onChange={e => { setInput(e.target.value); resize(); }}
                onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(input); } }}
                placeholder={scanned ? "Ask about an issue, request improved code, or plan next steps…" : "Scan the project first"}
                className="max-h-44 min-h-[46px] flex-1 resize-none rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 py-3 text-sm text-white placeholder-slate-500 outline-none transition focus:border-blue-500/50 focus:ring-2 focus:ring-blue-500/20 disabled:opacity-50"
              />
              {sending ? (
                <button type="button" onClick={() => abortRef.current?.abort()} aria-label="Stop generating" className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-xl bg-white/[0.1] text-white transition hover:bg-white/[0.18]">
                  <Square className="h-4 w-4 fill-current" />
                </button>
              ) : (
                <button type="submit" disabled={!input.trim() || !scanned} aria-label="Send message" className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-900/40 transition hover:from-blue-500 hover:to-indigo-500 disabled:opacity-40">
                  <ArrowUp className="h-5 w-5" />
                </button>
              )}
            </form>
            <p className="mt-2 text-center text-[10px] text-slate-600">AI can make mistakes. Check important code before using it.</p>
          </div>
        </section>
      </div>
    </div>
  );
};

export default AssistantPage;
