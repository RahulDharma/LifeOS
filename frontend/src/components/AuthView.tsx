import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  Leaf,
  Loader2,
  Lock,
  Mail,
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

export function AuthView({
  onAuthenticated,
  sessionNotice,
  initialMode = 'login',
  onBackToHome,
}: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode)
  const [isTransitioning, setIsTransitioning] = useState(false)
  const transitionTimerRef = useRef<number | null>(null)

  // Sign In state
  const [loginEmail, setLoginEmail] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [showLoginPassword, setShowLoginPassword] = useState(false)
  const [forgotNotice, setForgotNotice] = useState(false)

  // Sign Up state
  const [fullName, setFullName] = useState('')
  const [regEmail, setRegEmail] = useState('')
  const [businessName, setBusinessName] = useState('')
  const [regPassword, setRegPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showRegPassword, setShowRegPassword] = useState(false)
  const [acceptedTerms, setAcceptedTerms] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current)
      }
    }
  }, [])

  function switchMode(nextMode: 'login' | 'register') {
    if (nextMode === mode || submitting) return
    setError(null)
    setForgotNotice(false)
    setIsTransitioning(true)
    setMode(nextMode)
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current)
    }
    transitionTimerRef.current = window.setTimeout(() => {
      setIsTransitioning(false)
      transitionTimerRef.current = null
    }, 680)
  }

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (isTransitioning || submitting) return
    setError(null)
    setSubmitting(true)
    try {
      const response = await login(loginEmail.trim(), loginPassword)
      onAuthenticated(response)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleRegisterSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (isTransitioning || submitting) return
    setError(null)

    if (regPassword !== confirmPassword) {
      setError('Passwords do not match. Please re-enter your password.')
      return
    }
    if (!acceptedTerms) {
      setError('Please accept the Terms of Service and Privacy Policy to continue.')
      return
    }

    setSubmitting(true)
    try {
      const response = await register({
        email: regEmail.trim(),
        full_name: fullName.trim(),
        password: regPassword,
        business_name: businessName.trim() || 'My Executive Workspace',
      })
      onAuthenticated(response)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed')
    } finally {
      setSubmitting(false)
    }
  }

  const isSignUp = mode === 'register'

  return (
    <div className="flex min-h-screen flex-col justify-between bg-surface px-4 py-6 text-on-surface sm:px-6 lg:px-10">
      {/* Top Navigation Bar */}
      <header className="mx-auto flex w-full max-w-[1040px] flex-wrap items-center justify-between gap-3">
        {onBackToHome ? (
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant transition-colors hover:text-primary"
          >
            <ArrowLeft size={15} strokeWidth={1.5} />
            <span>Back to LifeOS overview</span>
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <div className="grid h-7 w-7 place-items-center rounded bg-sidebar text-on-sidebar">
              <Leaf size={14} />
            </div>
            <span className="font-display text-sm font-semibold text-on-surface">LifeOS</span>
          </div>
        )}

        <div className="flex items-center gap-3">
          {/* Quick Mode Switch Pill */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="inline-flex rounded-full border border-outline-variant bg-surface-container-lowest p-0.5 shadow-2xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!isSignUp}
              onClick={() => switchMode('login')}
              className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-all duration-300 ${
                !isSignUp
                  ? 'bg-primary text-on-primary shadow-2xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isSignUp}
              onClick={() => switchMode('register')}
              className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-all duration-300 ${
                isSignUp
                  ? 'bg-primary text-on-primary shadow-2xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Create Account
            </button>
          </div>

          <span className="hidden items-center gap-1.5 rounded-full bg-success-container px-2.5 py-1 text-xs font-medium text-on-success-container sm:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
            <span>Auth Service Online</span>
          </span>
        </div>
      </header>

      {/* Main Centered Dual Sliding Card */}
      <main className="mx-auto my-auto w-full max-w-[1000px] py-6">
        <div className="relative overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest shadow-[0_24px_64px_-16px_rgba(11,25,44,0.12)] lg:min-h-[600px]">
          {/* Mobile Compact Header (< lg) */}
          <div className="space-y-3 border-b border-sidebar-hover bg-sidebar p-5 text-on-sidebar lg:hidden">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="grid h-7 w-7 place-items-center rounded bg-sidebar-active text-on-sidebar-active">
                  <Leaf size={14} />
                </div>
                <span className="font-display text-base font-semibold text-on-sidebar-active">
                  LifeOS
                </span>
              </div>
              <span className="rounded-full bg-sidebar-active px-2 py-0.5 font-mono text-xs text-sidebar-muted">
                v2.4
              </span>
            </div>
            <div>
              <h1 className="font-display text-lg font-semibold text-on-sidebar-active">
                {isSignUp
                  ? 'Start managing your business intelligently.'
                  : 'Welcome back to LifeOS'}
              </h1>
              <p className="mt-0.5 text-xs text-sidebar-muted">
                {isSignUp
                  ? 'One assistant. Your entire business day.'
                  : 'Your business. One intelligent assistant.'}
              </p>
            </div>
          </div>

          {/* Forms Grid */}
          <div className="grid lg:min-h-[600px] lg:grid-cols-2">
            {/* LEFT HALF: Sign In Form */}
            <div
              aria-hidden={isSignUp}
              className={`flex flex-col justify-center p-6 sm:p-10 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isSignUp
                  ? 'hidden pointer-events-none opacity-0 lg:flex lg:-translate-x-6'
                  : 'flex opacity-100 lg:translate-x-0'
              }`}
            >
              <div className="mx-auto w-full max-w-sm space-y-5">
                <div className="space-y-1.5">
                  <span className="inline-flex rounded-full bg-secondary-container px-2.5 py-0.5 text-xs font-medium text-on-secondary-container">
                    Returning Executive
                  </span>
                  <h2 className="font-display text-2xl font-semibold tracking-tight text-on-surface">
                    Sign in to LifeOS
                  </h2>
                  <p className="text-sm text-on-surface-variant">
                    Access your executive briefing, unified inbox, and LangGraph agents.
                  </p>
                </div>

                {sessionNotice && !isSignUp && (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning-container p-3 text-xs text-on-warning-container"
                  >
                    <AlertCircle size={15} className="mt-0.5 shrink-0 text-warning" />
                    <span>{sessionNotice}</span>
                  </div>
                )}

                {error && !isSignUp && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-error/30 bg-error-container p-3 text-xs text-on-error-container"
                  >
                    <AlertCircle size={15} className="mt-0.5 shrink-0 text-error" />
                    <span>{error}</span>
                  </div>
                )}

                {forgotNotice && (
                  <div className="rounded-lg border border-outline-variant bg-surface-container-low p-3 text-xs text-on-surface-variant">
                    Password resets are managed by your workspace administrator or via backend
                    account recovery.
                  </div>
                )}

                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  <label className="block space-y-1.5">
                    <span className="block text-xs font-medium text-on-surface">Work email</span>
                    <div className="relative flex items-center">
                      <Mail
                        size={15}
                        className="pointer-events-none absolute left-3 text-on-surface-variant"
                        aria-hidden="true"
                      />
                      <input
                        type="email"
                        required
                        tabIndex={isSignUp ? -1 : 0}
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="name@company.com"
                        className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest py-2.5 pr-3 pl-9 text-sm text-on-surface placeholder-outline outline-none transition-colors focus:border-primary focus:ring-1 focus:ring-primary"
                      />
                    </div>
                  </label>

                  <label className="block space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-on-surface">Password</span>
                      <button
                        type="button"
                        tabIndex={isSignUp ? -1 : 0}
                        onClick={() => setForgotNotice((v) => !v)}
                        className="text-xs font-medium text-primary hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative flex items-center">
                      <Lock
                        size={15}
                        className="pointer-events-none absolute left-3 text-on-surface-variant"
                        aria-hidden="true"
                      />
                      <input
                        type={showLoginPassword ? 'text' : 'password'}
                        required
                        tabIndex={isSignUp ? -1 : 0}
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest py-2.5 pr-10 pl-9 text-sm text-on-surface placeholder-outline outline-none transition-colors focus:border-primary focus:ring-1 focus:ring-primary"
                      />
                      <button
                        type="button"
                        tabIndex={isSignUp ? -1 : 0}
                        onClick={() => setShowLoginPassword((v) => !v)}
                        aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 text-on-surface-variant hover:text-on-surface"
                      >
                        {showLoginPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </label>

                  <button
                    type="submit"
                    tabIndex={isSignUp ? -1 : 0}
                    disabled={submitting || isTransitioning}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary shadow-2xs transition-colors hover:bg-primary-container disabled:opacity-50"
                  >
                    {submitting && !isSignUp ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <>
                        <span>Sign in to LifeOS</span>
                        <ArrowRight size={15} />
                      </>
                    )}
                  </button>
                </form>

                <p className="text-center text-xs text-on-surface-variant">
                  Don&apos;t have an account?{' '}
                  <button
                    type="button"
                    tabIndex={isSignUp ? -1 : 0}
                    onClick={() => switchMode('register')}
                    className="font-semibold text-primary hover:underline"
                  >
                    Sign Up
                  </button>
                </p>
              </div>
            </div>

            {/* RIGHT HALF: Sign Up Form */}
            <div
              aria-hidden={!isSignUp}
              className={`flex flex-col justify-center p-6 sm:p-10 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                !isSignUp
                  ? 'hidden pointer-events-none opacity-0 lg:flex lg:translate-x-6'
                  : 'flex opacity-100 lg:translate-x-0'
              }`}
            >
              <div className="mx-auto w-full max-w-sm space-y-4">
                <div className="space-y-1">
                  <span className="inline-flex rounded-full bg-secondary-container px-2.5 py-0.5 text-xs font-medium text-on-secondary-container">
                    New Workspace
                  </span>
                  <h2 className="font-display text-2xl font-semibold tracking-tight text-on-surface">
                    Create your account
                  </h2>
                  <p className="text-sm text-on-surface-variant">
                    Launch an isolated executive workspace for your business.
                  </p>
                </div>

                {error && isSignUp && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-error/30 bg-error-container p-3 text-xs text-on-error-container"
                  >
                    <AlertCircle size={15} className="mt-0.5 shrink-0 text-error" />
                    <span>{error}</span>
                  </div>
                )}

                <form onSubmit={handleRegisterSubmit} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block space-y-1">
                      <span className="block text-xs font-medium text-on-surface">Full name</span>
                      <input
                        type="text"
                        required
                        minLength={2}
                        tabIndex={!isSignUp ? -1 : 0}
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Your full name"
                        className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder-outline outline-none transition-colors focus:border-primary focus:ring-1 focus:ring-primary"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="block text-xs font-medium text-on-surface">
                        Company / Workspace
                      </span>
                      <input
                        type="text"
                        required
                        minLength={2}
                        tabIndex={!isSignUp ? -1 : 0}
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        placeholder="Workspace name"
                        className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder-outline outline-none transition-colors focus:border-primary focus:ring-1 focus:ring-primary"
                      />
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="block text-xs font-medium text-on-surface">Work email</span>
                    <div className="relative flex items-center">
                      <Mail
                        size={15}
                        className="pointer-events-none absolute left-3 text-on-surface-variant"
                        aria-hidden="true"
                      />
                      <input
                        type="email"
                        required
                        tabIndex={!isSignUp ? -1 : 0}
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="name@company.com"
                        className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest py-2 pr-3 pl-9 text-sm text-on-surface placeholder-outline outline-none transition-colors focus:border-primary focus:ring-1 focus:ring-primary"
                      />
                    </div>
                  </label>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block space-y-1">
                      <span className="block text-xs font-medium text-on-surface">Password</span>
                      <div className="relative flex items-center">
                        <input
                          type={showRegPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          tabIndex={!isSignUp ? -1 : 0}
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="Min 8 chars"
                          className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest py-2 pr-8 pl-3 text-sm text-on-surface placeholder-outline outline-none transition-colors focus:border-primary focus:ring-1 focus:ring-primary"
                        />
                        <button
                          type="button"
                          tabIndex={!isSignUp ? -1 : 0}
                          onClick={() => setShowRegPassword((v) => !v)}
                          aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 text-on-surface-variant hover:text-on-surface"
                        >
                          {showRegPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                      </div>
                    </label>

                    <label className="block space-y-1">
                      <span className="block text-xs font-medium text-on-surface">
                        Confirm password
                      </span>
                      <input
                        type={showRegPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        tabIndex={!isSignUp ? -1 : 0}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repeat password"
                        className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder-outline outline-none transition-colors focus:border-primary focus:ring-1 focus:ring-primary"
                      />
                    </label>
                  </div>

                  <label className="flex cursor-pointer items-start gap-2 pt-1 text-xs text-on-surface-variant">
                    <input
                      type="checkbox"
                      tabIndex={!isSignUp ? -1 : 0}
                      checked={acceptedTerms}
                      onChange={(e) => setAcceptedTerms(e.target.checked)}
                      className="mt-0.5 rounded border-outline text-primary focus:ring-primary"
                    />
                    <span>
                      I accept the workspace Terms of Service and Privacy Policy for isolated
                      business data.
                    </span>
                  </label>

                  <button
                    type="submit"
                    tabIndex={!isSignUp ? -1 : 0}
                    disabled={submitting || isTransitioning}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary shadow-2xs transition-colors hover:bg-primary-container disabled:opacity-50"
                  >
                    {submitting && isSignUp ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <>
                        <span>Create Executive Account</span>
                        <ArrowRight size={15} />
                      </>
                    )}
                  </button>
                </form>

                <p className="text-center text-xs text-on-surface-variant">
                  Already have an account?{' '}
                  <button
                    type="button"
                    tabIndex={!isSignUp ? -1 : 0}
                    onClick={() => switchMode('login')}
                    className="font-semibold text-primary hover:underline"
                  >
                    Sign In
                  </button>
                </p>
              </div>
            </div>
          </div>

          {/* DESKTOP SLIDING OVERLAY BRANDING PANEL (Midnight Navy + 3D AI Orb) */}
          <div
            className={`hidden lg:flex lg:flex-col lg:justify-between absolute inset-y-0 left-0 z-20 w-1/2 bg-sidebar p-10 text-on-sidebar transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isSignUp ? 'translate-x-0' : 'translate-x-full'
            }`}
          >
            {/* Brand Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="grid h-8 w-8 place-items-center rounded border border-sidebar-muted/30 bg-sidebar-active text-on-sidebar-active">
                  <Leaf size={15} strokeWidth={1.6} />
                </div>
                <span className="font-display text-base font-semibold text-on-sidebar-active">
                  LifeOS
                </span>
              </div>
              <span className="rounded-full bg-sidebar-active px-2.5 py-0.5 font-mono text-xs text-sidebar-muted">
                v2.4
              </span>
            </div>

            {/* 3D AI Orb + Dynamic Messaging */}
            <div className="my-auto space-y-6">
              <div className="ai-orb-stage relative flex h-16 w-16 items-center justify-center">
                <div className="ai-orb-float relative flex h-12 w-12 items-center justify-center">
                  <div className="ai-orb-ring ai-orb-ring--secondary" aria-hidden="true" />
                  <div className="ai-orb-ring ai-orb-ring--primary" aria-hidden="true">
                    <span className="ai-orb-satellite" />
                  </div>
                  <div className="ai-orb-sphere flex h-12 w-12 items-center justify-center">
                    <div className="ai-orb-core" aria-hidden="true" />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <h2 className="font-display text-2xl font-semibold tracking-tight text-on-sidebar-active">
                  {isSignUp
                    ? 'Start managing your business intelligently.'
                    : 'New to LifeOS?'}
                </h2>
                <p className="max-w-sm text-sm leading-relaxed text-sidebar-muted">
                  {isSignUp
                    ? 'One assistant. Your entire business day. Sign in anytime if you already have a workspace.'
                    : 'Launch an isolated executive workspace with 7 specialized AI agents and Approval Guard.'}
                </p>
              </div>

              <button
                type="button"
                disabled={submitting || isTransitioning}
                onClick={() => switchMode(isSignUp ? 'login' : 'register')}
                className="inline-flex items-center gap-2 rounded-lg border border-sidebar-muted/35 bg-sidebar-active px-4 py-2 text-xs font-semibold text-on-sidebar-active transition-colors hover:bg-sidebar-hover disabled:opacity-50"
              >
                <span>{isSignUp ? 'Sign In' : 'Create Account'}</span>
                <ArrowRight size={14} />
              </button>
            </div>

            {/* Bottom Feature Pills */}
            <div className="flex flex-wrap gap-2 pt-4">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sidebar-muted/25 bg-sidebar-hover px-3 py-1 text-xs text-on-sidebar">
                <Sparkles size={12} className="text-secondary-container" />7 AI Agents
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sidebar-muted/25 bg-sidebar-hover px-3 py-1 text-xs text-on-sidebar">
                <ShieldCheck size={12} className="text-secondary-container" />
                Approval Guard
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sidebar-muted/25 bg-sidebar-hover px-3 py-1 text-xs text-on-sidebar">
                <Building2 size={12} className="text-secondary-container" />
                Isolated Workspaces
              </span>
            </div>
          </div>
        </div>
      </main>

      {/* Bottom Security Footer */}
      <footer className="mx-auto flex w-full max-w-[1040px] flex-wrap items-center justify-between gap-2 border-t border-outline-variant pt-4 text-xs text-on-surface-variant">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck size={14} className="text-primary" />
          Argon2 password hashing · JWT session protection · Business isolation
        </span>
        <span className="font-mono">TLS 1.3 · MySQL 8</span>
      </footer>
    </div>
  )
}
