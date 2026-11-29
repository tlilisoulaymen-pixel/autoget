import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Globe,
  Key,
  Loader2,
  Play,
  Save,
  Sliders,
  User as UserIcon,
  X,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import type { User } from '../types';
import { cn } from '@/lib/utils';

interface SettingsPanelProps {
  open: boolean;
  onToggleOpen: () => void;
  user: User;
  appMode: string;
  onModeChange: (mode: string) => void;
  onRunSimulationMode: () => void;
  onRefreshShell: () => void;
}

interface UserSettingsData {
  has_custom_api_key: boolean;
  masked_api_key: string;
  llm_provider: string;
  llm_model: string;
  llm_endpoint_url: string;
  webhook_base_url: string;
  auto_process_orders: boolean;
  email_notifications: boolean;
  compact_ui: boolean;
}

interface UserProfileData {
  full_name?: string;
  role_title?: string;
  business_name?: string;
  business_type?: string;
  team_size?: string;
  kyc_status?: string;
  cin_number_masked?: string;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  open,
  onToggleOpen,
  user,
  appMode,
  onModeChange,
  onRunSimulationMode,
  onRefreshShell,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [openSections, setOpenSections] = useState({
    api: true,
    endpoints: true,
    prefs: true,
  });

  const [profile, setProfile] = useState<UserProfileData>({});
  const [settings, setSettings] = useState<UserSettingsData>({
    has_custom_api_key: false,
    masked_api_key: 'NOT_CONFIGURED',
    llm_provider: 'groq',
    llm_model: 'llama-3.3-70b-versatile',
    llm_endpoint_url: 'https://api.groq.com/openai/v1/chat/completions',
    webhook_base_url: 'http://127.0.0.1:8000/api/orders',
    auto_process_orders: true,
    email_notifications: true,
    compact_ui: false,
  });
  const [apiKeyDraft, setApiKeyDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, pRes] = await Promise.all([
        apiFetch('/api/app/settings'),
        apiFetch('/api/app/profile'),
      ]);
      if (sRes?.settings) setSettings(sRes.settings);
      if (pRes?.profile) setProfile(pRes.profile);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  const handleSave = async () => {
    setSaving(true);
    setSavedToast(false);
    try {
      const payload: Record<string, unknown> = {
        llm_provider: settings.llm_provider,
        llm_model: settings.llm_model,
        llm_endpoint_url: settings.llm_endpoint_url,
        webhook_base_url: settings.webhook_base_url,
        auto_process_orders: settings.auto_process_orders,
        email_notifications: settings.email_notifications,
        compact_ui: settings.compact_ui,
      };
      if (apiKeyDraft.trim()) {
        payload.groq_api_key = apiKeyDraft.trim();
      }
      const res = await apiFetch('/api/app/settings', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      if (res?.settings) setSettings(res.settings);
      setApiKeyDraft('');
      setSavedToast(true);
      onRefreshShell();
      setTimeout(() => setSavedToast(false), 3000);
    } catch (e) {
      console.error(e);
    } finally {
      setSaving(false);
    }
  };

  const toggleSection = (key: 'api' | 'endpoints' | 'prefs') => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const initials = (profile.full_name || user.full_name || user.email || '?')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end pointer-events-none">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-[2px] pointer-events-auto"
        onClick={onToggleOpen}
      />

      <aside
        aria-label="Settings Panel"
        className={cn(
          'relative z-10 flex h-full flex-col border-l border-slate-700 bg-[#0E1016] shadow-2xl transition-all duration-300 pointer-events-auto',
          collapsed ? 'w-16' : 'w-full max-w-md',
        )}
      >
        {/* Small arrow collapse/expand toggle on the left edge */}
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? 'Expand settings panel' : 'Collapse settings panel'}
          title={collapsed ? 'Expand settings' : 'Collapse settings'}
          className="absolute -left-3.5 top-6 z-20 flex size-7 items-center justify-center rounded-full border border-slate-600 bg-[#141720] text-slate-300 shadow-lg hover:border-cyan-400 hover:text-cyan-300 transition-colors"
        >
          {collapsed ? <ChevronLeft className="size-4" /> : <ChevronRight className="size-4" />}
        </button>

        {/* Top Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3.5">
          {!collapsed ? (
            <div className="flex items-center gap-2">
              <Sliders className="size-4 text-cyan-400" />
              <h2 className="text-sm font-bold text-slate-100">Settings</h2>
            </div>
          ) : (
            <div className="mx-auto">
              <Sliders className="size-4 text-cyan-400" />
            </div>
          )}
          {!collapsed && (
            <button
              type="button"
              onClick={onToggleOpen}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-slate-200 transition-colors"
              aria-label="Close settings"
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        {collapsed ? (
          <div className="flex flex-col items-center gap-4 py-5">
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              title="Expand user profile & settings"
              className="flex size-9 items-center justify-center rounded-xl bg-cyan-500 font-mono text-xs font-bold text-[#141414]"
            >
              {initials}
            </button>
            <button type="button" onClick={() => setCollapsed(false)} title="API Keys" className="p-2 text-slate-400 hover:text-cyan-300">
              <Key className="size-4" />
            </button>
            <button type="button" onClick={() => setCollapsed(false)} title="Endpoints" className="p-2 text-slate-400 hover:text-cyan-300">
              <Globe className="size-4" />
            </button>
            <button type="button" onClick={() => setCollapsed(false)} title="Preferences" className="p-2 text-slate-400 hover:text-cyan-300">
              <UserIcon className="size-4" />
            </button>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            {/* User Profile Card at the Top */}
            <div className="rounded-xl border border-slate-700/80 bg-slate-900/70 p-4">
              <div className="flex items-center gap-3">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-cyan-500 font-mono text-sm font-bold text-[#141414]">
                  {initials}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-bold text-white">
                      {profile.full_name || user.full_name}
                    </span>
                    <span className="rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-300">
                      {user.role}
                    </span>
                  </div>
                  <div className="truncate text-xs text-slate-400">{user.email}</div>
                  {profile.business_name && (
                    <div className="mt-1 truncate text-[11px] text-slate-500">
                      {profile.business_name} · {profile.role_title || 'Operator'}
                    </div>
                  )}
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <span
                      className={cn(
                        'rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold',
                        profile.kyc_status === 'VERIFIED'
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                          : 'border-slate-700 bg-slate-800/80 text-slate-400',
                      )}
                    >
                      {profile.kyc_status === 'VERIFIED'
                        ? `TN CIN ${profile.cin_number_masked || 'Verified'}`
                        : `KYC ${profile.kyc_status || 'UNVERIFIED'}`}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {loading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="size-5 animate-spin text-slate-500" />
              </div>
            ) : (
              <>
                {/* Section 1: API Key Management */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/40 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleSection('api')}
                    className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-slate-200 hover:bg-slate-800/40 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Key className="size-3.5 text-cyan-400" />
                      API Key Management
                    </span>
                    {openSections.api ? <ChevronDown className="size-4 text-slate-500" /> : <ChevronRight className="size-4 text-slate-500" />}
                  </button>
                  {openSections.api && (
                    <div className="border-t border-slate-800/80 px-4 py-3 space-y-3">
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">LLM Provider</label>
                        <select
                          value={settings.llm_provider}
                          onChange={(e) => setSettings((s) => ({ ...s, llm_provider: e.target.value }))}
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                        >
                          <option value="groq">Groq Cloud (OpenAI-Compatible)</option>
                          <option value="openai">OpenAI Compatible</option>
                          <option value="local">Offline / Deterministic</option>
                        </select>
                      </div>
                      <div>
                        <div className="mb-1 flex items-center justify-between text-[11px]">
                          <label className="text-slate-400">API Key</label>
                          <span className="font-mono text-[10px] text-emerald-400">
                            Active: {settings.masked_api_key}
                          </span>
                        </div>
                        <input
                          type="password"
                          value={apiKeyDraft}
                          onChange={(e) => setApiKeyDraft(e.target.value)}
                          placeholder="Paste new gsk_... key to override"
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 placeholder-slate-600 focus:border-cyan-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Section 2: Endpoint Settings */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/40 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleSection('endpoints')}
                    className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-slate-200 hover:bg-slate-800/40 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Globe className="size-3.5 text-violet-400" />
                      Endpoint Settings
                    </span>
                    {openSections.endpoints ? <ChevronDown className="size-4 text-slate-500" /> : <ChevronRight className="size-4 text-slate-500" />}
                  </button>
                  {openSections.endpoints && (
                    <div className="border-t border-slate-800/80 px-4 py-3 space-y-3">
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">LLM Model</label>
                        <input
                          value={settings.llm_model}
                          onChange={(e) => setSettings((s) => ({ ...s, llm_model: e.target.value }))}
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">LLM Completions Endpoint</label>
                        <input
                          value={settings.llm_endpoint_url}
                          onChange={(e) => setSettings((s) => ({ ...s, llm_endpoint_url: e.target.value }))}
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-slate-400">Order Webhook Ingestion URL</label>
                        <input
                          value={settings.webhook_base_url}
                          onChange={(e) => setSettings((s) => ({ ...s, webhook_base_url: e.target.value }))}
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Section 3: Application Preferences & Mode */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/40 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleSection('prefs')}
                    className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-slate-200 hover:bg-slate-800/40 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Sliders className="size-3.5 text-emerald-400" />
                      Application Preferences
                    </span>
                    {openSections.prefs ? <ChevronDown className="size-4 text-slate-500" /> : <ChevronRight className="size-4 text-slate-500" />}
                  </button>
                  {openSections.prefs && (
                    <div className="border-t border-slate-800/80 px-4 py-3 space-y-3">
                      <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2.5">
                        <div>
                          <div className="text-xs font-semibold text-slate-200">Runtime Mode</div>
                          <div className="text-[11px] text-slate-500">{appMode}</div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onModeChange(appMode === 'PRODUCTION' ? 'SIMULATION' : 'PRODUCTION')}
                            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-slate-500"
                          >
                            Switch
                          </button>
                          <button
                            type="button"
                            onClick={onRunSimulationMode}
                            className="flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20"
                          >
                            <Play className="size-3" /> Run 30d Sim
                          </button>
                        </div>
                      </div>

                      {[
                        { key: 'auto_process_orders' as const, label: 'Auto-process inbound orders' },
                        { key: 'email_notifications' as const, label: 'Alert & escalation notifications' },
                        { key: 'compact_ui' as const, label: 'Compact dashboard density' },
                      ].map((pref) => (
                        <label
                          key={pref.key}
                          className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-800/80 bg-slate-950/50 px-3 py-2 text-xs text-slate-300"
                        >
                          <span>{pref.label}</span>
                          <input
                            type="checkbox"
                            checked={settings[pref.key]}
                            onChange={(e) =>
                              setSettings((s) => ({ ...s, [pref.key]: e.target.checked }))
                            }
                            className="size-4 accent-cyan-500"
                          />
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* Footer Save */}
        {!collapsed && (
          <div className="border-t border-slate-800 px-5 py-3.5 flex items-center justify-between gap-3">
            {savedToast ? (
              <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                <CheckCircle className="size-4" /> Settings saved
              </span>
            ) : (
              <span className="text-[11px] text-slate-500">Stored in control DB</span>
            )}
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-black hover:bg-cyan-400 transition-colors disabled:opacity-60"
            >
              {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
              {saving ? 'Saving…' : 'Save Settings'}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};
