import React from 'react';
import { AlertTriangle, CheckCircle2, ShieldAlert, X } from 'lucide-react';
import { AlertItem } from '../types';
import { apiFetch } from '../api/client';

interface NotificationsDrawerProps {
  open: boolean;
  alerts: AlertItem[];
  canManage: boolean;
  onClose: () => void;
  onRefresh: () => void;
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  open,
  alerts,
  canManage,
  onClose,
  onRefresh,
}) => {
  if (!open) return null;

  const updateStatus = async (id: string, resolution_status: 'ACKNOWLEDGED' | 'RESOLVED') => {
    await apiFetch(`/api/alerts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ resolution_status }),
    });
    onRefresh();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs">
      <div className="w-full max-w-lg h-full bg-[#0D0F13] border-l border-slate-800 flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div>
            <h2 className="text-sm font-semibold text-white">Alerts</h2>
            <p className="text-xs text-slate-400">Finance, operations and factory risks</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {alerts.map((al) => {
            const sevStyles =
              al.severity === 'RED'
                ? 'border-red-500/40 bg-red-500/10'
                : al.severity === 'AMBER'
                ? 'border-amber-500/40 bg-amber-500/10'
                : 'border-emerald-500/35 bg-emerald-500/10';

            return (
              <div key={al.id} className={`rounded-xl border p-4 space-y-2 ${sevStyles}`}>
                <div className="flex items-center justify-between text-[10px] font-mono">
                  <span className="flex items-center gap-1.5 font-bold">
                    {al.severity === 'RED' ? (
                      <ShieldAlert className="w-3.5 h-3.5 text-red-400" />
                    ) : al.severity === 'AMBER' ? (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    )}
                    {al.severity} • {al.alert_code} • Day {al.sim_day}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-950/80 text-slate-300">
                    {al.detecting_agent_id} • {al.resolution_status}
                  </span>
                </div>

                <h3 className="text-sm font-semibold text-white">{al.title}</h3>

                <div className="text-[11px] text-slate-200 space-y-1">
                  <div>
                    <span className="text-slate-400 font-semibold">Evidence: </span>
                    {al.evidence}
                  </div>
                  <div>
                    <span className="text-slate-400 font-semibold">Predicted Consequences: </span>
                    {al.predicted_consequences}
                  </div>
                  <div>
                    <span className="text-cyan-300 font-semibold">Recommended Action: </span>
                    {al.recommended_action}
                  </div>
                </div>

                {canManage && al.resolution_status !== 'RESOLVED' && (
                  <div className="flex items-center gap-2 pt-2">
                    {al.resolution_status === 'OPEN' && (
                      <button
                        onClick={() => updateStatus(al.id, 'ACKNOWLEDGED')}
                        className="inline-flex h-8 items-center justify-center whitespace-nowrap rounded-[10px] px-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-slate-200 gap-1.5 font-semibold transition-colors"
                      >
                        Acknowledge
                      </button>
                    )}
                    <button
                      onClick={() => updateStatus(al.id, 'RESOLVED')}
                      className="inline-flex h-8 items-center justify-center whitespace-nowrap rounded-[10px] px-2.5 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-[11px] text-emerald-200 gap-1.5 font-semibold transition-colors"
                    >
                      Mark Resolved
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
