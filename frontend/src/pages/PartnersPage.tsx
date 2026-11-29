import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  PauseCircle,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { apiFetch, fmtUsd } from '../api/client';
import { PageReportHistoryBar } from '../components/PageReportHistoryBar';
import { humanize } from '@/lib/utils';

interface PartnersPageProps {
  refreshTick: number;
  canManage: boolean;
  onRefreshShell: () => void;
}

export const PartnersPage: React.FC<PartnersPageProps> = ({ refreshTick, canManage, onRefreshShell }) => {
  const [partners, setPartners] = useState<any[]>([]);
  const [aiInsights, setAiInsights] = useState<any>(null);
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    name: '',
    partner_type: 'SUPPLIER',
    sector: 'Aerospace Machining',
    country: 'Germany',
    vat_id: 'DE309481200',
    contact_name: '',
    contact_email: '',
    verified_iban: 'DE89370400440532013099',
    reliability_score: 92,
  });

  const load = () => {
    const q = new URLSearchParams();
    if (typeFilter !== 'ALL') q.set('partner_type', typeFilter);
    if (statusFilter !== 'ALL') q.set('status', statusFilter);
    if (search.trim()) q.set('search', search.trim());
    apiFetch(`/api/partners?${q.toString()}`).then((res) => {
      setPartners(res.partners || []);
      setAiInsights(res.ai_insights || null);
    });
  };

  useEffect(() => {
    load();
  }, [refreshTick, typeFilter, statusFilter, search]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/partners', {
      method: 'POST',
      body: JSON.stringify(form),
    });
    setShowAdd(false);
    load();
    onRefreshShell();
  };

  const changeStatus = async (id: string, status: string) => {
    await apiFetch(`/api/partners/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    load();
    onRefreshShell();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[22px] font-semibold leading-tight text-white">Partners</h1>
          </div>
                  </div>
        <div className="flex items-center gap-2">
          {canManage && (
            <button
              onClick={() => setShowAdd(true)}
              className="inline-flex h-8 items-center justify-center whitespace-nowrap rounded-[10px] gap-1.5 px-3 text-xs bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold transition-colors"
            >
              <Plus className="w-3.5 h-3.5" /> Add Partner
            </button>
          )}
          <PageReportHistoryBar moduleKey="PARTNERS" pageTitle="Partner Ecosystem" />
        </div>
      </div>

      {/* AI Supplier & Partner Intelligence Banner */}
      {aiInsights && (
        <div className="autoget-card rounded-2xl p-4 border border-purple-500/30 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3 max-w-3xl">
            <div className="p-2 rounded-xl bg-purple-500/15 border border-purple-500/30">
              <Sparkles className="w-4 h-4 text-purple-300" />
            </div>
            <div>
              <div className="text-sm font-semibold text-white">Partner reliability</div>
              <p className="text-xs text-slate-300 mt-0.5">{aiInsights.recommendation_note}</p>
            </div>
          </div>
          {aiInsights.flagged_partners?.length > 0 && (
            <span className="text-xs font-mono px-3 py-1 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-300 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" />
              {aiInsights.flagged_partners.length} on watchlist
            </span>
          )}
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, sector or country"
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white focus:outline-none focus:border-cyan-400"
          />
        </div>
        {['ALL', 'CUSTOMER', 'SUPPLIER', 'STRATEGIC_PARTNER'].map((t) => (
          <button
            key={t}
            onClick={() => setTypeFilter(t)}
            className={`inline-flex h-8 items-center rounded-[10px] px-3 text-xs font-semibold border transition-colors ${
              typeFilter === t
                ? 'bg-[#22180F] text-slate-100 border-[#4A2D1C]'
                : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
            }`}
          >
            {t === 'ALL' ? 'All' : humanize(t)}
          </button>
        ))}
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200"
        >
          <option value="ALL">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="ARCHIVED">Archived</option>
        </select>
      </div>

      {/* Partner Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {partners.map((p) => (
          <div key={p.id} className="autoget-card autoget-card-hover rounded-2xl p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-cyan-300">
                      {humanize(p.partner_type)}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">
                      {p.country} • VAT {p.vat_id}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-white mt-1.5">{p.name}</h3>
                  <p className="text-xs text-slate-400">{p.sector}</p>
                </div>

                <div className="text-right">
                  <div
                    className={`text-sm font-mono font-bold ${
                      p.reliability_score >= 90
                        ? 'text-emerald-400'
                        : p.reliability_score >= 80
                        ? 'text-cyan-300'
                        : 'text-amber-400'
                    }`}
                  >
                    {p.reliability_score}% Rel.
                  </div>
                  <span
                    className={`inline-block mt-1 text-[10px] font-mono px-2 py-0.5 rounded ${
                      p.kyc_status === 'VERIFIED'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-red-500/15 text-red-300'
                    }`}
                  >
                    KYB: {p.kyc_status}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 mt-4 p-2.5 rounded-xl bg-slate-950/80 border border-slate-800/80 text-xs font-mono">
                <div>
                  <span className="text-[10px] text-slate-500 block">Volume</span>
                  <span className="text-slate-100 font-semibold">{fmtUsd(p.total_volume_usd, 0)}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block">Outstanding</span>
                  <span className="text-amber-300 font-semibold">{fmtUsd(p.outstanding_balance_usd, 0)}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block">On-Time</span>
                  <span className="text-emerald-300 font-semibold">{p.on_time_rate}%</span>
                </div>
              </div>

              <div className="mt-3 text-[11px] font-mono text-slate-400 space-y-0.5">
                <div>Contact: {p.contact_name} ({p.contact_email})</div>
                <div className="truncate">Verified IBAN: <span className="text-slate-200">{p.verified_iban}</span></div>
              </div>

              {p.risk_notes && (
                <div className="mt-2.5 p-2 rounded-lg bg-slate-900/80 border border-slate-800 text-[11px] text-slate-300">
                  {p.risk_notes}
                </div>
              )}
            </div>

            {canManage && (
              <div className="flex items-center justify-between mt-4 pt-3 border-t border-slate-800/80 text-xs">
                <span className="font-mono text-[10px] text-slate-400">Status: {p.status}</span>
                <div className="flex items-center gap-2">
                  {p.status !== 'ACTIVE' && (
                    <button
                      onClick={() => changeStatus(p.id, 'ACTIVE')}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                    >
                      <CheckCircle2 className="w-3 h-3" /> Activate
                    </button>
                  )}
                  {p.status === 'ACTIVE' && (
                    <button
                      onClick={() => changeStatus(p.id, 'SUSPENDED')}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/30"
                    >
                      <PauseCircle className="w-3 h-3" /> Suspend
                    </button>
                  )}
                  {p.status !== 'ARCHIVED' && (
                    <button
                      onClick={() => changeStatus(p.id, 'ARCHIVED')}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300"
                    >
                      <Archive className="w-3 h-3" /> Archive
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Add Partner Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="autoget-card rounded-2xl w-full max-w-lg p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-white">Add a partner</h3>
              <button onClick={() => setShowAdd(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-400 block mb-1">Company Name</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Type</label>
                  <select
                    value={form.partner_type}
                    onChange={(e) => setForm({ ...form, partner_type: e.target.value })}
                    className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-white"
                  >
                    <option value="SUPPLIER">SUPPLIER</option>
                    <option value="CUSTOMER">CUSTOMER</option>
                    <option value="STRATEGIC_PARTNER">STRATEGIC_PARTNER</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-400 block mb-1">Contact Name</label>
                  <input
                    required
                    value={form.contact_name}
                    onChange={(e) => setForm({ ...form, contact_name: e.target.value })}
                    className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Synthetic Email</label>
                  <input
                    required
                    value={form.contact_email}
                    onChange={(e) => setForm({ ...form, contact_email: e.target.value })}
                    placeholder="ops@company.sim"
                    className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-400 block mb-1">Country</label>
                  <input
                    value={form.country}
                    onChange={(e) => setForm({ ...form, country: e.target.value })}
                    className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">VAT ID</label>
                  <input
                    value={form.vat_id}
                    onChange={(e) => setForm({ ...form, vat_id: e.target.value })}
                    className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 font-mono text-white"
                  />
                </div>
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Verified IBAN</label>
                <input
                  required
                  value={form.verified_iban}
                  onChange={(e) => setForm({ ...form, verified_iban: e.target.value })}
                  className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 font-mono text-white"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold"
              >
                Save partner
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
