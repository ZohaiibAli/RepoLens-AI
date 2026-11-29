// client/src/lib/api.ts
const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
const TOKEN_KEY = "repolens_token";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...((options.headers as Record<string, string>) || {})
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    // empty/non-JSON body — leave as null
  }

  if (!res.ok) {
    const message = (body as { message?: string })?.message || `Request failed (${res.status})`;
    throw new ApiError(res.status, message);
  }

  return body as T;
}

const get = <T,>(path: string) => request<T>(path);
const post = <T,>(path: string, data?: unknown) =>
  request<T>(path, { method: "POST", body: data !== undefined ? JSON.stringify(data) : undefined });
const patch = <T,>(path: string, data: unknown) =>
  request<T>(path, { method: "PATCH", body: JSON.stringify(data) });
const del = <T,>(path: string) => request<T>(path, { method: "DELETE" });

// ─── Types ──────────────────────────────────────────────────────────────────

export interface AuthUser {
  id: string;
  name: string;
  email: string;
}
export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export interface ProjectAnalysis {
  totalFiles: number;
  totalFolders: number;
  components: number;
  services: number;
  totalDependencies: number;
  complexityScore: number;
  architectureType: string;
  healthLevel: string;
  healthScore: number;
  riskLevel: "Low" | "Medium" | "High" | "Critical";
  criticalCount: number;
  truncated: boolean;
}

export interface Project {
  _id: string;
  name: string;
  repoUrl: string;
  branch: string;
  repoSource: string;
  description?: string;
  techStack: string[];
  status: "created" | "scanning" | "completed" | "failed";
  error?: string;
  latestScan?: string;
  analysis?: ProjectAnalysis | null;
  previousAnalysis?: ProjectAnalysis | null;
  quality?: ProjectQuality | null;
  createdAt: string;
  updatedAt: string;
}

export interface ScanState {
  _id: string;
  project: string;
  status: "queued" | "running" | "completed" | "failed";
  progress: number;
  currentStepIndex: number;
  message?: string;
  error?: string;
}

export interface GraphNode {
  id: string;
  name: string;
  layer: "API" | "Service" | "Database" | "Queue" | "Cache" | "UI";
  risk: "Low" | "Medium" | "High" | "Critical";
  health: "Healthy" | "Warning" | "Critical";
  healthScore: number;
  dependencies: number;
  description: string;
  kind: "code" | "infra";
}

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  type: "sync" | "async" | "event" | "data";
  bidirectional?: boolean;
  derivation: "manifest" | "compose" | "convention";
}

export interface GraphResponse {
  nodes: GraphNode[];
  edges: GraphEdge[];
  meta: { truncated: boolean; manifestFound: boolean; composeFound: boolean; manifestType: string | null };
}

export interface SimulationImpacted {
  id: string;
  name: string;
  layer: string;
  severity: "Critical" | "High" | "Medium" | "Low";
  reason: string;
  degradation: number;
  ring: number;
}

export interface SimulationResult {
  scenario: "failure" | "latency" | "removal";
  sourceId: string;
  impacted: SimulationImpacted[];
  overallSeverity: "Critical" | "High" | "Medium" | "Low";
  affectedCount: number;
  estimatedImpact: string;
  avgDegradation: number;
  mitigations: string[];
}

export interface TimelineEntry {
  sha: string;
  message: string;
  description?: string;
  author: string;
  authorInitials: string;
  date: string;
  type: "Added" | "Modified" | "Removed" | "Deprecated" | "Restored";
  impact: "Breaking" | "High" | "Low" | "None";
  isRelease: boolean;
  version: string;
}

export interface DocumentationResponse {
  project: { name: string; description: string; repoUrl: string; branch: string };
  about: { language: string | null; license: string | null; stars: number };
  techStack: string[];
  analysis: ProjectAnalysis | null;
  layers: { layer: string; count: number; avgHealth: number }[];
  manifestFound: boolean;
  composeFound: boolean;
  readme: string | null;
}

export interface DashboardProjectRow {
  id: string;
  name: string;
  status: Project["status"];
  repoSource: string;
  repoUrl: string;
  language: string | null;
  totalComponents: number;
  totalDependencies: number;
  healthScore: number | null;
  riskLevel: string | null;
  qualityScore: number | null;
  openFindings: number | null;
  criticalFindings: number | null;
  lastScan: string;
}

export interface DashboardOverview {
  stats: {
    totalProjects: number;
    activeScans: number;
    totalComponents: number;
    avgHealth: number;
    highRiskCount: number;
    avgQuality: number | null;
    openFindings: number;
    criticalFindings: number;
  };
  projects: DashboardProjectRow[];
}

export interface ProjectOverviewInsight {
  id: string;
  kind: "info" | "warning" | "error";
  title: string;
  detail: string;
  location?: string;
  timestamp: string;
}

export interface ProjectOverviewResponse {
  project: {
    id: string;
    name: string;
    description: string;
    repoUrl: string;
    repoSource: string;
    branch: string;
    status: Project["status"];
    error?: string;
    lastScanAt: string;
  };
  analysis: ProjectAnalysis | null;
  quality: ProjectQuality | null;
  previousAnalysis: ProjectAnalysis | null;
  insights: ProjectOverviewInsight[];
}

// ─── Deep analysis ──────────────────────────────────────────────────────────

export type Severity = "critical" | "high" | "medium" | "low";
export type Category = "bug" | "security" | "performance" | "quality" | "architecture";
export type Effort = "small" | "medium" | "large";
export type FindingStatus = "open" | "resolved" | "ignored";
export type AiStatus = "complete" | "partial" | "unavailable" | "skipped";

export interface Scores {
  overall: number;
  bug: number;
  security: number;
  performance: number;
  quality: number;
  architecture: number;
}

export interface FindingCounts {
  total: number;
  bySeverity: Record<Severity, number>;
  byCategory: Record<Category, number>;
}

export interface ProjectQuality {
  scores: Scores;
  counts: FindingCounts;
  aiStatus: AiStatus;
  analyzedAt: string;
}

export interface CodeFix {
  explanation: string;
  code: string;
  language?: string;
  steps: string[];
  caveats: string[];
  provider?: string;
  generatedAt?: string;
}

export interface Finding {
  _id: string;
  category: Category;
  severity: Severity;
  title: string;
  description: string;
  recommendation: string;
  suggestedCode?: string;
  file?: string;
  line?: number | null;
  evidence?: string;
  effort: Effort;
  source: "static" | "ai" | "dependency";
  status: FindingStatus;
  fix?: CodeFix;
}

export interface ReviewSuggestion {
  title: string;
  problem: string;
  why: string;
  suggestion: string;
  example: string;
  priority: "high" | "medium" | "low";
  effort: Effort;
}

export interface ReviewArea {
  score: number | null;
  assessment: string;
  strengths: string[];
  suggestions: ReviewSuggestion[];
}

export type ReviewAreaKey = "architecture" | "folderStructure" | "dependencies" | "scalability";

export type ArchitectureReview = Record<ReviewAreaKey, ReviewArea> & {
  summary: string;
  recommendedStructure: string;
  source: "ai" | "measured";
};

export interface RoadmapItem {
  title: string;
  detail: string;
  findingKeys: string[];
  impact: "high" | "medium" | "low";
  effort: Effort;
  done?: boolean;
}

export interface RoadmapPhase {
  title: string;
  goal: string;
  timeframe: string;
  items: RoadmapItem[];
}

export interface DependencyVulnerability {
  id: string;
  severity: Severity;
  summary: string;
  fixedIn: string | null;
  url: string;
}

export interface DependencyInfo {
  name: string;
  declared: string;
  version: string | null;
  exact: boolean;
  ecosystem: string;
  dev: boolean;
  manifest: string;
  vulnerabilities: DependencyVulnerability[];
}

export interface AnalysisReport {
  summary: string;
  scores: Scores;
  counts: FindingCounts;
  review: ArchitectureReview;
  roadmap: { source: "ai" | "measured"; phases: RoadmapPhase[] };
  dependencies: DependencyInfo[];
  dependenciesChecked: boolean;
  coverage: {
    filesTotal: number;
    filesRead: number;
    filesReviewable: number;
    filesAiReviewed: number;
    filesPartiallyReviewed: number;
    batches: number;
    failedBatches: number;
  };
  providers: string[];
  aiStatus: AiStatus;
  warnings: string[];
  updatedAt: string;
}

export interface AnalysisResponse {
  project: { id: string; name: string; repoUrl: string; branch: string; status: Project["status"]; error?: string };
  analysis: AnalysisReport | null;
  aiProviders: string[];
}

export interface ChatMessage {
  _id: string;
  role: "user" | "assistant";
  content: string;
  finding?: string;
  contextFiles?: string[];
  provider?: string;
  interrupted?: boolean;
  createdAt: string;
}

// ─── API namespaces ─────────────────────────────────────────────────────────

export const authApi = {
  register: (data: { name: string; email: string; password: string }) =>
    post<AuthResponse>("/auth/register", data),
  login: (data: { email: string; password: string }) => post<AuthResponse>("/auth/login", data),
  me: () => get<{ user: AuthUser }>("/auth/me")
};

export const projectsApi = {
  create: (data: {
    name: string;
    repoUrl: string;
    branch?: string;
    repoSource?: string;
    description?: string;
    techStack?: string[];
  }) => post<Project>("/projects", data),
  list: () => get<Project[]>("/projects"),
  get: (id: string) => get<Project>(`/projects/${id}`),
  overview: (id: string) => get<ProjectOverviewResponse>(`/projects/${id}/overview`),
  remove: (id: string) => del<{ deleted: boolean }>(`/projects/${id}`)
};

export const scansApi = {
  start: (projectId: string) =>
    post<{ scanId: string; projectId: string; status: string }>(`/scans/start/${projectId}`),
  get: (scanId: string) => get<ScanState>(`/scans/${scanId}`)
};

export const graphApi = {
  get: (projectId: string) => get<GraphResponse>(`/projects/${projectId}/graph`),
  simulate: (projectId: string, data: { sourceNodeId: string; scenario: string }) =>
    post<SimulationResult>(`/projects/${projectId}/simulate`, data)
};

export const timelineApi = {
  get: (projectId: string) => get<{ entries: TimelineEntry[] }>(`/projects/${projectId}/timeline`)
};

export const docsApi = {
  get: (projectId: string) => get<DocumentationResponse>(`/projects/${projectId}/documentation`)
};

export const dashboardApi = {
  overview: () => get<DashboardOverview>("/dashboard/overview")
};

export const analysisApi = {
  get: (projectId: string) => get<AnalysisResponse>(`/projects/${projectId}/analysis`),
  findings: (projectId: string) => get<{ findings: Finding[] }>(`/projects/${projectId}/findings`),
  setStatus: (projectId: string, findingId: string, status: FindingStatus) =>
    patch<{ finding: Finding; scores: Scores; counts: FindingCounts }>(
      `/projects/${projectId}/findings/${findingId}`,
      { status }
    ),
  fix: (projectId: string, findingId: string, regenerate = false) =>
    post<{ fix: CodeFix; cached: boolean }>(`/projects/${projectId}/findings/${findingId}/fix`, { regenerate }),
  source: (projectId: string, path: string) =>
    get<{ path: string; language: string; content: string }>(
      `/projects/${projectId}/source?path=${encodeURIComponent(path)}`
    ),
  tickRoadmap: (projectId: string, phase: number, item: number, done: boolean) =>
    patch<{ roadmap: AnalysisReport["roadmap"] }>(`/projects/${projectId}/roadmap`, { phase, item, done })
};

export const chatApi = {
  history: (projectId: string) => get<{ messages: ChatMessage[] }>(`/projects/${projectId}/chat`),
  clear: (projectId: string) => del<{ cleared: boolean }>(`/projects/${projectId}/chat`),

  /** Sends a message and streams the reply; resolves once the stream ends. */
  async send(
    projectId: string,
    body: { message: string; findingId?: string },
    handlers: { onToken: (text: string) => void; onDone: (message: ChatMessage) => void },
    signal?: AbortSignal
  ): Promise<void> {
    const token = getToken();
    const res = await fetch(`${API_BASE}/projects/${projectId}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
      signal
    });

    if (!res.ok || !res.body) {
      const err = await res.json().catch(() => null);
      throw new ApiError(res.status, err?.message || `Request failed (${res.status})`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let end: number;
      while ((end = buffer.indexOf("\n\n")) !== -1) {
        const block = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        const event = /^event: (\w+)/m.exec(block)?.[1];
        const data = /^data: (.*)$/m.exec(block)?.[1];
        if (!event || !data) continue;

        const payload = JSON.parse(data);
        if (event === "token") handlers.onToken(payload.text);
        else if (event === "done") handlers.onDone(payload.message);
        else if (event === "error") throw new ApiError(502, payload.message);
      }
    }
  }
};
