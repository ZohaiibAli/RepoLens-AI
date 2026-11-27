/**
 * Code Chronicle — Sign In
 * --------------------------------------
 * @tech React 18 · TypeScript · Tailwind CSS · Framer Motion
 */

import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Mail, Lock } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { ApiError } from "../lib/api";
import AuthShell, {
  AuthField,
  AuthError,
  AuthSubmit,
  authStagger,
  authRise,
} from "../components/layouts/AuthShell";

const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [succeeded, setSucceeded] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(email, password);
      // Hold the success state briefly so the button's morph is actually seen
      // before the route swaps out from under it.
      setSucceeded(true);
      setTimeout(() => navigate("/dashboard"), 550);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Login failed. Please try again.");
      setLoading(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Welcome back"
      title="Sign in to your systems"
      subtitle="Pick up where you left off — your scans, graphs, and timelines are waiting."
      footer={
        <>
          Don&apos;t have an account?{" "}
          <Link to="/register" className="font-semibold text-blue-400 transition-colors hover:text-blue-300">
            Create one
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
          revealable
          autoComplete="current-password"
          placeholder="••••••••"
          icon={<Lock className="h-4 w-4" />}
        />

        <motion.div variants={authRise} className="pt-1">
          <AuthSubmit
            label="Sign In"
            loadingLabel="Signing in…"
            loading={loading}
            succeeded={succeeded}
            disabled={!email || !password}
          />
        </motion.div>
      </motion.form>
    </AuthShell>
  );
};

export default LoginPage;
