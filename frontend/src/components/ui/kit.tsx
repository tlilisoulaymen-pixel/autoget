// AUTOGET UI kit: one source of truth for buttons, icons, page headers, panels and stats.
// Rules: icons are 16px (14px in small controls) with a 1.75 stroke, every icon-only control
// has an aria-label and a tooltip, and every page opens with one title and at most one line.
import React from 'react';
import { cn } from '@/lib/utils';

export type IconType = React.ComponentType<{ className?: string; strokeWidth?: number | string; 'aria-hidden'?: React.AriaAttributes['aria-hidden'] }>;

type Tone = 'neutral' | 'orange' | 'amber' | 'green' | 'red' | 'blue' | 'gold';

const TONE_TEXT: Record<Tone, string> = {
  neutral: 'text-slate-300',
  orange: 'text-cyan-400',
  amber: 'text-amber-300',
  green: 'text-emerald-400',
  red: 'text-red-400',
  blue: 'text-blue-400',
  gold: 'text-purple-400',
};
const TONE_CHIP: Record<Tone, string> = {
  neutral: 'border-slate-700 bg-slate-800/60 text-slate-300',
  orange: 'border-cyan-500/35 bg-cyan-500/10 text-cyan-300',
  amber: 'border-amber-400/35 bg-amber-400/10 text-amber-300',
  green: 'border-emerald-400/35 bg-emerald-400/10 text-emerald-300',
  red: 'border-red-400/40 bg-red-400/10 text-red-300',
  blue: 'border-blue-400/35 bg-blue-400/10 text-blue-300',
  gold: 'border-purple-400/35 bg-purple-400/10 text-purple-300',
};

/* ------------------------------------------------------------------ Button */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
type ButtonSize = 'sm' | 'md';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconType;
  iconRight?: IconType;
  loading?: boolean;
}

const BTN_VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-cyan-500 text-[#141414] hover:bg-cyan-400 border border-cyan-500 hover:border-cyan-400',
  secondary: 'bg-slate-900 text-slate-100 border border-slate-700 hover:bg-[#171B21] hover:border-slate-600',
  ghost: 'bg-transparent text-slate-300 border border-transparent hover:bg-slate-800/70 hover:text-slate-100',
  danger: 'bg-transparent text-red-300 border border-red-400/40 hover:bg-red-400/10 hover:border-red-400/60',
  success: 'bg-emerald-500 text-[#0B1A12] border border-emerald-500 hover:bg-emerald-400',
};

export const Spinner: React.FC<{ className?: string }> = ({ className }) => (
  <span aria-hidden="true" className={cn('inline-block size-3.5 rounded-full border-2 border-current border-r-transparent animate-spin', className)} />
);

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'secondary', size = 'md', icon: Icon, iconRight: IconRight, loading, className, children, disabled, type = 'button', ...rest }, ref) => {
    const iconCls = size === 'sm' ? 'size-3.5' : 'size-4';
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={cn(
          'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] font-semibold transition-colors',
          'disabled:cursor-not-allowed disabled:opacity-50',
          size === 'sm' ? 'h-8 px-3 text-xs' : 'h-9 px-3.5 text-[13px]',
          BTN_VARIANT[variant],
          className,
        )}
        {...rest}
      >
        {loading ? <Spinner /> : Icon ? <Icon className={iconCls} strokeWidth={1.75} aria-hidden={true} /> : null}
        {children}
        {IconRight && !loading ? <IconRight className={iconCls} strokeWidth={1.75} aria-hidden={true} /> : null}
      </button>
    );
  },
);
Button.displayName = 'Button';

/* -------------------------------------------------------------- IconButton */

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconType;
  label: string;
  badge?: number;
  badgeTone?: 'red' | 'amber';
  size?: 'sm' | 'md';
  active?: boolean;
}

export const IconButton: React.FC<IconButtonProps> = ({ icon: Icon, label, badge, badgeTone = 'amber', size = 'md', active, className, type = 'button', ...rest }) => (
  <button
    type={type}
    aria-label={label}
    title={label}
    aria-pressed={active}
    className={cn(
      'relative inline-flex shrink-0 items-center justify-center rounded-[10px] border transition-colors',
      size === 'sm' ? 'size-8' : 'size-9',
      active
        ? 'border-[#4A2D1C] bg-[#22180F] text-cyan-400'
        : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600 hover:text-slate-100',
      className,
    )}
    {...rest}
  >
    <Icon className={size === 'sm' ? 'size-3.5' : 'size-4'} strokeWidth={1.75} aria-hidden={true} />
    {badge ? (
      <span
        className={cn(
          'absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold',
          badgeTone === 'red' ? 'bg-red-400 text-[#1A0A0F]' : 'bg-amber-400 text-[#1A1408]',
        )}
      >
        {badge > 99 ? '99+' : badge}
      </span>
    ) : null}
  </button>
);

/* -------------------------------------------------------------- PageHeader */

export const PageHeader: React.FC<{
  title: string;
  description?: React.ReactNode;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}> = ({ title, description, meta, actions, className }) => (
  <div className={cn('flex flex-wrap items-end justify-between gap-x-6 gap-y-3', className)}>
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2.5">
        <h1 className="text-[22px] font-semibold leading-tight text-white">{title}</h1>
        {meta}
      </div>
      {description ? <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-slate-400">{description}</p> : null}
    </div>
    {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
  </div>
);

/* ------------------------------------------------------------------- Panel */

export const Panel: React.FC<{
  title?: React.ReactNode;
  icon?: IconType;
  actions?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}> = ({ title, icon: Icon, actions, className, bodyClassName, children }) => (
  <section className={cn('autoget-card rounded-2xl', className)}>
    {title || actions ? (
      <header className="flex items-center justify-between gap-3 border-b border-slate-800 px-4 py-3">
        <h2 className="flex min-w-0 items-center gap-2 text-sm font-semibold text-slate-100">
          {Icon ? <Icon className="size-4 shrink-0 text-cyan-400" strokeWidth={1.75} aria-hidden={true} /> : null}
          <span className="truncate">{title}</span>
        </h2>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </header>
    ) : null}
    <div className={cn('p-4', bodyClassName)}>{children}</div>
  </section>
);

/* -------------------------------------------------------------------- Stat */

export const Stat: React.FC<{
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: Tone;
  icon?: IconType;
  onClick?: () => void;
  className?: string;
}> = ({ label, value, hint, tone = 'neutral', icon: Icon, onClick, className }) => {
  const inner = (
    <>
      <span className="flex items-center justify-between gap-2 text-xs text-slate-400">
        {label}
        {Icon ? <Icon className="size-4 text-slate-500" strokeWidth={1.75} aria-hidden={true} /> : null}
      </span>
      <span className={cn('mt-1.5 block font-mono text-xl font-semibold', tone === 'neutral' ? 'text-white' : TONE_TEXT[tone])}>{value}</span>
      {hint ? <span className="mt-1 block truncate text-xs text-slate-500">{hint}</span> : null}
    </>
  );
  const cls = cn('autoget-card rounded-2xl p-4 text-left', onClick && 'autoget-card-hover', className);
  return onClick ? (
    <button type="button" onClick={onClick} className={cls}>{inner}</button>
  ) : (
    <div className={cls}>{inner}</div>
  );
};

/* ------------------------------------------------------------------- Badge */

export const Badge: React.FC<{ tone?: Tone; children: React.ReactNode; className?: string; title?: string }> = ({ tone = 'neutral', children, className, title }) => (
  <span title={title} className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium', TONE_CHIP[tone], className)}>
    {children}
  </span>
);

/** Maps a backend status/severity string to a badge tone. */
export function toneFor(value?: string | null): Tone {
  const v = (value || '').toUpperCase();
  if (/CRITICAL|BLOCK|REJECT|FAIL|DENY|OVERDUE|DELAYED|INCIDENT|HIGH_RISK|FLAGGED/.test(v)) return 'red';
  if (/PENDING|ESCALAT|WAIT|HELD|HIGH|WARN|ELEVATED|REVIEW|REQUEST/.test(v)) return 'amber';
  if (/OK|APPROV|EXECUT|SUCCE|PAID|DONE|COMPLETE|ACTIVE|OPERATIONAL|VERIFIED|ALLOW|LOW|YES/.test(v)) return 'green';
  if (/MEDIUM|NEGOTIA|PROGRESS|RUNNING|WORKING/.test(v)) return 'orange';
  return 'neutral';
}

/* -------------------------------------------------------------- EmptyState */

export const EmptyState: React.FC<{ icon?: IconType; title: string; children?: React.ReactNode; action?: React.ReactNode; className?: string }> = ({ icon: Icon, title, children, action, className }) => (
  <div className={cn('flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-700 px-6 py-10 text-center', className)}>
    {Icon ? <Icon className="size-6 text-slate-500" strokeWidth={1.5} aria-hidden={true} /> : null}
    <p className="text-sm font-semibold text-slate-200">{title}</p>
    {children ? <p className="max-w-sm text-xs leading-relaxed text-slate-500">{children}</p> : null}
    {action ? <div className="mt-2">{action}</div> : null}
  </div>
);

/* ---------------------------------------------------------------- Segmented */

export function Segmented<T extends string>({ value, onChange, options, label, size = 'md' }: {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: string; icon?: IconType }>;
  label: string;
  size?: 'sm' | 'md';
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-[10px] border border-slate-800 bg-slate-900 p-0.5">
      {options.map((o) => {
        const on = o.value === value;
        const Icon = o.icon;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg font-semibold transition-colors',
              size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3 text-[13px]',
              on ? 'bg-[#22180F] text-slate-100 shadow-[inset_0_0_0_1px_#4A2D1C]' : 'text-slate-400 hover:text-slate-100',
            )}
          >
            {Icon ? <Icon className={cn(size === 'sm' ? 'size-3.5' : 'size-4', on && 'text-cyan-400')} strokeWidth={1.75} aria-hidden={true} /> : null}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------ PageSkeleton */

/** Placeholder layout while a page loads: header, a row of stats and two panels. */
export const PageSkeleton: React.FC<{ label?: string }> = ({ label = 'Loading…' }) => (
  <div className="space-y-6" role="status" aria-live="polite" aria-label={label}>
    <div className="space-y-2">
      <div className="h-6 w-48 animate-pulse rounded-lg bg-slate-800/80" />
      <div className="h-4 w-80 max-w-full animate-pulse rounded-lg bg-slate-800/50" />
    </div>
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {[0, 1, 2, 3].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-slate-900" />)}
    </div>
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="h-80 animate-pulse rounded-2xl bg-slate-900 lg:col-span-2" />
      <div className="h-80 animate-pulse rounded-2xl bg-slate-900" />
    </div>
    <span className="sr-only">{label}</span>
  </div>
);
