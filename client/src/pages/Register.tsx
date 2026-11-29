/**
 * RepoLens AI — Create Account
 * ---------------------------------------------
 * @tech React 18 · TypeScript · Tailwind CSS · Framer Motion
 */

import React, { useMemo, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Mail, Lock, User } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { ApiError } from "../lib/api";
import Avatar from "../components/ui/Avatar";
import AuthShell, {
  AuthField,
  AuthError,
  AuthSubmit,
  authStagger,
  authRise,
} from "../components/layouts/AuthShell";

// Mirrors the server's rule (auth.controller.js: min 6 chars) and adds the
// composition signals that actually move a password's strength.
function scorePassword(pw: string) {
  if (!pw) return { score: 0, label: "", color: "", bar: "" };
  let score = 0;
  if (pw.length >= 6) score++;
  if (pw.length >= 10) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^\w\s]/.test(pw)) score++;

  if (score <= 1) return { score: 1, label: "Weak", color: "text-rose-400", bar: "bg-rose-500" };
  if (score <= 3) return { score, label: "Fair", color: "text-amber-400", bar: "bg-amber-400" };
  if (score === 4) return { score, label: "Strong", color: "text-emerald-400", bar: "bg-emerald-400" };
  return { score: 5, label: "Excellent", color: "text-cyan-300", bar: "bg-cyan-400" };
}

const RegisterPage: React.FC = () => {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [succeeded, setSucceeded] = useState(false);

  const strength = useMemo(() => scorePassword(password), [password]);
  const canSubmit = name.trim() !== "" && email !== "" && password.length >= 6;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await register(name, email, password);
      setSucceeded(true);
      setTimeout(() => navigate("/dashboard"), 550);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Registration failed. Please try again.");
      setLoading(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Get started"
      title="Create your account"
      subtitle="Point RepoLens AI at a public repository and get a prioritized list of what to fix in minutes."
      footer={
        <>
          Already have an account?{" "}
          <Link to="/login" className="font-semibold text-blue-400 transition-colors hover:text-blue-300">
            Sign in
          </Link>
        </>
      }
    >
      <motion.form
        onSubmit={handleSubmit}
        variants={authStagger}
        initial="hidden"
        animate="show"
        className="space-y-4"
      >
        <AuthError message={error} />

        {/* Live identity preview — the avatar the app will actually use for them,
            generated from the name as they type it. */}
        <AnimatePresence>
          {name.trim() && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.3 }}
              className="overflow-hidden"
            >
              <div className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.03] px-4 py-3">
                <Avatar name={name} variant="orbit" size={40} status="online" animated />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-white">{name}</p>
                  <p className="text-[11px] text-slate-500">This will be your avatar</p>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AuthField
          label="Full name"
          value={name}
          onChange={setName}
          required
          autoComplete="name"
          placeholder="Alex Kim"
          icon={<User className="h-4 w-4" />}
        />

        <AuthField
          label="Email"
          type="email"
          value={email}
          onChange={setEmail}
          required
          autoComplete="email"
          placeholder="you@example.com"
          icon={<Mail className="h-4 w-4" />}
        />

        <AuthField
          label="Password"
          value={password}
          onChange={setPassword}
          required
          minLength={6}
          revealable
          autoComplete="new-password"
          placeholder="At least 6 characters"
          icon={<Lock className="h-4 w-4" />}
        />

        {/* Strength meter */}
        <AnimatePresence>
          {password && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.25 }}
              className="overflow-hidden"
            >
              <div className="flex items-center gap-3 px-1">
                <div className="flex flex-1 gap-1.5">
                  {[1, 2, 3, 4, 5].map(i => (
                    <motion.span
                      key={i}
                      initial={false}
                      animate={{ opacity: i <= strength.score ? 1 : 0.18 }}
                      transition={{ duration: 0.25, delay: i * 0.03 }}
                      className={`h-1 flex-1 rounded-full ${i <= strength.score ? strength.bar : "bg-white/20"}`}
                    />
                  ))}
                </div>
                <motion.span
                  key={strength.label}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`w-16 text-right text-[11px] font-semibold ${strength.color}`}
                >
                  {strength.label}
                </motion.span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.div variants={authRise} className="pt-1">
          <AuthSubmit
            label="Create Account"
            loadingLabel="Creating account…"
            loading={loading}
            succeeded={succeeded}
            disabled={!canSubmit}
          />
        </motion.div>
      </motion.form>
    </AuthShell>
  );
};

export default RegisterPage;
