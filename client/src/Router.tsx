import { Suspense, lazy, type ReactNode } from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";
import ProtectedRoute from "./components/ProtectedRoute";
import Landing from "./pages/Landing";

// Landing is eager (it is the entry point for every cold visit). Everything
// behind auth is split out so the first paint doesn't carry the graph, timeline,
// simulation, and documentation pages it isn't going to render.
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const Dashboard = lazy(() => import("./components/layouts/Dashboard"));
const ProjectSetup = lazy(() => import("./components/layouts/ProjectSetup"));
const ScanProgress = lazy(() => import("./components/layouts/ScanProgress"));
const SystemOverview = lazy(() => import("./components/layouts/SystemOverview"));
const GraphPage = lazy(() => import("./components/ui/GraphPage"));
const ImpactSimulate = lazy(() => import("./components/ui/ImpactSimulate"));
const ArchitectureTimeline = lazy(() => import("./components/ui/ArchitectureTimeline"));
const DocumentationPage = lazy(() => import("./components/ui/DocumentationPage"));
const AnalysisPage = lazy(() => import("./components/layouts/AnalysisPage"));
const AssistantPage = lazy(() => import("./components/layouts/AssistantPage"));

/** Matches the spinner ProtectedRoute already shows, so a chunk fetch and an
 *  auth check look like one continuous load rather than two different waits. */
const RouteFallback = () => (
  <div className="flex min-h-screen items-center justify-center bg-[#060d1a]">
    <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
  </div>
);

const page = (element: ReactNode) => <Suspense fallback={<RouteFallback />}>{element}</Suspense>;

const guarded = (element: ReactNode) =>
  page(<ProtectedRoute>{element}</ProtectedRoute>);

export const router = createBrowserRouter(
  [
    { path: "/", element: <Landing /> },
    { path: "/login", element: page(<Login />) },
    { path: "/register", element: page(<Register />) },
    { path: "/dashboard", element: guarded(<Dashboard />) },
    { path: "/project-setup", element: guarded(<ProjectSetup />) },
    { path: "/scan-progress/:projectId", element: guarded(<ScanProgress />) },
    { path: "/analysis/:projectId", element: guarded(<AnalysisPage />) },
    { path: "/assistant/:projectId", element: guarded(<AssistantPage />) },
    { path: "/system-overview/:projectId", element: guarded(<SystemOverview />) },
    { path: "/graph-page/:projectId", element: guarded(<GraphPage />) },
    { path: "/impact-simulation/:projectId", element: guarded(<ImpactSimulate />) },
    { path: "/architecture-timeline/:projectId", element: guarded(<ArchitectureTimeline />) },
    { path: "/documentation/:projectId", element: guarded(<DocumentationPage />) },
    { path: "*", element: <Navigate to="/" replace /> },
  ],
  {
    // Vite already exposes the configured `base` here, so the router stays correct
    // whether the app is served from "/" or a sub-path.
    basename: import.meta.env.BASE_URL,
  }
);
