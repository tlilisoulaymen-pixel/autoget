import React, { useState } from 'react';
import { Download, FileSpreadsheet, FileText, History, X, Globe, ShieldCheck } from 'lucide-react';
import { apiFetch, downloadWithToken, fmtUsd } from '../api/client';

interface PageReportHistoryBarProps {
  moduleKey: string;
  pageTitle: string;
}

export const PageReportHistoryBar: React.FC<PageReportHistoryBarProps> = ({ moduleKey, pageTitle }) => {
  const [reportOpen, setReportOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [reportData, setReportData] = useState<any | null>(null);
  const [historyData, setHistoryData] = useState<any[]>([]);
  const [globalAudit, setGlobalAudit] = useState(false);
  const [loading, setLoading] = useState(false);

  const openReport = async () => {
    setReportOpen(true);
    setLoading(true);
    try {
      const res = await apiFetch(`/api/reports/${moduleKey}`);
      setReportData(res);
    } finally {
      setLoading(false);
    }
  };

  const openHistory = async (showGlobal = false) => {
    setHistoryOpen(true);
    setGlobalAudit(showGlobal);
    setLoading(true);
    try {
      const res = await apiFetch(`/api/history/${moduleKey}?include_global=${showGlobal}`);
      setHistoryData(res.entries || []);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={openReport}
          className="inline-flex h-9 items-center justify-center whitespace-nowrap rounded-[10px] gap-2 px-3.5 text-[13px] font-semibold bg-slate-900 hover:bg-[#171B21] text-slate-100 border border-slate-700 hover:border-slate-600 transition-colors"
        >
          <FileText className="size-4 text-slate-400" />
          <span>Report</span>
        </button>
        <button
          onClick={() => openHistory(false)}
          className="inline-flex h-9 items-center justify-center whitespace-nowrap rounded-[10px] gap-2 px-3.5 text-[13px] font-semibold bg-slate-900 hover:bg-[#171B21] text-slate-100 border border-slate-700 hover:border-slate-600 transition-colors"
        >
          <History className="size-4 text-slate-400" />
          <span>History</span>
        </button>
      </div>

      {/* REPORT MODAL */}
      {reportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="autoget-card rounded-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-cyan-400">
                  Context-Aware Intelligence Report • {moduleKey}
                </span>
                <h3 className="text-base font-bold text-white">{reportData?.title || `${pageTitle} Report`}</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => downloadWithToken(`/api/reports/${moduleKey}/pdf`, `AUTOGET_${moduleKey}_Report.pdf`)}
                  className="inline-flex h-8 items-center justify-center whitespace-nowrap rounded-[10px] gap-1 px-2.5 bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-xs font-medium text-cyan-200 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" /> PDF
                </button>
                <button
                  onClick={() => downloadWithToken(`/api/reports/${moduleKey}/csv`, `AUTOGET_${moduleKey}_Report.csv`)}
                  className="inline-flex h-8 items-center justify-center whitespace-nowrap rounded-[10px] gap-1 px-2.5 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-xs font-medium text-emerald-200 transition-colors"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" /> CSV
                </button>
                <button
                  onClick={() => setReportOpen(false)}
                  aria-label="Close" className="flex size-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {loading || !reportData ? (
              <div className="p-10 text-center text-xs font-mono text-slate-400">Building report…</div>
            ) : (
              <div className="flex-1 overflow-y-auto p-6 space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {reportData.kpis.map((k: any, idx: number) => (
                    <div key={idx} className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                      <div className="text-[10px] uppercase text-slate-400">{k.label}</div>
                      <div className="text-sm font-mono font-bold text-white mt-1">{k.value}</div>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                  <div className="text-xs font-semibold text-cyan-300 mb-2">Financial impact</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
                    <div>
                      <span className="text-slate-500 block">Total Cash</span>
                      <span className="text-white font-semibold">{fmtUsd(reportData.financial_impact.total_cash)}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Available</span>
                      <span className="text-cyan-300">{fmtUsd(reportData.financial_impact.available_cash)}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Net Profit</span>
                      <span className="text-emerald-400">{fmtUsd(reportData.financial_impact.net_profit)}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">+10d Projected Cash</span>
                      <span className="text-purple-300">{fmtUsd(reportData.financial_impact.projected_10d_cash)}</span>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-purple-500/25 bg-purple-500/5 p-4">
                  <div className="text-xs font-semibold text-purple-300 mb-2">Recommendations</div>
                  <ul className="space-y-1.5 text-xs text-slate-200">
                    {reportData.recommendations.map((rec: string, i: number) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="text-purple-400">•</span>
                        <span>{rec}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <div className="text-xs font-semibold text-slate-200 mb-2">Recent Module Agent Actions</div>
                  <div className="space-y-1.5">
                    {reportData.recent_agent_activities.map((act: any, i: number) => (
                      <div
                        key={i}
                        className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-950 border border-slate-800/80 text-xs"
                      >
                        <div>
                          <span className="font-mono text-cyan-300 mr-2">[Day {act.sim_day}] {act.actor}</span>
                          <span className="font-medium text-slate-100">{act.action}</span>
                          <p className="text-[11px] text-slate-400 mt-0.5">{act.reason}</p>
                        </div>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-emerald-300">
                          {act.outcome}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* HISTORY MODAL */}
      {historyOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="autoget-card rounded-2xl w-full max-w-5xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-800">
              <div>
                <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-wider text-purple-300">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Audit ledger</span>
                </div>
                <h3 className="text-base font-bold text-white">
                  {globalAudit ? 'Global Company Audit Log' : `${pageTitle} — State Transition History`}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => openHistory(!globalAudit)}
                  className="inline-flex h-8 items-center justify-center whitespace-nowrap rounded-[10px] gap-1.5 px-2.5 bg-slate-900 border border-slate-700 text-xs text-slate-200 hover:border-cyan-400/50 font-semibold transition-colors"
                >
                  <Globe className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{globalAudit ? 'Show Module Only' : 'Show Global Ledger'}</span>
                </button>
                <button
                  onClick={() => downloadWithToken('/api/ledger/jsonl', 'autoget_audit_ledger.jsonl')}
                  className="inline-flex h-8 items-center justify-center whitespace-nowrap rounded-[10px] gap-1 px-2.5 bg-purple-500/20 border border-purple-400/40 text-xs text-purple-200 font-semibold transition-colors"
                >
                  <Download className="w-3.5 h-3.5" /> JSONL
                </button>
                <button
                  onClick={() => setHistoryOpen(false)}
                  aria-label="Close" className="flex size-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-4">
              {loading ? (
                <div className="p-10 text-center text-xs font-mono text-slate-400">Loading audit history...</div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[10px] font-mono uppercase text-slate-400">
                      <th className="py-2 px-2">Day / Hash</th>
                      <th className="py-2 px-2">Actor</th>
                      <th className="py-2 px-2">Action & Entity</th>
                      <th className="py-2 px-2">Previous → New State</th>
                      <th className="py-2 px-2">Reason</th>
                      <th className="py-2 px-2">Outcome</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {historyData.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-900/50">
                        <td className="py-2.5 px-2 font-mono text-[11px] whitespace-nowrap">
                          <div className="text-cyan-300">Day {row.sim_day}</div>
                          <div className="text-[10px] text-slate-500">{row.entry_hash?.slice(0, 10)}…</div>
                        </td>
                        <td className="py-2.5 px-2 font-mono text-[11px] text-purple-300 whitespace-nowrap">
                          {row.actor}
                        </td>
                        <td className="py-2.5 px-2">
                          <div className="font-mono font-semibold text-slate-100">{row.action}</div>
                          {row.entity_id && <div className="text-[10px] font-mono text-slate-400">{row.entity_id}</div>}
                        </td>
                        <td className="py-2.5 px-2 font-mono text-[10px] text-slate-300">
                          <span className="text-slate-500">{row.previous_state}</span>
                          <span className="text-cyan-400 mx-1">→</span>
                          <span className="text-emerald-300">{row.new_state}</span>
                        </td>
                        <td className="py-2.5 px-2 text-slate-300 max-w-xs">{row.reason}</td>
                        <td className="py-2.5 px-2 font-mono text-[10px]">
                          <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-200">
                            {row.outcome}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
