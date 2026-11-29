import React, { useEffect, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  Cpu,
  Flame,
  Lock,
  PowerOff,
  Radio,
  ShieldAlert,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import { apiFetch, fmtUsd } from '../api/client';
import { PageReportHistoryBar } from '../components/PageReportHistoryBar';

interface IoTCommandPageProps {
  refreshTick: number;
  canManage: boolean;
  onRefreshShell: () => void;
}

export const IoTCommandPage: React.FC<IoTCommandPageProps> = ({
  refreshTick,
  canManage,
  onRefreshShell,
}) => {
  const [data, setData] = useState<any | null>(null);
  const [selectedCmd, setSelectedCmd] = useState('ISOLATE_DEVICE');
  const [selectedDev, setSelectedDev] = useState('DEV-MIL-01');
  const [selectedZone, setSelectedZone] = useState('ZONE_B');
  const [banner, setBanner] = useState('');

  const load = () => {
    apiFetch('/api/iot').then(setData);
  };

  useEffect(() => {
    load();
  }, [refreshTick]);

  const decideApproval = async (approvalId: string, decision: 'APPROVED' | 'REJECTED') => {
    setBanner('');
    const res = await apiFetch(`/api/governance/approvals/${approvalId}/decide`, {
      method: 'POST',
      body: JSON.stringify({
        decision,
        comment:
          decision === 'APPROVED'
            ? 'Authorized via AI + IoT Command Center by Human Owner.'
            : 'Cancelled actuator command.',
      }),
    });
    if (res.iot_execution) {
      setBanner(
        `${res.iot_execution.execution_code}: ${res.iot_execution.execution_result} | ${res.iot_execution.verification_result}`
      );
    } else {
      setBanner(`Owner decision recorded: ${decision}`);
    }
    load();
    onRefreshShell();
  };

  const stageCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch('/api/iot/propose-command', {
      method: 'POST',
      body: JSON.stringify({
        command: selectedCmd,
        target_device_id: selectedDev,
        target_zone_id: selectedZone,
        reason: `Requested ${selectedCmd} from OT Command Console (Human-in-the-Loop gated).`,
      }),
    });
    setBanner(
      `Queued ${res.approval?.request_code} for explicit Owner authorization (Human-in-the-Loop enforced).`
    );
    load();
    onRefreshShell();
  };

  const simulateAttack = async () => {
    const res = await apiFetch('/api/iot/simulate-intrusion', { method: 'POST' });
    setBanner(
      `Rogue Modbus intrusion detected in ${res.zone_id}! SENTINEL-05 staged ${res.approval?.request_code || 'isolation'}.`
    );
    load();
    onRefreshShell();
  };

  if (!data) {
    return <div className="p-8 text-xs font-mono text-slate-400">Connecting to synthetic industrial fieldbus...</div>;
  }

  const pendingIoT = (data.iot_approvals || []).filter((a: any) => a.status === 'PENDING');

  return (
    <div className="space-y-6">
      {/* Header + HUMAN-IN-THE-LOOP ACTIVE Indicator */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-cyan-400">
              System 2 — Synthetic Industrial OT & Cyber-Physical Command
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/50 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              HUMAN-IN-THE-LOOP ACTIVE
            </span>
          </div>
          <h1 className="text-xl font-extrabold text-white mt-1">AI + IoT Command & Actuator Execution</h1>
        </div>
        <div className="flex items-center gap-2">
          {canManage && (
            <button
              onClick={simulateAttack}
              className="px-3 py-1.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-xs font-semibold text-red-200"
            >
              Simulate Rogue Modbus Attack
            </button>
          )}
          <PageReportHistoryBar moduleKey="IOT" pageTitle="AI + IoT Command" />
        </div>
      </div>

      {banner && (
        <div className="p-3.5 rounded-xl border border-emerald-400/40 bg-emerald-500/10 text-xs font-mono text-emerald-200">
          {banner}
        </div>
      )}

      {/* Active Incident Authorization Cards */}
      {pendingIoT.length > 0 && (
        <div className="space-y-3">
          {pendingIoT.map((ap: any) => (
            <div
              key={ap.id}
              className="rounded-2xl border-2 border-red-500/55 bg-gradient-to-r from-red-950/45 via-[#120b18] to-slate-950 p-5 space-y-4 shadow-[0_0_35px_rgba(239,68,68,0.18)]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-red-400 animate-pulse" />
                  <span className="text-xs font-mono font-bold text-red-300">
                    INCIDENT {ap.request_code} • {ap.risk_level} RISK • DETECTED BY {ap.requesting_agent_id}
                  </span>
                </div>
                <span className="text-xs font-mono text-amber-300">
                  Protected Contract Value: {fmtUsd(ap.financial_impact_usd)}
                </span>
              </div>

              <div>
                <h2 className="text-base font-extrabold text-white">
                  Proposed Command: <span className="text-cyan-300 font-mono">{ap.proposed_action}</span>
                </h2>
                <p className="text-xs text-slate-300 mt-1">{ap.reason}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800">
                  <div className="font-mono text-[10px] uppercase text-red-300 mb-1.5">Forensic OT Evidence</div>
                  <ul className="space-y-1 text-slate-300">
                    {(ap.evidence || []).map((ev: string, i: number) => (
                      <li key={i}>• {ev}</li>
                    ))}
                  </ul>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 flex flex-col justify-between">
                  <div>
                    <div className="font-mono text-[10px] uppercase text-cyan-300 mb-1">
                      Agent Recommendation & Expected Impact
                    </div>
                    <p className="text-slate-200">{ap.recommended_decision}</p>
                  </div>
                  {canManage ? (
                    <div className="flex items-center gap-3 mt-4">
                      <button
                        onClick={() => decideApproval(ap.id, 'APPROVED')}
                        className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs transition"
                      >
                        Authorize Action
                      </button>
                      <button
                        onClick={() => decideApproval(ap.id, 'REJECTED')}
                        className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs transition"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="text-[11px] font-mono text-amber-300 mt-3">
                      Observer Role: Owner authorization required to execute OT actuator.
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Device Inventory + Actuator Staging Console */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 autoget-card rounded-2xl p-5">
          <h3 className="text-sm font-bold text-white mb-3 flex items-center gap-2">
            <Radio className="w-4 h-4 text-cyan-400" /> Industrial Fieldbus & Sensor Inventory (Synthetic OT)
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(data.devices || []).map((dev: any) => (
              <div
                key={dev.id}
                className={`p-3.5 rounded-xl border text-xs ${
                  dev.status === 'COMPROMISED'
                    ? 'border-red-500/50 bg-red-500/10'
                    : dev.status === 'ISOLATED' || dev.status === 'SHUTDOWN'
                    ? 'border-amber-500/40 bg-amber-500/10'
                    : 'border-slate-800 bg-slate-900/70'
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[10px]">
                  <span className="font-bold text-cyan-300">
                    {dev.device_code} • {dev.zone_id}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded font-bold ${
                      dev.status === 'ONLINE'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : dev.status === 'COMPROMISED'
                        ? 'bg-red-500/25 text-red-300'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {dev.status}
                  </span>
                </div>
                <div className="font-bold text-white mt-1">{dev.name}</div>
                <div className="font-mono text-[10px] text-slate-400 mt-0.5">
                  IP {dev.ip_address} • {dev.protocol} • {dev.is_registered ? 'Asset Verified' : 'UNREGISTERED ROGUE'}
                </div>

                <div className="mt-2 p-2 rounded-lg bg-slate-950 border border-slate-800/80 font-mono text-[10px] text-slate-300">
                  {Object.entries(dev.telemetry || {}).map(([k, v]) => (
                    <span key={k} className="mr-3 inline-block">
                      <span className="text-slate-500">{k}:</span> {String(v)}
                    </span>
                  ))}
                </div>

                <div className="flex items-center justify-between mt-2 text-[10px] font-mono">
                  <span className={dev.failed_auth_attempts > 0 ? 'text-red-400 font-bold' : 'text-slate-400'}>
                    Failed Auths: {dev.failed_auth_attempts}
                  </span>
                  <span className="text-purple-300">Anomaly: {(dev.anomaly_score * 100).toFixed(0)}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Sensitive Actuator Command Console */}
        <div className="lg:col-span-4 autoget-card rounded-2xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-white">Sensitive OT Actuator Console</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              All physical safety actuators stage an auditable Human-in-the-Loop request before execution.
            </p>
          </div>

          <form onSubmit={stageCommand} className="space-y-3 text-xs">
            <div>
              <label className="text-slate-400 block mb-1">Safety Actuator Command</label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { cmd: 'ISOLATE_DEVICE', label: 'Isolate Device', icon: WifiOff },
                  { cmd: 'EMERGENCY_SHUTDOWN', label: 'Emergency Stop', icon: PowerOff },
                  { cmd: 'FIRE_SUPPRESSION', label: 'Fire Suppression', icon: Flame },
                  { cmd: 'PERIMETER_LOCK', label: 'Perimeter Lock', icon: Lock },
                ].map(({ cmd, label, icon: Icon }) => (
                  <button
                    type="button"
                    key={cmd}
                    onClick={() => setSelectedCmd(cmd)}
                    className={`p-2.5 rounded-xl border text-left flex items-center gap-2 transition ${
                      selectedCmd === cmd
                        ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200 font-bold'
                        : 'border-slate-800 bg-slate-900 text-slate-400'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="text-[11px]">{label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-slate-400 block mb-1">Target Device</label>
              <select
                value={selectedDev}
                onChange={(e) => setSelectedDev(e.target.value)}
                className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-white font-mono"
              >
                {(data.devices || []).map((d: any) => (
                  <option key={d.id} value={d.id}>
                    {d.device_code} ({d.zone_id})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-slate-400 block mb-1">Target Factory Sector</label>
              <select
                value={selectedZone}
                onChange={(e) => setSelectedZone(e.target.value)}
                className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-white font-mono"
              >
                {(data.zones || []).map((z: any) => (
                  <option key={z.id} value={z.id}>
                    {z.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={!canManage}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-bold text-xs"
            >
              Stage Command for Owner Authorization
            </button>
          </form>
        </div>
      </div>

      {/* Post-Action Execution & Verification History */}
      <div className="autoget-card rounded-2xl p-5">
        <h3 className="text-sm font-bold text-white mb-3">
          Actuator Execution & Post-Action Verification Ledger
        </h3>
        {(data.execution_history || []).length === 0 ? (
          <p className="text-xs text-slate-400">
            No actuator commands executed yet. Click "Authorize Action" on incident ESC-08-IOT07 above to execute and verify live!
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[10px] font-mono uppercase text-slate-400">
                  <th className="p-2.5">Code / Timestamp</th>
                  <th className="p-2.5">Command & Target</th>
                  <th className="p-2.5">Authorized By</th>
                  <th className="p-2.5">Execution Result</th>
                  <th className="p-2.5">Post-Action Verification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {data.execution_history.map((ex: any) => (
                  <tr key={ex.id}>
                    <td className="p-2.5 font-mono">
                      <div className="text-cyan-300 font-bold">{ex.execution_code}</div>
                      <div className="text-[10px] text-slate-500">{ex.created_at}</div>
                    </td>
                    <td className="p-2.5 font-mono text-white">
                      {ex.command} → {ex.target_device_id} ({ex.target_zone_id})
                    </td>
                    <td className="p-2.5 font-mono text-emerald-300">{ex.authorized_by_user}</td>
                    <td className="p-2.5 text-slate-300">{ex.execution_result}</td>
                    <td className="p-2.5 text-emerald-300 font-medium">{ex.verification_result}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
