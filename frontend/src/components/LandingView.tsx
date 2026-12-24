import {
  ArrowRight,
  BarChart3,
  Building2,
  Calendar,
  CalendarPlus,
  Check,
  ChevronsUpDown,
  Mail,
  Menu,
  Play,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react'
import { useState } from 'react'

interface LandingViewProps {
  onSignIn: () => void
  onGetStarted: () => void
}

type PreviewTab = 'briefing' | 'approvals' | 'telemetry'

export function LandingView({ onSignIn, onGetStarted }: LandingViewProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [activeTab, setActiveTab] = useState<PreviewTab>('briefing')
  const [approvedPreview, setApprovedPreview] = useState(false)

  return (
    <div className="flex min-h-screen flex-col bg-surface text-on-surface">
      {/* Top Site Navigation */}
      <header className="sticky top-0 z-30 border-b border-outline-variant bg-surface/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <a href="#top" className="flex items-center gap-2.5">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary text-on-primary shadow-2xs">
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
            <a href="#command-stage" className="transition-colors hover:text-on-surface">
              Command Center
            </a>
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
              className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary shadow-2xs transition-colors hover:bg-primary-container"
            >
              Request Access
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="rounded-lg border border-outline-variant bg-surface-container-lowest p-2 text-on-surface-variant md:hidden"
            aria-label="Toggle site menu"
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="space-y-3 border-t border-outline-variant bg-surface-container-lowest px-5 py-4 md:hidden">
            <div className="flex flex-col space-y-2 text-xs font-medium text-on-surface-variant">
              <a href="#command-stage" onClick={() => setMobileMenuOpen(false)}>
                Command Center
              </a>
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
                className="flex-1 rounded-lg bg-primary py-2 text-xs font-semibold text-on-primary"
              >
                Request Access
              </button>
            </div>
          </div>
        )}
      </header>

      <main id="top" className="flex-1">
        {/* Centered Editorial Hero */}
        <section className="mx-auto max-w-6xl px-5 pt-12 pb-8 text-center sm:px-8 lg:pt-16 lg:pb-10">
          <div className="animate-fade-up mx-auto flex max-w-3xl flex-col items-center space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-outline-variant bg-secondary-container/60 px-3.5 py-1 text-xs font-medium text-on-secondary-container">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
              <span>One AI Assistant to Manage Your Business Day</span>
            </div>

            <h1 className="font-display text-3xl font-bold leading-[1.1] tracking-tight text-on-surface sm:text-5xl">
              One AI command center for{' '}
              <span className="text-primary">every business you run.</span>
            </h1>

            <p className="max-w-2xl text-sm leading-relaxed text-on-surface-variant sm:text-base">
              Seven specialized agents coordinate your inbox, calendar, CRM, and financial
              operations—while keeping every outbound action behind your explicit one-click sign-off.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={onGetStarted}
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-xs font-semibold text-on-primary shadow-xs transition-colors hover:bg-primary-container"
              >
                <span>Start Executive Trial</span>
                <ArrowRight size={14} />
              </button>
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-2 rounded-lg border border-outline-variant bg-surface-container-lowest px-5 py-2.5 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container-low"
              >
                <Play size={14} className="text-primary" />
                <span>Sign In to Workspace</span>
              </button>
            </div>
          </div>
        </section>

        {/* Full-Width Interactive Command Center Showcase */}
        <section id="command-stage" className="mx-auto max-w-6xl px-5 pb-14 sm:px-8">
          <div className="grid overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest shadow-[0_24px_60px_-15px_rgba(11,25,44,0.12)] lg:grid-cols-12">
            {/* Embedded Midnight Navy Sidebar Rail */}
            <aside className="flex flex-col justify-between gap-6 border-b border-sidebar-hover bg-sidebar p-6 text-on-sidebar lg:col-span-4 lg:border-r lg:border-b-0 xl:col-span-3">
              <div className="space-y-5">
                {/* Entity Pill */}
                <div className="flex items-center justify-between gap-2 rounded-lg border border-sidebar-muted/30 bg-sidebar-active px-3 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="grid h-7 w-7 place-items-center rounded bg-primary text-xs font-semibold text-on-primary">
                      OS
                    </span>
                    <div>
                      <div className="text-xs font-semibold text-on-sidebar-active">
                        Executive Workspace
                      </div>
                      <div className="font-mono text-xs text-sidebar-muted">Isolated Entity</div>
                    </div>
                  </div>
                  <ChevronsUpDown size={15} className="text-sidebar-muted" />
                </div>

                {/* Interactive Preview Tabs */}
                <div className="space-y-1" role="tablist" aria-label="Workspace preview views">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'briefing'}
                    onClick={() => setActiveTab('briefing')}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                      activeTab === 'briefing'
                        ? 'bg-sidebar-active text-on-sidebar-active'
                        : 'text-sidebar-muted hover:bg-sidebar-hover hover:text-on-sidebar'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Sparkles size={15} className="text-secondary-container" />
                      <span>Daily Briefing</span>
                    </span>
                    <span className="rounded bg-primary px-1.5 py-0.5 font-mono text-xs text-on-primary">
                      Voice
                    </span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'approvals'}
                    onClick={() => setActiveTab('approvals')}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                      activeTab === 'approvals'
                        ? 'bg-sidebar-active text-on-sidebar-active'
                        : 'text-sidebar-muted hover:bg-sidebar-hover hover:text-on-sidebar'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <ShieldCheck size={15} />
                      <span>Approval Queue</span>
                    </span>
                    <span className="rounded bg-sidebar-hover px-1.5 py-0.5 font-mono text-xs text-secondary-container">
                      Guard
                    </span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'telemetry'}
                    onClick={() => setActiveTab('telemetry')}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                      activeTab === 'telemetry'
                        ? 'bg-sidebar-active text-on-sidebar-active'
                        : 'text-sidebar-muted hover:bg-sidebar-hover hover:text-on-sidebar'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <BarChart3 size={15} />
                      <span>BI &amp; Telemetry</span>
                    </span>
                    <span className="font-mono text-xs text-secondary-container">MySQL 8</span>
                  </button>
                </div>
              </div>

              {/* 3D AI Orb Agent Status */}
              <div className="flex items-center gap-3 rounded-lg border border-sidebar-active bg-sidebar-hover p-3">
                <div className="ai-orb-stage shrink-0" aria-hidden="true">
                  <div className="ai-orb-float">
                    <div className="ai-orb-sphere h-10 w-10">
                      <div className="ai-orb-core" />
                      <div className="ai-orb-ring ai-orb-ring--primary">
                        <span className="ai-orb-satellite" />
                      </div>
                      <div className="ai-orb-ring ai-orb-ring--secondary" />
                    </div>
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-on-sidebar-active">
                    Orchestrator Online
                  </div>
                  <div className="font-mono text-xs text-secondary-container">
                    7 / 7 agents ready
                  </div>
                </div>
              </div>
            </aside>

            {/* Embedded Porcelain Workspace Stage */}
            <div className="flex flex-col justify-between gap-5 bg-surface p-6 lg:col-span-8 xl:col-span-9">
              {/* Stage Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant pb-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-on-surface">
                    Executive Command Center
                  </h2>
                  <p className="text-xs text-on-surface-variant">
                    Synchronized across Gmail, Google Calendar, Drive, Contacts &amp; MySQL 8
                  </p>
                </div>
                <span className="rounded-full bg-success-container px-3 py-1 text-xs font-medium text-on-success-container">
                  Approval Guard Active
                </span>
              </div>

              {/* Tab 1: Daily Briefing */}
              {activeTab === 'briefing' && (
                <div className="grid gap-4 md:grid-cols-12">
                  <div className="space-y-3 rounded-xl border border-outline-variant bg-surface-container-lowest p-4 md:col-span-7">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-on-surface">
                        Approval-Gated Outbound Draft
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          approvedPreview
                            ? 'bg-success-container text-on-success-container'
                            : 'bg-warning-container text-on-warning-container'
                        }`}
                      >
                        {approvedPreview ? 'Preview Approved' : 'Awaiting Sign-Off'}
                      </span>
                    </div>
                    <div className="space-y-1 rounded-lg border border-outline-variant bg-surface-container-low p-3">
                      <div className="text-xs font-semibold text-on-surface">
                        Customer Follow-Up Draft (Interactive Preview)
                      </div>
                      <p className="text-xs leading-relaxed text-on-surface-variant">
                        Every generated email reply or calendar invite pauses here until you review
                        the exact recipient, subject, and body.
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-on-surface-variant">
                        Communication + CRM Agents
                      </span>
                      <button
                        type="button"
                        onClick={() => setApprovedPreview((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary transition-colors hover:bg-primary-container"
                      >
                        <Check size={13} />
                        <span>{approvedPreview ? 'Reset Preview' : 'Approve & Send'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3 md:col-span-5">
                    <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
                      <div className="font-mono text-xs font-medium text-primary">
                        MEETING INTELLIGENCE
                      </div>
                      <div className="mt-1 text-xs font-semibold text-on-surface">
                        Pre-Call Briefs &amp; Transcripts
                      </div>
                      <p className="mt-1 text-xs text-on-surface-variant">
                        Extracts action items, decisions, and follow-up drafts from meeting notes.
                      </p>
                    </div>
                    <div className="flex items-center justify-between rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
                      <div>
                        <div className="font-mono text-xs text-on-surface-variant">
                          VOICE BRIEFING
                        </div>
                        <div className="mt-0.5 font-display text-sm font-semibold text-on-surface">
                          Spoken Login Summary
                        </div>
                      </div>
                      <span className="rounded-full bg-secondary-container px-2.5 py-0.5 text-xs font-medium text-on-secondary-container">
                        Web Speech
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 2: Approval Queue */}
              {activeTab === 'approvals' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
                    <div className="flex items-center gap-3">
                      <span className="grid h-8 w-8 place-items-center rounded-lg bg-secondary-container text-on-secondary-container">
                        <Mail size={15} />
                      </span>
                      <div>
                        <div className="text-xs font-semibold text-on-surface">
                          Gmail Send &amp; Reply Approval
                        </div>
                        <div className="text-xs text-on-surface-variant">
                          Bound to exact recipient, subject, and body with duplicate-send guard
                        </div>
                      </div>
                    </div>
                    <span className="rounded-full bg-warning-container px-2.5 py-0.5 text-xs font-medium text-on-warning-container">
                      Approval-Bound
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
                    <div className="flex items-center gap-3">
                      <span className="grid h-8 w-8 place-items-center rounded-lg bg-secondary-container text-on-secondary-container">
                        <CalendarPlus size={15} />
                      </span>
                      <div>
                        <div className="text-xs font-semibold text-on-surface">
                          Google Calendar &amp; Meet Scheduling
                        </div>
                        <div className="text-xs text-on-surface-variant">
                          Checks conflicts and requires explicit confirmation before creating events
                        </div>
                      </div>
                    </div>
                    <span className="rounded-full bg-warning-container px-2.5 py-0.5 text-xs font-medium text-on-warning-container">
                      ETag Guarded
                    </span>
                  </div>
                </div>
              )}

              {/* Tab 3: Telemetry */}
              {activeTab === 'telemetry' && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
                    <div className="text-xs text-on-surface-variant">Financial Tracking</div>
                    <div className="mt-1 font-display text-base font-semibold text-on-surface">
                      Currency-Safe
                    </div>
                    <p className="mt-1 text-xs text-on-surface-variant">
                      Real MySQL revenue &amp; expense logs without fabricated forecasts.
                    </p>
                  </div>
                  <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
                    <div className="text-xs text-on-surface-variant">CRM Pipeline</div>
                    <div className="mt-1 font-display text-base font-semibold text-on-surface">
                      Interaction History
                    </div>
                    <p className="mt-1 text-xs text-on-surface-variant">
                      Track leads, touchpoints, and Google Contacts matches per business.
                    </p>
                  </div>
                  <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
                    <div className="text-xs text-on-surface-variant">Live Web Research</div>
                    <div className="mt-1 font-display text-base font-semibold text-on-surface">
                      Tavily Citations
                    </div>
                    <p className="mt-1 text-xs text-on-surface-variant">
                      Source-backed competitor and market reports persisted to MySQL.
                    </p>
                  </div>
                </div>
              )}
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
              <article
                id="security"
                className="flex flex-col justify-between gap-5 rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 lg:col-span-5"
              >
                <div className="space-y-3">
                  <div className="grid h-9 w-9 place-items-center rounded-lg bg-secondary-container text-primary">
                    <ShieldCheck size={18} />
                  </div>
                  <h3 className="font-display text-base font-bold text-on-surface">
                    Approval-Gated Autonomy
                  </h3>
                  <p className="text-xs leading-relaxed text-on-surface-variant">
                    Agents prepare emails, calendar changes, and customer follow-ups—never sending
                    an external message without your explicit sign-off.
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-xl border border-warning/40 bg-warning-container p-3">
                  <span className="text-xs font-semibold text-on-warning-container">
                    External Send Approval Required
                  </span>
                  <span className="rounded-md bg-primary px-2.5 py-1 text-xs font-semibold text-on-primary">
                    Review &amp; Approve
                  </span>
                </div>
              </article>

              <article className="flex flex-col justify-between gap-5 rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 lg:col-span-4">
                <div className="space-y-3">
                  <div className="grid h-9 w-9 place-items-center rounded-lg bg-secondary-container text-primary">
                    <Calendar size={18} />
                  </div>
                  <h3 className="font-display text-base font-bold text-on-surface">
                    Calendar &amp; Meeting Briefs
                  </h3>
                  <p className="text-xs leading-relaxed text-on-surface-variant">
                    Detects overlapping calendar events, surfaces scheduling conflicts, and prepares
                    AI meeting briefs from connected context.
                  </p>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-outline-variant bg-surface-container-low p-3">
                  <span className="text-xs text-on-surface">Google Calendar + Meet</span>
                  <span className="font-mono text-xs text-primary">Conflict Check</span>
                </div>
              </article>

              <article
                id="multi-entity"
                className="flex flex-col justify-between gap-5 rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 lg:col-span-3"
              >
                <div className="space-y-3">
                  <div className="grid h-9 w-9 place-items-center rounded-lg bg-secondary-container text-primary">
                    <Building2 size={18} />
                  </div>
                  <h3 className="font-display text-base font-bold text-on-surface">Multi-Entity</h3>
                  <p className="text-xs leading-relaxed text-on-surface-variant">
                    Switch cleanly between operating companies with isolated permissions and records.
                  </p>
                </div>
                <div className="space-y-2">
                  <div className="rounded-lg border border-primary bg-surface-container-low px-3 py-1.5 text-xs font-semibold text-primary">
                    Scoped Per Business
                  </div>
                  <div className="rounded-lg border border-outline-variant bg-surface-container-low px-3 py-1.5 text-xs text-on-surface-variant">
                    Encrypted OAuth Tokens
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
          <div className="flex items-center gap-5 font-mono text-xs text-outline">
            <span>Argon2 + JWT</span>
            <span>Multi-Provider AI</span>
            <span>&copy; 2026 LifeOS</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
