import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Package, ShoppingCart, Sparkles } from 'lucide-react';
import { apiFetch, fmtUsd } from '../api/client';
import { PageReportHistoryBar } from '../components/PageReportHistoryBar';
import { humanize } from '@/lib/utils';

interface InventoryPageProps {
  refreshTick: number;
  canManage: boolean;
  onRefreshShell: () => void;
}

export const InventoryPage: React.FC<InventoryPageProps> = ({
  refreshTick,
  canManage,
  onRefreshShell,
}) => {
  const [resources, setResources] = useState<any[]>([]);
  const [valuation, setValuation] = useState<number>(0);
  const [recommendations, setRecommendations] = useState<any[]>([]);
  const [qtyMap, setQtyMap] = useState<Record<string, number>>({});
  const [banner, setBanner] = useState<string>('');

  const load = () => {
    apiFetch('/api/resources').then((res) => {
      setResources(res.resources || []);
      setValuation(res.total_valuation_usd || 0);
      setRecommendations(res.procurement_recommendations || []);
    });
  };

  useEffect(() => {
    load();
  }, [refreshTick]);

  const procure = async (resId: string, qty: number) => {
    setBanner('');
    const out = await apiFetch(`/api/resources/${resId}/procure`, {
      method: 'POST',
      body: JSON.stringify({ quantity: qty }),
    });
    const st = out.procurement?.status;
    if (st === 'PAID') {
      setBanner(`Reordered ${qty} units (within the $12,000 limit).`);
    } else if (st === 'ESCALATED_TO_OWNER') {
      setBanner(
        `Order exceeded $12,000 autonomous authority! Escalated to Owner Board Queue (${out.procurement?.approval?.request_code}).`
      );
    }
    load();
    onRefreshShell();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[22px] font-semibold leading-tight text-white">Inventory</h1>
          </div>
                  </div>
        <PageReportHistoryBar moduleKey="INVENTORY" pageTitle="What I Have (Inventory & Assets)" />
      </div>

      {banner && (
        <div className="p-3 rounded-xl border border-cyan-400/40 bg-cyan-500/10 text-xs font-mono text-cyan-200">
          {banner}
        </div>
      )}

      {/* AI Procurement Recommendations */}
      {recommendations.length > 0 && (
        <div className="autoget-card rounded-2xl p-5 border border-amber-500/35 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-amber-200 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" /> Reorder suggestions
            </h2>
            <span className="text-[10px] font-mono text-slate-400">
              Agents can spend up to $12,000 without you
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {recommendations.map((rec) => (
              <div
                key={rec.resource_id}
                className="p-3.5 rounded-xl bg-slate-950/90 border border-slate-800 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-semibold text-white">
                    {rec.name} <span className="font-mono text-cyan-300">({rec.sku})</span>
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                    Free: {rec.free_qty} (Min {rec.min_threshold}) • Suggested +{rec.suggested_qty} ({fmtUsd(rec.estimated_cost_usd)})
                  </div>
                </div>
                {canManage && (
                  <button
                    onClick={() => procure(rec.resource_id, rec.suggested_qty)}
                    className="inline-flex h-8 items-center justify-center whitespace-nowrap rounded-[10px] gap-1.5 px-3 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors"
                  >
                    <ShoppingCart className="w-3.5 h-3.5" />
                    <span>Auto-Procure</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Inventory Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {resources.map((r) => {
          const freeQty = Number(r.quantity) - Number(r.reserved_qty);
          const low = freeQty < Number(r.min_threshold);
          const customQty = qtyMap[r.id] ?? 10;
          const customCost = customQty * Number(r.unit_cost_usd);

          return (
            <div key={r.id} className="autoget-card rounded-2xl p-5 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between text-[10px] font-mono">
                  <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-cyan-300">
                    {humanize(r.category)} · {r.zone_id}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded font-bold ${
                      low ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    {low ? 'LOW STOCK' : r.status}
                  </span>
                </div>

                <h3 className="text-sm font-semibold text-white mt-2">{r.name}</h3>
                <div className="text-[11px] font-mono text-slate-400">{r.sku}</div>

                <div className="grid grid-cols-3 gap-2 mt-3 p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs font-mono">
                  <div>
                    <span className="text-[10px] text-slate-500 block">On Hand</span>
                    <span className="text-white font-bold">
                      {r.quantity} {r.unit}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">Reserved</span>
                    <span className="text-amber-300">{r.reserved_qty}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">Unit Cost</span>
                    <span className="text-cyan-300">{fmtUsd(r.unit_cost_usd, 0)}</span>
                  </div>
                </div>

                <div className="mt-3">
                  <div className="flex justify-between text-[11px] font-mono text-slate-400 mb-1">
                    <span>Utilization</span>
                    <span>{r.utilization_pct}%</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-cyan-400 to-purple-500"
                      style={{ width: `${Math.min(100, r.utilization_pct)}%` }}
                    />
                  </div>
                </div>
              </div>

              {canManage && r.category === 'MATERIAL' && (
                <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={customQty}
                    onChange={(e) => setQtyMap({ ...qtyMap, [r.id]: Number(e.target.value) })}
                    className="w-20 rounded-lg bg-slate-900 border border-slate-700 px-2 py-1 text-xs font-mono text-white"
                  />
                  <button
                    onClick={() => procure(r.id, customQty)}
                    className="inline-flex h-8 items-center justify-center whitespace-nowrap rounded-[10px] flex-1 px-2.5 bg-slate-900 hover:bg-cyan-500/20 border border-slate-700 hover:border-cyan-400/50 text-[11px] font-mono text-cyan-200 gap-1.5 font-semibold transition-colors"
                  >
                    Order ({fmtUsd(customCost, 0)})
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
