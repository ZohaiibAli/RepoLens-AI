// client/src/lib/api.ts
const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
const TOKEN_KEY = "lsa_token";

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
  createdAt: string;
  updatedAt: string;
}

export interface ScanState {
  _id: string;
  project: string;
  status: "queued" | "running" | "completed" | "failed";
  progress: number;
  currentStepIndex: number;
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
  lastScan: string;
}

export interface DashboardOverview {
  stats: {
    totalProjects: number;
    activeScans: number;
    totalComponents: number;
    avgHealth: number;
    highRiskCount: number;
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
  previousAnalysis: ProjectAnalysis | null;
  insights: ProjectOverviewInsight[];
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
  overview: (id: string) => get<ProjectOverviewResponse>(`/projects/${id}/overview`)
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
