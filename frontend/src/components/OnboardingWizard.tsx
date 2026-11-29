import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckSquare,
  ChevronLeft,
  Factory,
  Package,
  ShoppingCart,
  Sparkles,
  Users,
  Zap,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { cn } from '@/lib/utils';
import { KycVerificationResult, TunisianKycStep } from './TunisianKycStep';

interface OnboardingWizardProps {
  onComplete: (res?: { user?: any; profile?: any; active_business_id?: string }) => void;
  onOpenLinkBusiness: () => void;
}

const BIZ_TYPES = [
  { key: 'ECOMMERCE_D2C', label: 'E-Commerce / D2C', icon: ShoppingCart, color: 'text-cyan-400 border-cyan-500/40 bg-cyan-500/10' },
  { key: 'SAAS_AGENCY', label: 'SaaS / Agency', icon: Zap, color: 'text-violet-400 border-violet-500/40 bg-violet-500/10' },
  { key: 'B2B_MANUFACTURING', label: 'Manufacturing', icon: Factory, color: 'text-amber-400 border-amber-500/40 bg-amber-500/10' },
  { key: 'WHOLESALE_DIST', label: 'Wholesale / Dist.', icon: Package, color: 'text-emerald-400 border-emerald-500/40 bg-emerald-500/10' },
];

const TEAM_SIZES = ['1-10', '11-50', '51-200', '200+'];

const CHANNELS = [
  { key: 'STRIPE', label: 'Stripe Payments' },
  { key: 'SHOPIFY', label: 'Shopify Store' },
  { key: 'HUBSPOT', label: 'HubSpot CRM' },
  { key: 'ODOO', label: 'Odoo ERP' },
  { key: 'ORDER_FORM', label: 'Manual Orders' },
  { key: 'API_WEBHOOK', label: 'API / Webhooks' },
];

const GOALS = [
  { key: 'AUTONOMOUS_ORDERS', label: 'Automate order processing' },
  { key: 'GROWTH_ANALYTICS', label: 'Growth & revenue analytics' },
  { key: 'TAX_COMPLIANCE', label: 'VAT / tax compliance' },
  { key: 'INVENTORY_MGMT', label: 'Inventory management' },
  { key: 'PARTNER_KYC', label: 'Partner KYC & payments' },
];

const TOTAL_STEPS = 5;

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({ onComplete, onOpenLinkBusiness }) => {
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [kycResult, setKycResult] = useState<KycVerificationResult | null>(null);
  const [form, setForm] = useState({
    full_name: '',
    role_title: '',
    business_name: '',
    business_type: '',
    team_size: '1-10',
    monthly_revenue_target_usd: 50000,
    primary_channels: [] as string[],
    goals: [] as string[],
  });

  const toggleArr = (arr: string[], key: string) =>
    arr.includes(key) ? arr.filter((k) => k !== key) : [...arr, key];

  const canNext = () => {
    if (step === 1) return form.full_name.trim().length >= 2;
    if (step === 2) return kycResult !== null;
    if (step === 3) return form.business_name.trim().length >= 2 && form.business_type !== '';
    if (step === 4) return true;
    if (step === 5) return form.goals.length > 0;
    return true;
  };

  const handleNext = async (openLinkAfter = false) => {
    if (step < TOTAL_STEPS) { setStep((s) => s + 1); return; }
    // Final step — save + complete
    setSaving(true);
    try {
      const res = await apiFetch('/api/app/profile', {
        method: 'PATCH',
        body: JSON.stringify({ ...form, onboarding_completed: true }),
      });
      onComplete(res);
      if (openLinkAfter) onOpenLinkBusiness();
    } catch (e) {
      console.error(e);
      setSaving(false);
    }
  };

  const progress = ((step - 1) / (TOTAL_STEPS - 1)) * 100;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0D10]/90 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-700 bg-[#111318] shadow-2xl">
        {/* Top accent */}
        <div className="h-0.5 w-full bg-gradient-to-r from-cyan-500 via-violet-500 to-emerald-500" />

        {/* Progress bar */}
        <div className="h-1 bg-slate-800">
          <div
            className="h-full bg-cyan-500 transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="p-8">
          {/* Step indicator */}
          <div className="mb-6 flex items-center gap-2">
            {Array.from({ length: TOTAL_STEPS }, (_, i) => (
              <span
                key={i}
                className={cn(
                  'h-1.5 rounded-full transition-all duration-300',
                  i + 1 <= step ? 'bg-cyan-400' : 'bg-slate-700',
                  i + 1 === step ? 'w-8' : 'w-4',
                )}
              />
            ))}
            <span className="ml-auto text-xs text-slate-500">{step} / {TOTAL_STEPS}</span>
          </div>

          {/* Step 1: Identity */}
          {step === 1 && (
            <div>
              <div className="mb-1 flex items-center gap-2 text-cyan-400">
                <Sparkles className="size-4" />
                <span className="text-xs font-semibold uppercase tracking-widest">Welcome</span>
              </div>
              <h2 className="mb-6 text-2xl font-bold text-slate-100">Let's get started</h2>
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-400">Your name</label>
                  <input
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-slate-100 placeholder-slate-600 focus:border-cyan-500 focus:outline-none"
                    placeholder="e.g. Alex Mercer"
                    value={form.full_name}
                    onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
                    autoFocus
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-400">Your role</label>
                  <input
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-slate-100 placeholder-slate-600 focus:border-cyan-500 focus:outline-none"
                    placeholder="e.g. Founder, Head of Operations"
                    value={form.role_title}
                    onChange={(e) => setForm((f) => ({ ...f, role_title: e.target.value }))}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Step 2: Tunisian CIN & Webcam Biometric KYC */}
          {step === 2 && (
            <TunisianKycStep
              defaultFullName={form.full_name}
              verifiedResult={kycResult}
              onVerified={(res) => {
                setKycResult(res);
                if (res.holder_full_name && !form.full_name) {
                  setForm((f) => ({ ...f, full_name: res.holder_full_name }));
                }
              }}
            />
          )}

          {/* Step 3: Business */}
          {step === 3 && (
            <div>
              <div className="mb-1 flex items-center gap-2 text-violet-400">
                <Building2 className="size-4" />
                <span className="text-xs font-semibold uppercase tracking-widest">Your Business</span>
              </div>
              <h2 className="mb-6 text-2xl font-bold text-slate-100">What do you sell?</h2>
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-400">Company name</label>
                  <input
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-slate-100 placeholder-slate-600 focus:border-cyan-500 focus:outline-none"
                    placeholder="e.g. Lumina Commerce"
                    value={form.business_name}
                    onChange={(e) => setForm((f) => ({ ...f, business_name: e.target.value }))}
                    autoFocus
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-400">Business type</label>
                  <div className="grid grid-cols-2 gap-2">
                    {BIZ_TYPES.map((bt) => (
                      <button
                        key={bt.key}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, business_type: bt.key }))}
                        className={cn(
                          'flex items-center gap-2 rounded-xl border p-3 text-left text-sm font-medium transition-all',
                          form.business_type === bt.key
                            ? bt.color
                            : 'border-slate-700 bg-slate-900 text-slate-400 hover:border-slate-600',
                        )}
                      >
                        <bt.icon className="size-4 shrink-0" strokeWidth={1.75} />
                        {bt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Step 4: Scale */}
          {step === 4 && (
            <div>
              <div className="mb-1 flex items-center gap-2 text-amber-400">
                <Users className="size-4" />
                <span className="text-xs font-semibold uppercase tracking-widest">Scale</span>
              </div>
              <h2 className="mb-6 text-2xl font-bold text-slate-100">Team & Revenue</h2>
              <div className="space-y-5">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-400">Team size</label>
                  <div className="flex gap-2">
                    {TEAM_SIZES.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, team_size: s }))}
                        className={cn(
                          'flex-1 rounded-xl border py-2.5 text-sm font-semibold transition-all',
                          form.team_size === s
                            ? 'border-amber-500/50 bg-amber-500/10 text-amber-300'
                            : 'border-slate-700 bg-slate-900 text-slate-400 hover:border-slate-600',
                        )}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-400">
                    Monthly revenue target — <span className="text-slate-100 font-mono">${form.monthly_revenue_target_usd.toLocaleString()}</span>
                  </label>
                  <input
                    type="range"
                    min={5000}
                    max={500000}
                    step={5000}
                    value={form.monthly_revenue_target_usd}
                    onChange={(e) => setForm((f) => ({ ...f, monthly_revenue_target_usd: Number(e.target.value) }))}
                    className="w-full accent-amber-400"
                  />
                  <div className="mt-1 flex justify-between text-[11px] text-slate-600">
                    <span>$5K</span><span>$500K</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Step 5: Goals & Channels */}
          {step === 5 && (
            <div>
              <div className="mb-1 flex items-center gap-2 text-emerald-400">
                <CheckSquare className="size-4" />
                <span className="text-xs font-semibold uppercase tracking-widest">Goals</span>
              </div>
              <h2 className="mb-5 text-2xl font-bold text-slate-100">What matters most?</h2>
              <div className="space-y-4">
                <div>
                  <label className="mb-2 block text-xs font-medium text-slate-400">Primary sales channels</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {CHANNELS.map((c) => (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, primary_channels: toggleArr(f.primary_channels, c.key) }))}
                        className={cn(
                          'rounded-lg border px-3 py-2 text-left text-xs font-medium transition-all',
                          form.primary_channels.includes(c.key)
                            ? 'border-cyan-500/50 bg-cyan-500/10 text-cyan-300'
                            : 'border-slate-700 bg-slate-900/50 text-slate-400 hover:border-slate-600',
                        )}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="mb-2 block text-xs font-medium text-slate-400">Top goals</label>
                  <div className="space-y-1.5">
                    {GOALS.map((g) => (
                      <button
                        key={g.key}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, goals: toggleArr(f.goals, g.key) }))}
                        className={cn(
                          'flex w-full items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-xs font-medium transition-all',
                          form.goals.includes(g.key)
                            ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300'
                            : 'border-slate-700 bg-slate-900/50 text-slate-400 hover:border-slate-600',
                        )}
                      >
                        <span className={cn('size-3.5 rounded-sm border flex items-center justify-center shrink-0',
                          form.goals.includes(g.key) ? 'border-emerald-400 bg-emerald-400' : 'border-slate-600'
                        )}>
                          {form.goals.includes(g.key) && <span className="text-[8px] text-black font-bold">✓</span>}
                        </span>
                        {g.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Navigation */}
          <div className="mt-8 flex items-center justify-between gap-3">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => s - 1)}
                className="flex items-center gap-1.5 rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-400 hover:border-slate-600 hover:text-slate-200 transition-colors"
              >
                <ChevronLeft className="size-4" /> Back
              </button>
            ) : (
              <div />
            )}

            <div className="flex gap-2">
              {step === 2 && !kycResult && (
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="rounded-xl border border-slate-700 px-3.5 py-2.5 text-xs font-medium text-slate-400 hover:border-slate-600 hover:text-slate-200 transition-colors"
                >
                  Verify later
                </button>
              )}
              {step === TOTAL_STEPS && (
                <button
                  type="button"
                  disabled={!canNext() || saving}
                  onClick={() => handleNext(true)}
                  className="flex items-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-2.5 text-sm font-semibold text-cyan-300 hover:bg-cyan-500/20 transition-colors disabled:opacity-50"
                >
                  Link a Business
                </button>
              )}
              <button
                type="button"
                onClick={() => handleNext(false)}
                disabled={!canNext() || saving}
                className={cn(
                  'flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors',
                  canNext() && !saving
                    ? 'bg-cyan-500 text-black hover:bg-cyan-400'
                    : 'cursor-not-allowed bg-slate-700 text-slate-500',
                )}
              >
                {saving ? 'Saving…' : step === TOTAL_STEPS ? 'Finish' : 'Next'}
                {!saving && <ArrowRight className="size-4" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
