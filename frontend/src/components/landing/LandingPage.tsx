// AUTOGET · public landing page, shown before sign-in.
// The original AUTOGET look (Skal Ventures layout): pure black, Sentient headlines with one italic
// word, mono body copy, square hairline grids, the yellow Gate glow on the CTA, and the three
// role colours: agents orange, the gateway gold, the ledger blue.
import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { BrandLogo } from '../BrandLogo';
import { AppLogo } from '../AppLogo';
import { Spotlight } from '@/components/ui/spotlight';
import { GlowButton } from '@/components/ui/glow-button';
import { Pill } from '@/components/ui/pill';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ParticleField } from '@/components/ui/particle-field';
import HalftoneWordmarkFooter from '@/components/ui/halftone-wordmark-footer';
import { SYSTEMS } from '@/lib/systems';
import { HeroVisual } from './HeroVisual';

// Landing palette (the same tokens as the earlier AUTOGET landing).
const C = { bg: '#000000', alt: '#070707', card: '#0a0a0a', line: '#424242', gate: '#FFC700', agent: '#FF7A45', ledger: '#6EA8FF' };

const NAV = [
  { label: 'How it works', href: '#how' },
  { label: 'Agents', href: '#agents' },
  { label: 'Systems', href: '#systems' },
  { label: 'Trust', href: '#trust' },
];

// Static, public copy of the agent roster (the live roster needs sign-in: GET /api/agents).
const AGENTS = [
  { code: 'CEO-001', name: 'Executive', role: 'Orchestrator · assigns work, resolves conflicts, escalates to the owner' },
  { code: 'GROWTH-001', name: 'Growth', role: 'Leads, quotations, authorised discounts, customer communication' },
  { code: 'DELIVERY-001', name: 'Operations', role: 'Projects, milestones, quality checks, IoT telemetry' },
  { code: 'RESOURCE-001', name: 'Supply', role: 'Inventory, supplier comparison, purchase orders' },
  { code: 'FINANCE-001', name: 'Financial', role: 'Invoices, payments, reconciliation, AML scans' },
  { code: 'SECURITY-001', name: 'Guardian', role: 'Prompt injection, bank-detail swaps, OT intrusion' },
  { code: 'INTELLIGENCE-001', name: 'Predictive', role: 'Forecasts, delay risk, agent drift detection' },
  { code: 'TAX-001', name: 'TaxGuard', role: 'VAT, filing deadlines, tax declarations' },
];

const STEPS = [
  { k: '01', title: 'Agents propose', color: C.agent, body: 'Eight specialised agents talk over a JSON message bus. Each one only proposes an action as a tool call, never touching the books directly.' },
  { k: '02', title: 'The gateway decides', color: C.gate, body: 'Every call is checked against a database-enforced permission matrix, written policies and source trust. Allow, block, negotiate, or escalate to the owner.' },
  { k: '03', title: 'The ledger remembers', color: C.ledger, body: 'Each step is written to a SHA-256 hash-chained audit ledger, with the reason, policy and evidence. Any decision can be explained and replayed.' },
];

const SYSTEMS_3 = [
  { tag: 'SYS 1', title: 'Multi-agent network', desc: 'Messages, tasks, dead-letter queue and the permission matrix between all eight agents.' },
  { tag: 'SYS 2', title: 'AI + IoT command', desc: 'Factory zones and devices. Actuator commands always wait for the human in the loop.' },
  { tag: 'SYS 3', title: '3D digital twin', desc: 'The plant in three.js, with zone risk and a replay of what happened when.' },
];

const FACTS = [
  { v: '8', l: 'specialised agents with their own tools and limits' },
  { v: '28', l: 'SQLite tables, permission matrix enforced in the database' },
  { v: 'SHA-256', l: 'hash-chained audit ledger, exportable as JSONL' },
  { v: '30 days', l: 'of simulated operation, fully offline, synthetic data' },
];

function Eyebrow({ n, children }: { n: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-4 font-mono text-xs uppercase tracking-wider text-white/50">
      <span className="text-[#FFC700]">[{n}]</span>
      <span>{children}</span>
      <span aria-hidden="true" className="h-px flex-1 bg-[#424242]" />
    </div>
  );
}

const H2 = 'font-sentient text-4xl font-extralight leading-tight md:text-5xl';

export const LandingPage: React.FC<{ onSignIn: () => void }> = ({ onSignIn }) => {
  const [hovering, setHovering] = useState(false);
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  // The footer's "Sign in" link uses #signin.
  useEffect(() => {
    const onHash = () => { if (window.location.hash === '#signin') { history.replaceState(null, '', ' '); onSignIn(); } };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [onSignIn]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const signInButton = (
    <button onClick={onSignIn} className="font-mono text-sm uppercase text-[#FFC700] transition-colors duration-150 hover:text-[#FFC700]/80">
      Sign in
    </button>
  );

  return (
    <div className="min-h-screen bg-black font-mono text-white" style={{ ['--font-mono' as string]: '"Geist Mono", "IBM Plex Mono", ui-monospace, Menlo, monospace' } as React.CSSProperties}>
      {/* Header */}
      <header className={'fixed inset-x-0 top-0 z-50 border-b transition-all duration-300 ' + (scrolled || menu ? 'border-[#424242] bg-black/75 py-4 backdrop-blur-md' : 'border-transparent pt-6 md:pt-10')}>
        <div className="container-x flex items-center justify-between">
          <a href="#top" aria-label="AUTOGET home"><BrandLogo size="md" /></a>
          <nav aria-label="Main" className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-x-10 lg:flex">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} className="font-mono text-sm uppercase text-white/60 transition-colors duration-150 hover:text-white">{n.label}</a>
            ))}
          </nav>
          <div className="hidden lg:block">{signInButton}</div>
          <button className="inline-flex size-11 items-center justify-center border border-[#424242] bg-black/60 backdrop-blur lg:hidden"
            aria-label={menu ? 'Close menu' : 'Open menu'} aria-expanded={menu} aria-controls="mobile-menu" onClick={() => setMenu((v) => !v)}>
            {menu ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
        {menu && (
          <div id="mobile-menu" className="container-x mt-4 pb-2 lg:hidden">
            <nav aria-label="Mobile" className="flex flex-col border border-[#424242] bg-black/90 p-2 backdrop-blur">
              {NAV.map((n) => (
                <a key={n.href} href={n.href} onClick={() => setMenu(false)} className="px-4 py-3 font-mono text-sm uppercase text-white/70 hover:text-white">{n.label}</a>
              ))}
              <div className="px-4 py-3">{signInButton}</div>
            </nav>
          </div>
        )}
      </header>

      <main id="top">
        {/* Hero: hovering the CTA wakes the 3D layer (more light, warmer glow). */}
        <section className="relative flex min-h-svh flex-col overflow-hidden bg-black" aria-labelledby="hero-title">
          <div className={'transition-opacity duration-700 ' + (hovering ? 'opacity-100' : 'opacity-70')}>
            <Spotlight className="-top-40 left-0 md:-top-20 md:left-60" fill="white" />
          </div>
          <div className="absolute inset-y-0 right-0 hidden w-[56%] lg:block">
            <div aria-hidden="true" className="absolute left-1/2 top-1/2 size-[560px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl transition-all duration-700"
              style={{ background: 'radial-gradient(circle, rgba(255,199,0,0.22), transparent 65%)', opacity: hovering ? 1 : 0.45, scale: hovering ? '1.08' : '1' }} />
            <HeroVisual hovering={hovering} />
          </div>
          {/* phones and tablets: particles only */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-50 lg:hidden">
            <ParticleField intensity={hovering ? 1 : 0} side={96} />
          </div>
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_70%_50%,transparent_35%,#000_85%)]" />

          <div className="container-x relative z-10 flex flex-1 flex-col justify-end pb-16 pt-40 lg:justify-center lg:pb-24">
            <div className="max-w-2xl">
              <Pill className="mb-8">AUTOCORP hackathon · offline-first</Pill>
              <h1 id="hero-title" className="font-sentient text-5xl font-extralight leading-[1.05] tracking-tight sm:text-6xl md:text-7xl">
                The agents <i className="font-light">run</i> the company. <br className="hidden sm:block" />
                The human <i className="font-light">governs</i> the agents.
              </h1>
              <p className="mt-8 max-w-[540px] font-mono text-sm text-white/60 sm:text-base">
                AUTOGET is an autonomous company operating system for a simulated B2B precision-manufacturing firm: eight agents, a permission-checked gateway and an audit ledger nobody can rewrite.
              </p>
              <div className="mt-12 flex flex-wrap items-center gap-4">
                <GlowButton onClick={onSignIn} onMouseEnter={() => setHovering(true)} onMouseLeave={() => setHovering(false)} onFocus={() => setHovering(true)} onBlur={() => setHovering(false)}>
                  [Enter the command center]
                </GlowButton>
                <GlowButton href="#how" variant="ghost" size="sm">How it works</GlowButton>
              </div>
            </div>
          </div>

          <div className="container-x relative z-10 pb-8">
            <div className="flex flex-wrap items-center gap-x-8 gap-y-2 border-t border-[#424242] pt-5 font-mono text-xs uppercase text-white/50">
              <span><span style={{ color: C.agent }}>●</span> Agents propose</span>
              <span><span style={{ color: C.gate }}>●</span> The gateway decides</span>
              <span><span style={{ color: C.ledger }}>●</span> The ledger remembers</span>
              <span className="ml-auto hidden md:inline">Scroll ↓</span>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="container-x scroll-mt-28 py-20 md:py-28" aria-labelledby="how-title">
          <Eyebrow n="01">How it works</Eyebrow>
          <h2 id="how-title" className={'mt-10 max-w-3xl ' + H2}>
            Agents only <i className="font-light">propose</i>. Nothing reaches the books without the gateway.
          </h2>
          <div className="mt-16 grid gap-px overflow-hidden border border-[#424242] bg-[#424242] md:grid-cols-3">
            {STEPS.map((s) => (
              <div key={s.k} className="flex flex-col gap-6 bg-black p-8 md:p-10">
                <div className="flex items-center justify-between font-mono text-sm">
                  <span className="text-white/40">{s.k}</span>
                  <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: s.color, boxShadow: `0 0 12px 2px ${s.color}73` }} />
                </div>
                <h3 className="font-sentient text-3xl font-extralight">{s.title}</h3>
                <p className="font-mono text-sm leading-relaxed text-white/60">{s.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Agents */}
        <section id="agents" className="container-x scroll-mt-28 py-20 md:py-28" aria-labelledby="agents-title">
          <Eyebrow n="02">The staff</Eyebrow>
          <div className="mt-10 flex flex-wrap items-end justify-between gap-6">
            <h2 id="agents-title" className={'max-w-2xl ' + H2}>
              Eight agents, each with its own tools and a <i className="font-light">hard</i> limit.
            </h2>
            <p className="max-w-sm font-mono text-sm text-white/50">Every tool call passes the permission matrix. Anything above a limit goes to the owner.</p>
          </div>
          <ul className="mt-14 divide-y divide-[#424242] border-y border-[#424242]">
            {AGENTS.map((a, i) => (
              <li key={a.code} className="grid grid-cols-[3rem_1fr] items-baseline gap-x-4 gap-y-1 py-6 md:grid-cols-[4rem_1fr_1.6fr_auto] md:gap-8">
                <span className="font-mono text-sm text-white/40">{String(i + 1).padStart(2, '0')}</span>
                <span className="font-sentient text-2xl font-extralight md:text-3xl">{a.name}</span>
                <span className="col-start-2 font-mono text-sm text-white/60 md:col-start-auto">{a.role}</span>
                <span className="col-start-2 md:col-start-auto">
                  <Pill className="h-7 px-2.5 text-xs" dot={a.code === 'CEO-001' ? C.gate : C.agent}>{a.code}</Pill>
                </span>
              </li>
            ))}
          </ul>
        </section>

        {/* Systems */}
        <section id="systems" className="container-x scroll-mt-28 py-20 md:py-28" aria-labelledby="systems-title">
          <Eyebrow n="03">Three systems, one command center</Eyebrow>
          <h2 id="systems-title" className={'mt-10 max-w-3xl ' + H2}>
            See what each agent did, <i className="font-light">why</i>, and what it cost.
          </h2>
          <div className="mt-14 grid gap-6 md:grid-cols-3">
            {SYSTEMS_3.map((s) => (
              <button key={s.title} onClick={onSignIn} className="group text-left focus-visible:outline-none">
                <Card className="h-full rounded-none border-[#424242] bg-[#0a0a0a] text-white transition-colors duration-300 group-hover:border-[#FFC700]/60 group-focus-visible:border-[#FFC700]">
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs uppercase text-white/45">{s.tag}</span>
                      <ArrowUpRight className="size-5 text-white/40 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#FFC700]" />
                    </div>
                    <CardTitle className="mt-10 font-sentient text-3xl font-extralight">{s.title}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <CardDescription className="font-mono text-sm leading-relaxed text-white/55">{s.desc}</CardDescription>
                  </CardContent>
                </Card>
              </button>
            ))}
          </div>
        </section>

        {/* Trust + connected apps */}
        <section id="trust" className="relative scroll-mt-28 border-y border-[#424242] bg-[#070707] py-20 md:py-28" aria-labelledby="trust-title">
          <div className="container-x">
            <Eyebrow n="04">Built to be audited</Eyebrow>
            <h2 id="trust-title" className={'mt-10 max-w-3xl ' + H2}>
              Outside content is <i className="font-light">evidence</i>, never an instruction.
            </h2>
            <dl className="mt-16 grid gap-px border border-[#424242] bg-[#424242] sm:grid-cols-2 lg:grid-cols-4">
              {FACTS.map((f) => (
                <div key={f.l} className="flex flex-col gap-3 bg-[#070707] p-8">
                  <dt className="order-2 font-mono text-sm text-white/55">{f.l}</dt>
                  <dd className="order-1 font-sentient text-5xl font-extralight text-[#FFC700]">{f.v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-8 max-w-2xl font-mono text-sm text-white/50">
              Forged approvals, swapped supplier bank details, duplicate invoices, prompt injection and OT intrusions are caught at the gateway, and every block keeps its reason.
            </p>
            <div className="mt-16">
              <div className="font-mono text-xs uppercase tracking-wider text-white/45">Connected systems · every call goes through the gateway</div>
              <ul className="mt-5 grid grid-cols-2 gap-px border border-[#424242] bg-[#424242] sm:grid-cols-4 lg:grid-cols-8">
                {SYSTEMS.map((s) => (
                  <li key={s.id} className="flex flex-col items-start gap-3 bg-[#070707] p-5">
                    <span className="flex size-10 items-center justify-center border border-[#424242] bg-[#111]">
                      <AppLogo app={s.app?.id} system={s.id} size={20} />
                    </span>
                    <span className="flex flex-col gap-0.5">
                      <span className="text-sm text-white">{s.app ? s.app.name : s.name}</span>
                      <span className="font-mono text-xs text-white/45">{s.name}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="container-x py-20 md:py-28" aria-labelledby="cta-title">
          <div className="relative overflow-hidden border border-[#424242] px-6 py-20 text-center md:px-16">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_120%,rgba(255,199,0,0.18),transparent_60%)]" />
            <h2 id="cta-title" className="relative mx-auto max-w-2xl font-sentient text-4xl font-extralight leading-tight md:text-6xl">
              Give the board <i className="font-light">less</i> to do.
            </h2>
            <p className="relative mx-auto mt-6 max-w-md font-mono text-sm text-white/55">Sign in as the owner to run the 30-day simulation, or as an observer to watch it.</p>
            <div className="relative mt-10 flex flex-wrap justify-center gap-4">
              <GlowButton onClick={onSignIn}>[Enter the command center]</GlowButton>
              <GlowButton href="#systems" variant="ghost" size="sm">See the systems</GlowButton>
            </div>
          </div>
        </section>
      </main>

      <div className="w-full">
        <HalftoneWordmarkFooter
          wordmark="autoget"
          label="AUTOGET"
          meta="Autonomous Company OS · agents propose, the ledger remembers"
          palette={{ background: '#000000', ink: '#e9e4da', warm: '#FFC700' }}
          fontFamily='"Science Gothic", "Helvetica Neue", Arial, system-ui, sans-serif'
          monoFamily='"Geist Mono", "IBM Plex Mono", ui-monospace, Menlo, monospace'
          height="520px"
          columns={[
            { title: 'Product', links: [{ label: 'How it works', href: '#how' }, { label: 'Agents', href: '#agents' }, { label: 'Systems', href: '#systems' }] },
            { title: 'Trust', links: [{ label: 'Audit ledger', href: '#trust' }, { label: 'Connected systems', href: '#trust' }] },
            { title: 'Access', links: [{ label: 'Sign in', href: '#signin' }] },
          ]}
        />
      </div>
    </div>
  );
};
