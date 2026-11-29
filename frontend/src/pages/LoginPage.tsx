import React, { useState } from 'react';
import { KeyRound, Lock, ShieldCheck, Sparkles, UserCheck } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { apiFetch, setStoredAuth } from '../api/client';
import { User } from '../types';

interface LoginPageProps {
  onAuthenticated: (user: User) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onAuthenticated }) => {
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
    <div className="min-h-screen autoget-grid-bg flex items-center justify-center p-4">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 autoget-card rounded-3xl overflow-hidden border border-cyan-500/25">
        {/* Left Brand Showcase */}
        <div className="lg:col-span-6 p-8 bg-gradient-to-br from-[#0b1329] via-[#080d1c] to-[#050811] border-b lg:border-b-0 lg:border-r border-slate-800 flex flex-col justify-between">
          <div>
            <BrandLogo size="lg" showTagline />
            <h1 className="mt-6 text-2xl font-extrabold text-white leading-tight">
              The Agents Run the Company.{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-purple-400">
                The Human Governs the Agents.
              </span>
            </h1>
            <p className="mt-3 text-xs text-slate-400 leading-relaxed">
              AUTOGEt is an offline-first autonomous enterprise operating system coordinating 6 specialized AI agents across Sales, Manufacturing Delivery, Double-Entry Treasury, OT/Cybersecurity, and Quantitative Forecasting.
            </p>

            <div className="mt-6 space-y-2.5 text-xs">
              <div className="flex items-center gap-2.5 text-slate-300">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Permission-checked ToolGateway & SHA-256 hash-chained ledger</span>
              </div>
              <div className="flex items-center gap-2.5 text-slate-300">
                <Sparkles className="w-4 h-4 text-purple-400 shrink-0" />
                <span>12-field Explainable AI Decision Explorer & Live Ablation Lab</span>
              </div>
              <div className="flex items-center gap-2.5 text-slate-300">
                <Lock className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>Three.js 3D Factory Digital Twin & Human-in-the-Loop IoT Safety</span>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-4 border-t border-slate-800/80 text-[11px] font-mono text-slate-500">
            100% Synthetic Data • Offline Hackathon Environment • Zero External Bank/OT Links
          </div>
        </div>

        {/* Right Login Form */}
        <div className="lg:col-span-6 p-8 bg-[#070b16]">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white">Executive Governance Sign-In</h2>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              RBAC PROTECTED
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">Select a demo board profile or enter credentials below.</p>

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
                Executive Header Greeting Name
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
              className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 shadow-[0_6px_25px_rgba(6,182,212,0.35)] transition"
            >
              <KeyRound className="w-4 h-4" />
              <span>{loading ? 'Authenticating Session...' : 'Enter AUTOGEt Command OS'}</span>
            </button>
          </form>

          <div className="mt-5 p-3 rounded-xl bg-slate-950 border border-slate-800/90 text-[11px] font-mono text-slate-400 space-y-1">
            <div className="text-slate-300 font-semibold">Documented Hackathon Demo Credentials:</div>
            <div>Owner: owner@autoget.ai / Autoget2026!</div>
            <div>Observer: observer@autoget.ai / AutogetObserver2026!</div>
          </div>
        </div>
      </div>
    </div>
  );
};
