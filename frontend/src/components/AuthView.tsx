import { useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  Bot,
  CalendarCheck,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { login, register } from '../api/client'
import type { TokenResponse } from '../types/lifeos'

interface AuthViewProps {
  onAuthenticated: (auth: TokenResponse) => void
  sessionNotice?: string | null
  initialMode?: 'login' | 'register'
  onBackToHome?: () => void
}

const HIGHLIGHTS = [
  {
    icon: Bot,
    title: '7 Specialized LangGraph Agents',
    desc: 'Executive, Communication, Calendar, CRM, BI, Research, and Marketing working under one orchestrator.',
  },
  {
    icon: ShieldCheck,
    title: 'Human-in-the-Loop Approval Guard',
    desc: 'External emails, calendar bookings, and sensitive operations are always gated for your explicit approval.',
  },
  {
    icon: CalendarCheck,
    title: 'Multi-Business Isolation',
    desc: 'Dedicated MySQL 8 workspaces with Argon2 + JWT security per company.',
  },
]

export function AuthView({
  onAuthenticated,
  sessionNotice,
  initialMode = 'login',
  onBackToHome,
}: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [businessName, setBusinessName] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      const response =
        mode === 'login'
          ? await login(email.trim(), password)
          : await register({
              email: email.trim(),
              full_name: fullName.trim(),
              password,
              business_name: businessName.trim() || 'My Executive Workspace',
            })
      onAuthenticated(response)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-8 sm:px-6 lg:px-10">
      <div className="animate-fade-up grid w-full max-w-5xl overflow-hidden rounded-3xl border border-outline-variant bg-surface-container-low shadow-[0_32px_100px_rgba(0,0,0,0.65)] lg:grid-cols-[1.1fr_1fr]">
        {/* Left: Executive Brand Showcase */}
        <div className="relative hidden flex-col justify-between border-r border-outline-variant bg-[radial-gradient(circle_at_20%_20%,rgba(242,184,128,0.12),transparent_60%),#110D0B] p-10 lg:flex">
          <div>
            <div className="inline-flex items-center gap-2.5">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-primary-container text-on-primary-container shadow-[0_0_28px_rgba(242,184,128,0.2)]">
                <Sparkles size={19} />
              </div>
              <div>
                <span className="font-display text-xl font-bold tracking-tight text-on-surface">
                  LifeOS
                </span>
                <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-outline">
                  Executive Intelligence
                </span>
              </div>
            </div>

            <h2 className="mt-10 font-display text-3xl font-bold leading-[1.15] tracking-tight text-on-surface">
              One AI Assistant to{' '}
              <span className="text-primary-container">Manage Your Business Day.</span>
            </h2>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-on-surface-variant">
              Delegate daily briefings, task prioritization, customer follow-ups, and executive
              research to a unified multi-agent command center.
            </p>
          </div>

          <div className="mt-10 space-y-4">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3.5 rounded-2xl border border-outline-variant bg-surface-container-low/80 p-3.5 transition-colors hover:border-outline"
                >
                  <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface-container-high text-primary-container">
                    <Icon size={16} />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-on-surface">{item.title}</div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-outline">{item.desc}</p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Right: Auth Form */}
        <div className="flex flex-col justify-center p-7 sm:p-10">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary-container text-on-primary-container">
              <Sparkles size={18} />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold tracking-tight text-on-surface">
                LifeOS
              </h1>
              <p className="text-[11px] text-outline">
                One AI Assistant to Manage Your Business Day.
              </p>
            </div>
          </div>

          <div className="mt-6 lg:mt-0">
            {onBackToHome && (
              <button
                type="button"
                onClick={onBackToHome}
                className="mb-4 text-[11px] font-semibold text-primary-container hover:text-primary"
              >
                ← Back to LifeOS overview
              </button>
            )}
            <h2 className="font-display text-xl font-bold tracking-tight text-on-surface">
              {mode === 'login' ? 'Welcome back' : 'Create your workspace'}
            </h2>
            <p className="mt-1 text-xs text-outline">
              {mode === 'login'
                ? 'Sign in to access your executive command center.'
                : 'Set up your founder account and first business workspace.'}
            </p>
          </div>

          <div className="mt-5 grid grid-cols-2 rounded-xl border border-outline-variant bg-surface-container-lowest p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login')
                setError(null)
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition-all ${
                mode === 'login'
                  ? 'bg-surface-container-high text-primary shadow-xs'
                  : 'text-outline hover:text-on-surface'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register')
                setError(null)
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition-all ${
                mode === 'register'
                  ? 'bg-surface-container-high text-primary shadow-xs'
                  : 'text-outline hover:text-on-surface'
              }`}
            >
              Create Account
            </button>
          </div>

          {sessionNotice && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-warning/30 bg-warning-container p-3 text-xs text-on-warning-container">
              <AlertCircle size={15} className="mt-0.5 shrink-0 text-warning" />
              <span>{sessionNotice}</span>
            </div>
          )}

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-error/30 bg-error-container p-3 text-xs text-on-error-container">
              <AlertCircle size={15} className="mt-0.5 shrink-0 text-error" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
            {mode === 'register' && (
              <>
                <div>
                  <label className="mb-1.5 block text-[11px] font-semibold text-on-surface-variant">
                    Full name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alex Mercer"
                    className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5 text-xs text-on-surface placeholder-outline outline-none transition-colors focus:border-primary-container"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[11px] font-semibold text-on-surface-variant">
                    Business / Workspace name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="Northstar Ventures"
                    className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5 text-xs text-on-surface placeholder-outline outline-none transition-colors focus:border-primary-container"
                  />
                </div>
              </>
            )}

            <div>
              <label className="mb-1.5 block text-[11px] font-semibold text-on-surface-variant">
                Work email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="founder@company.com"
                className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5 text-xs text-on-surface placeholder-outline outline-none transition-colors focus:border-primary-container"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-semibold text-on-surface-variant">
                Password
              </label>
              <input
                type="password"
                required
                minLength={mode === 'register' ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
                className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5 text-xs text-on-surface placeholder-outline outline-none transition-colors focus:border-primary-container"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-primary-container px-4 py-2.5 text-xs font-bold text-on-primary-container shadow-[0_6px_24px_rgba(242,184,128,0.22)] transition-all hover:bg-primary active:scale-[0.99] disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <>
                  <span>{mode === 'login' ? 'Sign in to LifeOS' : 'Create Executive Account'}</span>
                  <ArrowRight size={15} />
                </>
              )}
            </button>
          </form>

          <div className="mt-6 flex items-center justify-center gap-1.5 text-[10px] text-outline">
            <Lock size={12} className="text-primary-container" />
            <span>Argon2 password hashing · JWT session protection · Business isolation</span>
          </div>
        </div>
      </div>
    </div>
  )
}
