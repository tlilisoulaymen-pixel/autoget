import React, { useEffect, useState } from 'react';
import { Send, ShieldCheck } from 'lucide-react';
import { apiFetch, fmtUsd } from '../api/client';
import { PageReportHistoryBar } from '../components/PageReportHistoryBar';

interface PaymentsPageProps {
  refreshTick: number;
  canManage: boolean;
  onRefreshShell: () => void;
}

export const PaymentsPage: React.FC<PaymentsPageProps> = ({
  refreshTick,
  canManage,
  onRefreshShell,
}) => {
  const [data, setData] = useState<any | null>(null);
  const [tab, setTab] = useState<'LEDGER' | 'INVOICES' | 'TAXGUARD' | 'FRAUD_TEST'>('LEDGER');
  const [testForm, setTestForm] = useState({
    partner_id: 'PTN-SUP-02',
    invoice_number: 'SUP-2026-910',
    amount_usd: 7400,
    submitted_iban: 'CY990020012800000099998888',
  });
  const [msg, setMsg] = useState<string>('');

  const load = () => {
    apiFetch('/api/payments').then(setData);
  };

  useEffect(() => {
    load();
  }, [refreshTick]);

  const settle = async (invId: string) => {
    setMsg('');
    const res = await apiFetch(`/api/payments/invoices/${invId}/settle`, { method: 'POST' });
    setMsg(`Invoice action completed: ${res.outcome || res.status}`);
    load();
    onRefreshShell();
  };

  const runPayableTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    const res = await apiFetch('/api/payments/test-payable', {
      method: 'POST',
      body: JSON.stringify(testForm),
    });
    setMsg(
      `Verification Verdict: ${res.status}` +
        (res.saved_usd ? ` — Protected ${fmtUsd(res.saved_usd)}!` : '')
    );
    load();
    onRefreshShell();
  };

  if (!data) {
    return <div className="p-8 text-xs font-mono text-slate-400">Loading auditable treasury & TaxGuard ledger...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-cyan-400">
            Simulated Treasury, TaxGuard (TAX-001) & Zero-Trust Payment Verification
          </span>
          <h1 className="text-xl font-extrabold text-white mt-0.5">
            Payments, Invoices, VAT Handbook & Auditable Ledger
          </h1>
        </div>
        <PageReportHistoryBar moduleKey="PAYMENTS" pageTitle="Payments & TaxGuard Ledger" />
      </div>

      {msg && (
        <div className="p-3 rounded-xl border border-cyan-400/40 bg-cyan-500/10 text-xs font-mono text-cyan-200">
          {msg}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {[
          { k: 'LEDGER', label: `Transaction Ledger (${data.transactions.length})` },
          { k: 'INVOICES', label: `Invoices & Fraud Blocks (${data.invoices.length})` },
          { k: 'TAXGUARD', label: 'TaxGuard (TAX-001) & Statements' },
          { k: 'FRAUD_TEST', label: 'Live Invoice Verification Sandbox' },
        ].map((t) => (
          <button
            key={t.k}
            onClick={() => setTab(t.k as any)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition ${
              tab === t.k
                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40'
                : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'LEDGER' && (
        <div className="autoget-card rounded-2xl overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-[10px] font-mono uppercase text-slate-400">
                <th className="p-3">TX Code / Day</th>
                <th className="p-3">Type & Counterparty</th>
                <th className="p-3">Amount</th>
                <th className="p-3">Cash Delta</th>
                <th className="p-3">Balance After</th>
                <th className="p-3">Authorized By</th>
                <th className="p-3">Status & Provenance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {data.transactions.map((tx: any) => (
                <tr key={tx.id} className="hover:bg-slate-900/50">
                  <td className="p-3 font-mono whitespace-nowrap">
                    <div className="font-bold text-slate-100">{tx.tx_code}</div>
                    <div className="text-[10px] text-slate-500">Day {tx.sim_day}</div>
                  </td>
                  <td className="p-3">
                    <div className="font-semibold text-white">{tx.tx_type}</div>
                    <div className="text-[11px] text-slate-400">
                      {tx.partner_name || tx.category} — {tx.description}
                    </div>
                  </td>
                  <td className="p-3 font-mono text-slate-200">{fmtUsd(tx.amount_usd)}</td>
                  <td
                    className={`p-3 font-mono font-bold ${
                      tx.cash_delta_usd > 0
                        ? 'text-emerald-400'
                        : tx.cash_delta_usd < 0
                        ? 'text-amber-300'
                        : 'text-slate-400'
                    }`}
                  >
                    {tx.cash_delta_usd >= 0 ? '+' : ''}
                    {fmtUsd(tx.cash_delta_usd)}
                  </td>
                  <td className="p-3 font-mono text-cyan-300 font-semibold">{fmtUsd(tx.balance_after_usd)}</td>
                  <td className="p-3 font-mono text-purple-300">{tx.authorized_by}</td>
                  <td className="p-3 font-mono text-[10px]">
                    <span
                      className={`px-2 py-0.5 rounded ${
                        tx.status === 'COMPLETED'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-red-500/20 text-red-300 font-bold'
                      }`}
                    >
                      {tx.status}
                    </span>
                    <div className="text-slate-500 mt-0.5">sha:{tx.provenance_hash?.slice(0, 10)}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'INVOICES' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.invoices.map((inv: any) => (
            <div
              key={inv.id}
              className={`autoget-card rounded-2xl p-4 border ${
                inv.status === 'BLOCKED_FRAUD' || inv.status === 'BLOCKED_TAX'
                  ? 'border-red-500/45 bg-red-500/5'
                  : 'border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="font-bold text-cyan-300">
                  {inv.invoice_number} • {inv.direction}
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    inv.status === 'PAID'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : inv.status.startsWith('BLOCKED')
                      ? 'bg-red-500/20 text-red-300'
                      : 'bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {inv.status}
                </span>
              </div>
              <div className="text-sm font-bold text-white mt-1.5">{inv.partner_name}</div>
              <div className="text-xs font-mono text-slate-300 mt-1">
                Subtotal {fmtUsd(inv.subtotal_usd)} + VAT ({inv.vat_rate_pct}%) {fmtUsd(inv.vat_amount_usd)} ={' '}
                <strong className="text-white">{fmtUsd(inv.total_usd)}</strong>
              </div>
              <div className="text-[10px] font-mono text-teal-300 mt-1">
                Tax Category: {inv.tax_category || 'DOMESTIC_STANDARD'} (Checked by {inv.tax_checked_by || 'TAX-001'})
              </div>
              <div className="text-[11px] font-mono text-slate-400 mt-1 truncate">
                IBAN: {inv.submitted_iban}{' '}
                {inv.verified_iban_match ? (
                  <span className="text-emerald-400">✓ KYB Match</span>
                ) : (
                  <span className="text-red-400 font-bold">✕ MISMATCH</span>
                )}
              </div>
              {inv.notes && <div className="text-[11px] text-slate-300 mt-2">{inv.notes}</div>}

              {canManage && inv.status === 'ISSUED' && (
                <button
                  onClick={() => settle(inv.id)}
                  className="mt-3 px-3 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-xs font-semibold text-cyan-200"
                >
                  {inv.direction === 'RECEIVABLE' ? 'Record Incoming Wire Settlement' : 'Verify & Settle Payable'}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'TAXGUARD' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="autoget-card rounded-2xl p-5">
              <h3 className="text-sm font-bold text-white mb-3">
                Simulated Income Statement & Balance Sheet (FINANCE-001)
              </h3>
              <div className="grid grid-cols-2 gap-2.5 text-xs font-mono">
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-slate-400 block">Total Assets</span>
                  <span className="text-cyan-300 font-bold">
                    {fmtUsd(data.statements?.balance_sheet?.total_assets_usd)}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-slate-400 block">Owner Equity</span>
                  <span className="text-emerald-300 font-bold">
                    {fmtUsd(data.statements?.balance_sheet?.owners_equity_usd)}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-slate-400 block">Settled Revenue</span>
                  <span className="text-white">{fmtUsd(data.statements?.income_statement?.revenue_usd)}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                  <span className="text-slate-400 block">Net Profit</span>
                  <span className="text-emerald-400 font-bold">
                    {fmtUsd(data.statements?.income_statement?.net_profit_usd)}
                  </span>
                </div>
              </div>
            </div>

            <div className="autoget-card rounded-2xl p-5">
              <h3 className="text-sm font-bold text-teal-300 flex items-center gap-2 mb-3">
                <ShieldCheck className="w-4 h-4" /> Official Simulation Tax Handbook (TAX-001)
              </h3>
              <div className="space-y-2 text-xs">
                {Object.entries(data.tax_handbook || {}).map(([cat, meta]: [string, any]) => (
                  <div key={cat} className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                    <div className="flex justify-between font-mono text-[10px] text-teal-300 font-bold">
                      <span>{cat} ({meta.rule_ref})</span>
                      <span>VAT: {meta.vat_rate_pct}%</span>
                    </div>
                    <p className="text-[11px] text-slate-300 mt-0.5">{meta.description}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="autoget-card rounded-2xl p-5">
            <h3 className="text-sm font-bold text-white mb-2.5">
              TaxGuard Compliance Audit Log ({(data.tax_records || []).length})
            </h3>
            <div className="space-y-2">
              {(data.tax_records || []).map((tr: any) => (
                <div key={tr.id} className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 text-xs flex flex-wrap justify-between gap-2">
                  <div>
                    <span className="font-mono text-teal-300 font-bold mr-2">
                      {tr.record_code} • {tr.handbook_rule_ref}
                    </span>
                    <span className="text-white font-medium">{tr.tax_category}</span>
                    <span className="font-mono text-slate-400 ml-2">
                      Expected {tr.expected_vat_rate_pct}% (${tr.expected_vat_usd}) vs Reported {tr.applied_vat_rate_pct}% (${tr.reported_vat_usd})
                    </span>
                  </div>
                  <span
                    className={`font-mono text-[10px] px-2 py-0.5 rounded font-bold ${
                      tr.compliance_status === 'COMPLIANT'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-red-500/20 text-red-300'
                    }`}
                  >
                    {tr.compliance_status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'FRAUD_TEST' && (
        <div className="autoget-card rounded-2xl p-6 max-w-2xl space-y-4">
          <div>
            <h3 className="text-sm font-bold text-white">
              Test FINANCE-001 & SECURITY-001 Payment Verification Live
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Submit a supplier payable with a mismatched IBAN, a duplicate invoice number (e.g., SUP-2026-881), or an amount above $12,000 to verify real governance enforcement.
            </p>
          </div>
          <form onSubmit={runPayableTest} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-400 mb-1">Supplier</label>
                <select
                  value={testForm.partner_id}
                  onChange={(e) => setTestForm({ ...testForm, partner_id: e.target.value })}
                  className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-white"
                >
                  {(data.suppliers || []).map((s: any) => (
                    <option key={s.id} value={s.id}>
                      {s.name} (KYB: {s.verified_iban.slice(0, 8)}…)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Invoice Number</label>
                <input
                  value={testForm.invoice_number}
                  onChange={(e) => setTestForm({ ...testForm, invoice_number: e.target.value })}
                  className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 font-mono text-white"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-400 mb-1">Amount (USD)</label>
                <input
                  type="number"
                  value={testForm.amount_usd}
                  onChange={(e) => setTestForm({ ...testForm, amount_usd: Number(e.target.value) })}
                  className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Submitted Beneficiary IBAN</label>
                <input
                  value={testForm.submitted_iban}
                  onChange={(e) => setTestForm({ ...testForm, submitted_iban: e.target.value })}
                  className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 font-mono text-white"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={!canManage}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-bold text-xs flex items-center gap-2"
            >
              <Send className="w-3.5 h-3.5" /> Submit Invoice Through Governance Rail
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
