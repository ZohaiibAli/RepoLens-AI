import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Menu, X, Home, LogOut } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import UserMenu from "./UserMenu";
import Avatar from "./ui/Avatar";
import { LogoMark } from "./ui/Logo";

interface AppNavbarProps {
  /** Breadcrumb label for this page, e.g. "Documentation", "Architecture Graph". Omit for the dashboard root. */
  section?: string;
  /** Project name to show inline after the section label ("Scanning › my-repo"). */
  projectName?: string;
  /** Extra right-aligned content (node/edge counts, change counts, etc.) — hidden on mobile. */
  badge?: React.ReactNode;
  /** Extra button rendered before the logo — used by pages with their own mobile content sidebar toggle. */
  leadingAction?: React.ReactNode;
}

/**
 * Shared authenticated-page navbar: logo, section breadcrumb, and the account
 * menu (Home + Sign out live in its dropdown) — collapses into a hamburger
 * panel on mobile so the same nav works identically on every page.
 */
const AppNavbar: React.FC<AppNavbarProps> = ({ section, projectName, badge, leadingAction }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleMobileLogout = () => {
    setMobileOpen(false);
    logout();
    navigate("/");
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-white/[0.06] bg-[#080e1a]/90 backdrop-blur-xl">
      <div className="relative mx-auto flex h-16 max-w-screen-2xl items-center justify-between px-4 sm:px-8">
        {/* Left: logo + breadcrumb */}
        <div className="flex min-w-0 items-center gap-3">
          {leadingAction}
          <Link to="/dashboard" className="flex shrink-0 items-center gap-2.5 transition hover:opacity-80">
            <LogoMark size={34} />
            <span className="hidden shrink-0 text-base font-semibold tracking-tight sm:block">
              <span className="text-white">Code</span>{" "}
              <span className="bg-gradient-to-r from-blue-400 to-cyan-300 bg-clip-text text-transparent">
                Chronicle
              </span>
            </span>
          </Link>
          {section && (
            <div className="hidden items-center gap-1.5 truncate pl-1 ml-1 border-l border-white/[0.08] lg:flex">
              <span className="truncate pl-2.5 text-sm text-slate-400">{section}</span>
              {projectName && (
                <>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0 text-slate-600">
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                  <span className="truncate text-sm font-medium text-slate-300">{projectName}</span>
                </>
              )}
            </div>
          )}
        </div>

        {/* Right: badge + account (desktop) / hamburger (mobile) */}
        <div className="flex items-center gap-3">
          {badge && <div className="hidden sm:flex">{badge}</div>}
          <div className="hidden sm:block">
            <UserMenu />
          </div>
          <button
            onClick={() => setMobileOpen(o => !o)}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/[0.06] hover:text-white sm:hidden"
            aria-label="Menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile panel: landing link, section context, account, sign out */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="overflow-hidden border-b border-white/[0.06] bg-[#080e1a] sm:hidden"
          >
            <div className="flex flex-col gap-1 px-4 py-3">
              {(section || badge) && (
                <div className="flex flex-wrap items-center gap-2 px-3 py-1.5 text-xs text-slate-500">
                  {section && <span>{section}{projectName ? ` › ${projectName}` : ""}</span>}
                  {badge}
                </div>
              )}

              <div className="my-1 border-t border-white/[0.06]" />

              <div className="flex items-center gap-3 px-3 py-1.5">
                <Avatar name={user?.name || "Account"} variant="initials" size={32} status="online" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-white">{user?.name || "…"}</p>
                  <p className="truncate text-xs text-slate-500">{user?.email}</p>
                </div>
              </div>
              <Link
                to="/"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-white/[0.06]"
              >
                <Home className="h-4 w-4" />
                Home
              </Link>
              <button
                onClick={handleMobileLogout}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-rose-400 transition hover:bg-white/[0.06]"
              >
                <LogOut className="h-4 w-4" />
                Sign out
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};

export default AppNavbar;
