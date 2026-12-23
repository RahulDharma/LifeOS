import {
  ArrowRight,
  Building2,
  Calendar,
  Menu,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react'
import { useState } from 'react'

interface LandingViewProps {
  onSignIn: () => void
  onGetStarted: () => void
}

export function LandingView({ onSignIn, onGetStarted }: LandingViewProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  return (
    <div className="flex min-h-screen flex-col text-on-surface">
      {/* Top Site Navigation */}
      <header className="sticky top-0 z-30 border-b border-outline-variant bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <a href="#top" className="flex items-center gap-2.5">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary-container text-on-primary-container shadow-[0_0_20px_rgba(242,184,128,0.25)]">
              <Sparkles size={17} />
            </div>
            <span className="font-display text-base font-bold tracking-tight text-on-surface">
              LifeOS
            </span>
          </a>

          <nav
            aria-label="Primary site navigation"
            className="hidden items-center gap-8 text-[13px] font-medium text-on-surface-variant md:flex"
          >
            <a href="#orchestration" className="transition-colors hover:text-on-surface">
              Orchestration
            </a>
            <a href="#multi-entity" className="transition-colors hover:text-on-surface">
              Multi-Entity
            </a>
            <a href="#security" className="transition-colors hover:text-on-surface">
              Security
            </a>
          </nav>

          <div className="hidden items-center gap-2.5 md:flex">
            <button
              type="button"
              onClick={onSignIn}
              className="rounded-lg px-3.5 py-2 text-xs font-semibold text-on-surface-variant transition-colors hover:text-on-surface"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={onGetStarted}
              className="rounded-lg bg-primary-container px-4 py-2 text-xs font-bold text-on-primary-container shadow-[0_6px_20px_rgba(242,184,128,0.22)] transition-all hover:bg-primary"
            >
              Request Access
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="rounded-lg border border-outline-variant bg-surface-container-low p-2 text-on-surface-variant md:hidden"
            aria-label="Toggle site menu"
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="space-y-3 border-t border-outline-variant bg-surface-container-lowest px-5 py-4 md:hidden">
            <div className="flex flex-col space-y-2 text-xs font-medium text-on-surface-variant">
              <a href="#orchestration" onClick={() => setMobileMenuOpen(false)}>
                Orchestration
              </a>
              <a href="#multi-entity" onClick={() => setMobileMenuOpen(false)}>
                Multi-Entity
              </a>
              <a href="#security" onClick={() => setMobileMenuOpen(false)}>
                Security
              </a>
            </div>
            <div className="flex gap-2 border-t border-outline-variant pt-2">
              <button
                type="button"
                onClick={onSignIn}
                className="flex-1 rounded-lg border border-outline-variant bg-surface-container-low py-2 text-xs font-semibold text-on-surface"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={onGetStarted}
                className="flex-1 rounded-lg bg-primary-container py-2 text-xs font-bold text-on-primary-container"
              >
                Request Access
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Marketing Content */}
      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="mx-auto max-w-6xl px-5 py-12 sm:px-8 lg:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            {/* Hero Copy (7 cols) */}
            <div className="animate-fade-up space-y-6 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-md border border-outline-variant bg-surface-container-low px-3 py-1.5 text-xs font-medium text-primary">
                <span className="h-2 w-2 rounded-full bg-primary-container" aria-hidden="true" />
                <span>One AI Assistant to Manage Your Business Day</span>
              </div>

              <div className="space-y-4">
                <h1 className="font-display text-3xl font-bold leading-[1.12] tracking-tight text-on-surface sm:text-5xl">
                  Your executive day,{' '}
                  <span className="text-primary-container">orchestrated with precision.</span>
                </h1>
                <p className="max-w-xl text-sm leading-relaxed text-on-surface-variant sm:text-base">
                  LifeOS unites your inbox, calendar, CRM, and company telemetry under seven
                  specialized AI agents. They triage noise, draft high-stakes follow-ups, and wait
                  for your one-click approval.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onGetStarted}
                  className="inline-flex items-center gap-2 rounded-lg bg-primary-container px-5 py-2.5 text-xs font-bold text-on-primary-container shadow-[0_8px_26px_rgba(242,184,128,0.24)] transition-all hover:bg-primary"
                >
                  <Sparkles size={15} />
                  <span>Start Executive Trial</span>
                  <ArrowRight size={14} />
                </button>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="inline-flex items-center gap-2 rounded-lg border border-outline-variant bg-surface-container-low px-5 py-2.5 text-xs font-semibold text-on-surface transition-colors hover:border-outline hover:bg-surface-container"
                >
                  <PlayCircle size={15} className="text-primary-container" />
                  <span>Sign In to Workspace</span>
                </button>
              </div>

              {/* Executive Proof Strip */}
              <div className="grid grid-cols-3 gap-4 border-t border-outline-variant pt-6">
                <div>
                  <div className="font-display tabular-nums text-lg font-bold text-on-surface sm:text-xl">
                    11.5 hrs
                  </div>
                  <div className="mt-0.5 text-[11px] text-outline">
                    Weekly founder time reclaimed
                  </div>
                </div>
                <div>
                  <div className="font-display tabular-nums text-lg font-bold text-primary-container sm:text-xl">
                    7 Agents
                  </div>
                  <div className="mt-0.5 text-[11px] text-outline">
                    Exec, Comms, Cal, CRM, BI, Research, Mktg
                  </div>
                </div>
                <div>
                  <div className="font-display tabular-nums text-lg font-bold text-on-surface sm:text-xl">
                    100%
                  </div>
                  <div className="mt-0.5 text-[11px] text-outline">
                    Human-approved external actions
                  </div>
                </div>
              </div>
            </div>

            {/* Hero 3D AI Core Showcase (5 cols) */}
            <div className="animate-fade-up lg:col-span-5">
              <div className="flex flex-col gap-4 rounded-2xl border border-outline-variant bg-surface-container-lowest p-5 shadow-[0_24px_80px_rgba(0,0,0,0.5)]">
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="font-semibold text-primary-container">LIFEOS CORE · V4.2</span>
                  <span className="tabular-nums text-on-surface-variant">99.98% UPTIME</span>
                </div>

                <div className="overflow-hidden rounded-xl border border-outline-variant bg-surface">
                  <img
                    src="/images/hero-ai-core.jpg"
                    alt="LifeOS 3D AI Core Icon"
                    className="aspect-square w-full object-cover"
                  />
                </div>

                <div className="flex items-center justify-between border-t border-outline-variant pt-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-primary-container" aria-hidden="true" />
                    <span className="text-xs font-semibold text-on-surface">
                      Multi-Agent Core Online
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-outline">JWT + MySQL 8</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Bento Capabilities Section */}
        <section id="orchestration" className="mx-auto max-w-6xl px-5 pb-16 sm:px-8">
          <div className="space-y-6">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-on-surface sm:text-3xl">
                Built for founders who run on signal
              </h2>
              <p className="mt-1.5 text-sm text-on-surface-variant">
                Every agent works in the background and surfaces only what needs your judgment.
              </p>
            </div>

            <div className="grid gap-5 lg:grid-cols-12">
              {/* Card 1: Approval-Gated Autonomy (5 cols) */}
              <article
                id="security"
                className="flex flex-col justify-between gap-5 rounded-2xl border border-outline-variant bg-surface-container-low p-6 lg:col-span-5"
              >
                <div className="space-y-3">
                  <div className="grid h-9 w-9 place-items-center rounded-lg border border-outline-variant bg-surface-container-high text-primary-container">
                    <ShieldCheck size={18} />
                  </div>
                  <h3 className="font-display text-base font-bold text-on-surface">
                    Approval-Gated Autonomy
                  </h3>
                  <p className="text-xs leading-relaxed text-on-surface-variant">
                    Agents prepare contracts, renewals, and customer follow-ups—never sending an
                    external message without your explicit sign-off.
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-xl border border-warning/40 bg-warning-container p-3">
                  <span className="text-xs font-semibold text-on-warning-container">
                    Northstar Renewal ($42K)
                  </span>
                  <span className="rounded-md bg-primary-container px-2.5 py-1 text-[11px] font-bold text-on-primary-container">
                    Approve
                  </span>
                </div>
              </article>

              {/* Card 2: Protected Deep Work (4 cols) */}
              <article className="flex flex-col justify-between gap-5 rounded-2xl border border-outline-variant bg-surface-container-low p-6 lg:col-span-4">
                <div className="space-y-3">
                  <div className="grid h-9 w-9 place-items-center rounded-lg border border-outline-variant bg-surface-container-high text-primary-container">
                    <Calendar size={18} />
                  </div>
                  <h3 className="font-display text-base font-bold text-on-surface">
                    Protected Deep Work
                  </h3>
                  <p className="text-xs leading-relaxed text-on-surface-variant">
                    Automatically detects calendar conflicts, clears focus blocks, and attaches
                    AI-generated meeting briefs before every call.
                  </p>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-outline-variant bg-surface-container p-3">
                  <span className="text-xs text-on-surface">Board &amp; Investor Prep</span>
                  <span className="font-mono text-[11px] tabular-nums text-primary">
                    90m Cleared
                  </span>
                </div>
              </article>

              {/* Card 3: Multi-Entity (3 cols) */}
              <article
                id="multi-entity"
                className="flex flex-col justify-between gap-5 rounded-2xl border border-outline-variant bg-surface-container-low p-6 lg:col-span-3"
              >
                <div className="space-y-3">
                  <div className="grid h-9 w-9 place-items-center rounded-lg border border-outline-variant bg-surface-container-high text-secondary">
                    <Building2 size={18} />
                  </div>
                  <h3 className="font-display text-base font-bold text-on-surface">Multi-Entity</h3>
                  <p className="text-xs leading-relaxed text-on-surface-variant">
                    Switch cleanly between operating companies with isolated memory and KPIs.
                  </p>
                </div>
                <div className="space-y-2">
                  <div className="rounded-lg border border-primary-container bg-surface-container px-3 py-1.5 text-[11px] font-semibold text-primary">
                    Primary Holdings · Active
                  </div>
                  <div className="rounded-lg border border-outline-variant bg-surface-container px-3 py-1.5 text-[11px] text-on-surface-variant">
                    Venture Studio
                  </div>
                </div>
              </article>
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Executive Footer */}
      <footer className="border-t border-outline-variant bg-surface-container-lowest">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-5 py-6 sm:flex-row sm:px-8">
          <p className="text-xs text-on-surface-variant">
            LifeOS — One AI Assistant to Manage Your Business Day.
          </p>
          <div className="flex items-center gap-5 font-mono text-[11px] text-outline">
            <span>Argon2 + JWT</span>
            <span>Multi-Provider AI</span>
            <span>&copy; 2026 LifeOS</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
