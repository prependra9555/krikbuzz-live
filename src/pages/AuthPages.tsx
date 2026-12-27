import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { api, ApiError } from '../services/api';

function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#060b14] text-[#f1f5f9] flex flex-col">
      <header className="border-b border-[#1a2840] bg-[#080f1b] px-4 lg:px-8 h-16 flex items-center justify-between">
        <Link to="/" className="font-display text-2xl font-bold tracking-wider text-white">
          KRIKBUZZ <span className="text-[#10e87e]">LIVE</span>
        </Link>
        <Link to="/match/demo" className="text-xs font-medium text-[#22d3ee] hover:underline">
          Watch Live Match
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-7 space-y-6">
          <div>
            <h1 className="font-display text-3xl font-bold text-white">{title}</h1>
            <p className="text-sm text-slate-400 mt-1">{subtitle}</p>
          </div>
          {children}
          <div className="pt-4 border-t border-[#1a2840] text-center text-xs text-slate-400">
            {footer}
          </div>
        </div>
      </main>
    </div>
  );
}

export function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      toast.push(`Welcome back, ${user.name}!`, 'success');
      navigate(user.role === 'admin' ? '/admin' : '/match/demo');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Sign in to Krikbuzz Live"
      subtitle="Access over predictions, fan chat, and your leaderboard ranking."
      footer={
        <span>
          New here?{' '}
          <Link to="/signup" className="text-[#10e87e] font-medium hover:underline">
            Create a fan account
          </Link>
        </span>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-300">Email address</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-lg border border-[#24344d] bg-[#080f1b] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#10e87e] focus:outline-none"
          />
        </label>
        <label className="block space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-300">Password</span>
            <Link to="/forgot-password" className="text-xs text-[#22d3ee] hover:underline">
              Forgot password?
            </Link>
          </div>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full rounded-lg border border-[#24344d] bg-[#080f1b] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#10e87e] focus:outline-none"
          />
        </label>
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-[#10e87e] py-2.5 text-sm font-semibold text-[#04130b] hover:bg-[#22f08c] disabled:opacity-50 transition-colors cursor-pointer"
        >
          {submitting ? 'Signing in…' : 'Sign In'}
        </button>
      </form>
    </AuthShell>
  );
}

export function SignupPage() {
  const { signup } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const user = await signup(name.trim(), email.trim(), password);
      toast.push(`Account created. Welcome, ${user.name}!`, 'success');
      navigate('/match/demo');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Create your fan account"
      subtitle="Join thousands of cricket fans predicting overs and chatting live."
      footer={
        <span>
          Already have an account?{' '}
          <Link to="/login" className="text-[#10e87e] font-medium hover:underline">
            Sign in
          </Link>
        </span>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-300">Full name</span>
          <input
            type="text"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Aarav Sharma"
            className="w-full rounded-lg border border-[#24344d] bg-[#080f1b] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#10e87e] focus:outline-none"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-300">Email address</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-lg border border-[#24344d] bg-[#080f1b] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#10e87e] focus:outline-none"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-300">Password</span>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 6 characters"
            className="w-full rounded-lg border border-[#24344d] bg-[#080f1b] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#10e87e] focus:outline-none"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-300">Confirm password</span>
          <input
            type="password"
            required
            minLength={6}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter password"
            className="w-full rounded-lg border border-[#24344d] bg-[#080f1b] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#10e87e] focus:outline-none"
          />
        </label>
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-[#10e87e] py-2.5 text-sm font-semibold text-[#04130b] hover:bg-[#22f08c] disabled:opacity-50 transition-colors cursor-pointer"
        >
          {submitting ? 'Creating account…' : 'Create Account'}
        </button>
      </form>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage(null);
    try {
      const res = await api.forgotPassword(email.trim());
      setMessage(res.message);
    } catch {
      setMessage('Unable to submit password reset request right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter the email registered with your Krikbuzz Live account."
      footer={
        <Link to="/login" className="text-[#10e87e] font-medium hover:underline">
          Back to sign in
        </Link>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        {message && (
          <div className="rounded-lg border border-[#22d3ee]/40 bg-[#22d3ee]/10 px-3.5 py-2.5 text-xs text-cyan-100 leading-relaxed">
            {message}
          </div>
        )}
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-300">Email address</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-lg border border-[#24344d] bg-[#080f1b] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#10e87e] focus:outline-none"
          />
        </label>
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-[#22d3ee] py-2.5 text-sm font-semibold text-[#04131c] hover:bg-[#49def3] disabled:opacity-50 transition-colors cursor-pointer"
        >
          {submitting ? 'Submitting…' : 'Send Reset Instructions'}
        </button>
      </form>
    </AuthShell>
  );
}
