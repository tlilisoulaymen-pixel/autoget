import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle,
  ChevronRight,
  Code2,
  ExternalLink,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { cn } from '@/lib/utils';

interface Business {
  id: string;
  business_name: string;
  business_type: string;
  tagline: string;
  is_configured: number;
  is_active: number;
  starting_cash_usd: number;
  connectors: Array<{ id: string; name: string; role: string; trigger: string; connected: boolean }>;
  trigger_count: number;
}

interface LinkBusinessPanelProps {
  open: boolean;
  onClose: () => void;
  activeBizId: string;
  mode: string;
  onModeChange: (mode: string) => void;
  onRunSimulationMode: () => void;
  onActivate: (bizId: string) => void;
  onTrigger: () => void;
}

const CONNECTOR_COLORS: Record<string, string> = {
  stripe: '#635BFF',
  shopify: '#96BF48',
  odoo: '#875A7B',
  hubspot: '#FF7A59',
  fedex: '#FF6600',
  aws: '#FF9900',
  adyen: '#0ABF53',
  taxjar: '#E03A3E',
};

const ConnectorBadge: React.FC<{ id: string; name: string; connected: boolean }> = ({ id, name, connected }) => (
  <span
    className={cn(
      'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold border',
      connected ? 'bg-slate-900 border-slate-700' : 'bg-slate-900/50 border-slate-800 opacity-60',
    )}
    title={name}
  >
    <span className="size-2 rounded-full" style={{ background: CONNECTOR_COLORS[id] || '#64748b' }} />
    {name.split(' ')[0]}
    {connected && <span className="text-emerald-400">✓</span>}
  </span>
);

const BizCard: React.FC<{
  biz: Business;
  isActive: boolean;
  onActivate: () => void;
  onTrigger: () => void;
  activating: boolean;
  triggering: boolean;
}> = ({ biz, isActive, onActivate, onTrigger, activating, triggering }) => (
  <div
    className={cn(
      'rounded-xl border p-4 transition-all duration-200',
      isActive ? 'border-cyan-500/40 bg-cyan-500/5' : 'border-slate-700 bg-slate-900/50 hover:border-slate-600',
    )}
  >
    <div className="flex items-start justify-between gap-3 mb-2">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <span className="text-sm font-semibold text-slate-100 truncate">{biz.business_name}</span>
          {isActive && (
            <span className="shrink-0 rounded-md border border-cyan-500/40 bg-cyan-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-400">
              ACTIVE
            </span>
          )}
          {biz.is_configured === 1 && !isActive && (
            <span className="shrink-0 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400">
              READY
            </span>
          )}
        </div>
        <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">{biz.tagline}</p>
      </div>
    </div>

    <div className="mb-3 flex flex-wrap gap-1">
      {biz.connectors.slice(0, 4).map((c) => (
        <ConnectorBadge key={c.id} id={c.id} name={c.name} connected={c.connected} />
      ))}
    </div>

    {biz.trigger_count > 0 && (
      <p className="mb-3 text-[11px] text-slate-500">
        <Zap className="inline size-3 mr-0.5 text-amber-400" />
        {biz.trigger_count} order{biz.trigger_count !== 1 ? 's' : ''} triggered
      </p>
    )}

    <div className="flex items-center gap-2">
      {!isActive ? (
        <button
          type="button"
          onClick={onActivate}
          disabled={activating}
          className="flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20 transition-colors disabled:opacity-60"
        >
          {activating ? <Loader2 className="size-3.5 animate-spin" /> : <ChevronRight className="size-3.5" />}
          {activating ? 'Activating…' : 'Activate'}
        </button>
      ) : (
        <button
          type="button"
          onClick={onTrigger}
          disabled={triggering}
          className="flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 transition-colors disabled:opacity-60"
        >
          {triggering ? <Loader2 className="size-3.5 animate-spin" /> : <Play className="size-3.5" />}
          {triggering ? 'Triggering…' : 'Run Live Trigger'}
        </button>
      )}
    </div>
  </div>
);

export const LinkBusinessPanel: React.FC<LinkBusinessPanelProps> = ({
  open,
  onClose,
  activeBizId,
  mode,
  onModeChange,
  onRunSimulationMode,
  onActivate,
  onTrigger,
}) => {
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [loading, setLoading] = useState(false);
  const [activatingId, setActivatingId] = useState<string | null>(null);
  const [triggeringId, setTriggeringId] = useState<string | null>(null);
  const [modeChanging, setModeChanging] = useState(false);
  const [triggerResult, setTriggerResult] = useState<string | null>(null);

  // Custom Business Intake -> Agent JSON Conversion
  const [showAddForm, setShowAddForm] = useState(false);
  const [intakeBusy, setIntakeBusy] = useState(false);
  const [ingestedJson, setIngestedJson] = useState<Record<string, unknown> | null>(null);
  const [intakeForm, setIntakeForm] = useState({
    business_name: '',
    business_type: 'E-Commerce & Online Store',
    raw_description: '',
    products_input: '',
    connectors_input: 'Stripe, Shopify, FedEx',
    starting_cash_usd: 50000,
  });

  const loadBusinesses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/app/businesses');
      setBusinesses(res.businesses || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) loadBusinesses();
  }, [open, loadBusinesses]);

  const handleActivate = async (bizId: string) => {
    setActivatingId(bizId);
    try {
      await apiFetch(`/api/app/businesses/${bizId}/activate`, { method: 'POST' });
      onActivate(bizId);
      await loadBusinesses();
    } catch (e) {
      console.error(e);
    } finally {
      setActivatingId(null);
    }
  };

  const handleTrigger = async (bizId: string) => {
    setTriggeringId(bizId);
    setTriggerResult(null);
    try {
      const res = await apiFetch(`/api/app/businesses/${bizId}/trigger`, { method: 'POST' });
      setTriggerResult(res.order?.order?.id || 'ORD-triggered');
      onTrigger();
      await loadBusinesses();
    } catch (e) {
      console.error(e);
    } finally {
      setTriggeringId(null);
    }
  };

  const handleModeToggle = async () => {
    const nextMode = mode === 'PRODUCTION' ? 'SIMULATION' : 'PRODUCTION';
    setModeChanging(true);
    try {
      await apiFetch('/api/app/mode', {
        method: 'POST',
        body: JSON.stringify({ mode: nextMode }),
      });
      onModeChange(nextMode);
    } catch (e) {
      console.error(e);
    } finally {
      setModeChanging(false);
    }
  };

  const handleSubmitIntake = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!intakeForm.business_name.trim() || !intakeForm.raw_description.trim()) return;
    setIntakeBusy(true);
    setIngestedJson(null);
    try {
      const res = await apiFetch('/api/app/businesses/intake', {
        method: 'POST',
        body: JSON.stringify({
          ...intakeForm,
          activate_immediately: true,
        }),
      });
      setIngestedJson(res.ingested_json || null);
      if (res.business_id) {
        onActivate(res.business_id);
      }
      setShowAddForm(false);
      await loadBusinesses();
    } catch (err) {
      console.error(err);
    } finally {
      setIntakeBusy(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />

      <div className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-slate-700 bg-[#0E1016] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div>
            <h2 className="text-sm font-bold text-slate-100">Connected Business</h2>
            <p className="text-xs text-slate-500">Add, activate, or trigger your pipeline</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => { setShowAddForm((s) => !s); setIngestedJson(null); }}
              className="flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20 transition-colors"
            >
              <Plus className="size-3.5" /> Add Business
            </button>
            <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:text-slate-200 hover:bg-slate-800 transition-colors">
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Mode toggle + Run 30-Day Simulation Mode */}
        <div className="border-b border-slate-800 px-5 py-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Active mode</span>
            <div className="flex items-center gap-2">
              <span className={cn('text-xs font-semibold', mode === 'PRODUCTION' ? 'text-emerald-400' : 'text-amber-400')}>
                {mode}
              </span>
              <button
                type="button"
                onClick={handleModeToggle}
                disabled={modeChanging}
                className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-400 hover:border-slate-600 hover:text-slate-200 transition-colors disabled:opacity-60"
              >
                {modeChanging ? <Loader2 className="size-3 animate-spin" /> : <RefreshCw className="size-3" />}
                Switch to {mode === 'PRODUCTION' ? 'Simulation' : 'Production'}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => { onRunSimulationMode(); onClose(); }}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 transition-colors"
          >
            <Play className="size-3.5" /> Run Simulation Mode (30-Day Dynamic Flow)
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {/* Agent Business Intake Form -> JSON Conversion */}
          {showAddForm && (
            <form onSubmit={handleSubmitIntake} className="rounded-xl border border-cyan-500/30 bg-slate-900/90 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
                <Sparkles className="size-3.5" />
                Agent Intake → Canonical JSON Converter
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Business Name</label>
                <input
                  required
                  value={intakeForm.business_name}
                  onChange={(e) => setIntakeForm((f) => ({ ...f, business_name: e.target.value }))}
                  placeholder="e.g. Atlas Robotics Supply"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Business Type</label>
                  <input
                    required
                    value={intakeForm.business_type}
                    onChange={(e) => setIntakeForm((f) => ({ ...f, business_type: e.target.value }))}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Starting Cash ($)</label>
                  <input
                    type="number"
                    min={1000}
                    value={intakeForm.starting_cash_usd}
                    onChange={(e) => setIntakeForm((f) => ({ ...f, starting_cash_usd: Number(e.target.value) }))}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Describe your business & order flow</label>
                <textarea
                  required
                  rows={2}
                  value={intakeForm.raw_description}
                  onChange={(e) => setIntakeForm((f) => ({ ...f, raw_description: e.target.value }))}
                  placeholder="Describe what you sell, how orders arrive, and fulfillment..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Products / Services (comma or line separated)</label>
                <input
                  value={intakeForm.products_input}
                  onChange={(e) => setIntakeForm((f) => ({ ...f, products_input: e.target.value }))}
                  placeholder="e.g. Smart Sensor Kit, Priority Setup Service"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Connectors (comma separated)</label>
                <input
                  value={intakeForm.connectors_input}
                  onChange={(e) => setIntakeForm((f) => ({ ...f, connectors_input: e.target.value }))}
                  placeholder="Stripe, Shopify, Odoo, HubSpot"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-400 hover:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={intakeBusy}
                  className="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-black hover:bg-cyan-400 disabled:opacity-60"
                >
                  {intakeBusy ? <Loader2 className="size-3.5 animate-spin" /> : <Code2 className="size-3.5" />}
                  {intakeBusy ? 'Converting to JSON…' : 'Convert & Link'}
                </button>
              </div>
            </form>
          )}

          {/* Converted JSON Preview */}
          {ingestedJson && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/5 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-emerald-300">
                <span className="flex items-center gap-1.5">
                  <Code2 className="size-3.5" /> Agent-Converted System JSON
                </span>
                <button type="button" onClick={() => setIngestedJson(null)} className="text-slate-400 hover:text-white">
                  <X className="size-3.5" />
                </button>
              </div>
              <pre className="max-h-48 overflow-auto rounded-lg bg-slate-950 p-2.5 font-mono text-[10px] text-cyan-200">
                {JSON.stringify(ingestedJson, null, 2)}
              </pre>
            </div>
          )}

          {loading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="size-6 animate-spin text-slate-500" />
            </div>
          ) : (
            businesses.map((biz) => (
              <BizCard
                key={biz.id}
                biz={biz}
                isActive={biz.id === activeBizId}
                onActivate={() => handleActivate(biz.id)}
                onTrigger={() => handleTrigger(biz.id)}
                activating={activatingId === biz.id}
                triggering={triggeringId === biz.id}
              />
            ))
          )}
        </div>

        {triggerResult && (
          <div className="border-t border-slate-800 px-5 py-3">
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3">
              <CheckCircle className="size-4 shrink-0 text-emerald-400" />
              <div>
                <p className="text-xs font-semibold text-emerald-300">Pipeline triggered!</p>
                <p className="text-[11px] text-emerald-400/70">{triggerResult} routed through 8 agents</p>
              </div>
              <button type="button" onClick={() => setTriggerResult(null)} className="ml-auto text-slate-500 hover:text-slate-300">
                <X className="size-3.5" />
              </button>
            </div>
          </div>
        )}

        <div className="border-t border-slate-800 px-5 py-3">
          <p className="flex items-center gap-1.5 text-[11px] text-slate-600">
            <ExternalLink className="size-3" />
            Connectors: Stripe · Shopify · Odoo · HubSpot · FedEx · AWS · Adyen · TaxJar
          </p>
        </div>
      </div>
    </div>
  );
};
