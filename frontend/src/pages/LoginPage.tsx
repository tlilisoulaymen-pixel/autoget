import React, { useState } from 'react';
import { KeyRound, Lock, ShieldCheck, Sparkles, UserCheck } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { apiFetch, setStoredAuth } from '../api/client';
import { User } from '../types';

interface LoginPageProps {
  onAuthenticated: (user: User) => void;
  /** Back to the landing page (optional). */
  onBack?: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onAuthenticated, onBack }) => {
  const [email, setEmail] = useState('owner@autoget.ai');
  const [password, setPassword] = useState('Autoget2026!');
  const [customHonorific, setCustomHonorific] = useState('Mr. X');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email,
          password,
          custom_honorific: customHonorific.trim() || undefined,
        }),
      });
      setStoredAuth(res.token, res.user);
      onAuthenticated(res.user);
    } catch (err: any) {
      setError(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const fillPreset = (presetEmail: string, presetPass: string, honorific: string) => {
    setEmail(presetEmail);
    setPassword(presetPass);
    setCustomHonorific(honorific);
  };

  return (
    <div className="min-h-screen autoget-grid-bg flex items-center justify-center p-4 relative">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="absolute top-5 left-5 font-mono text-[11px] uppercase tracking-[0.14em] text-slate-400 hover:text-cyan-300"
        >
          ← Back to home
        </button>
      )}
      <div className="mt-10 sm:mt-0 w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 autoget-card rounded-3xl overflow-hidden border border-slate-800">
        {/* Left Brand Showcase */}
        <div className="lg:col-span-6 p-8 bg-gradient-to-br from-[#1A120C] via-[#0D0F13] to-[#08090B] border-b lg:border-b-0 lg:border-r border-slate-800 flex flex-col justify-between">
          <div>
            <BrandLogo size="lg" showTagline />
            <h1 className="mt-6 text-2xl font-semibold text-white leading-tight">
              The agents run the company.{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-purple-400">
                The human governs the agents.
              </span>
            </h1>
            <p className="mt-3 text-xs text-slate-400 leading-relaxed">
              Eight AI agents run a simulated manufacturing company. You approve what they cannot decide alone.
            </p>

            <div className="mt-6 space-y-2.5 text-xs">
              <div className="flex items-center gap-2.5 text-slate-300">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Every action checked, every step in a tamper-proof ledger</span>
              </div>
              <div className="flex items-center gap-2.5 text-slate-300">
                <Sparkles className="w-4 h-4 text-purple-400 shrink-0" />
                <span>Each decision explained, with its policy and evidence</span>
              </div>
              <div className="flex items-center gap-2.5 text-slate-300">
                <Lock className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>A 3D twin of the plant, with owner-approved commands</span>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-4 border-t border-slate-800/80 text-[11px] font-mono text-slate-500">
            Synthetic data · runs offline · no real bank or factory links
          </div>
        </div>

        {/* Right Login Form */}
        <div className="lg:col-span-6 p-8 bg-[#0D0F13]">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white">Sign in</h2>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              RBAC PROTECTED
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">Pick a demo profile or enter your details.</p>

          {/* One-Click Demo Presets */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-4">
            <button
              type="button"
              onClick={() => fillPreset('owner@autoget.ai', 'Autoget2026!', 'Mr. X')}
              className="p-2.5 rounded-xl border border-cyan-500/35 bg-cyan-500/10 hover:bg-cyan-500/20 text-left transition"
            >
              <div className="text-[10px] font-mono text-cyan-300 font-bold">OWNER (Mr. X)</div>
              <div className="text-[11px] text-slate-300 truncate">owner@autoget.ai</div>
            </button>
            <button
              type="button"
              onClick={() => fillPreset('alex.mercer@autoget.ai', 'AutogetOwner2026!', 'Mr. Mercer')}
              className="p-2.5 rounded-xl border border-purple-500/35 bg-purple-500/10 hover:bg-purple-500/20 text-left transition"
            >
              <div className="text-[10px] font-mono text-purple-300 font-bold">OWNER (Mercer)</div>
              <div className="text-[11px] text-slate-300 truncate">alex.mercer@autoget.ai</div>
            </button>
            <button
              type="button"
              onClick={() => fillPreset('observer@autoget.ai', 'AutogetObserver2026!', 'Ms. Vance')}
              className="p-2.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-left transition"
            >
              <div className="text-[10px] font-mono text-slate-300 font-bold">OBSERVER</div>
              <div className="text-[11px] text-slate-400 truncate">Read-Only Audit</div>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Corporate Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3.5 py-2.5 text-xs font-mono text-white focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Display name
              </label>
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-cyan-400 shrink-0" />
                <input
                  type="text"
                  value={customHonorific}
                  onChange={(e) => setCustomHonorific(e.target.value)}
                  placeholder="e.g. Mr. X"
                  className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3.5 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>

            {error && (
              <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/40 text-xs text-red-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 shadow-[0_6px_25px_rgba(255,122,69,0.35)] transition"
            >
              <KeyRound className="w-4 h-4" />
              <span>{loading ? 'Signing in…' : 'Sign in'}</span>
            </button>
          </form>

          <div className="mt-5 p-3 rounded-xl bg-slate-950 border border-slate-800/90 text-[11px] font-mono text-slate-400 space-y-1">
            <div className="text-slate-300 font-semibold">Demo accounts</div>
            <div>Owner: owner@autoget.ai / Autoget2026!</div>
            <div>Observer: observer@autoget.ai / AutogetObserver2026!</div>
          </div>
        </div>
      </div>
    </div>
  );
};
