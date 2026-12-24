import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Activity,
  AlertCircle,
  CalendarDays,
  CheckSquare,
  Inbox,
  RefreshCw,
  Sparkles,
} from 'lucide-react'
import {
  clearSessionStorage,
  createTask,
  deleteConversation,
  getAIModels,
  getAIProviders,
  getBriefingPreferences,
  getConversationDetail,
  getDashboardOverview,
  getExecutiveBriefing,
  getGoogleCalendarStatus,
  getHealth,
  getMe,
  getStoredBusinessId,
  getStoredTokens,
  listConversations,
  listGoogleCalendarEvents,
  runOrchestrator,
  saveBriefingPreferences,
  setSessionExpiredHandler,
  setStoredBusinessId,
  toggleTask,
} from './api/client'
import { AssistantPanel } from './components/AssistantPanel'
import { AuthView } from './components/AuthView'
import { ExecutiveBriefingPanel } from './components/ExecutiveBriefingPanel'
import { LandingView } from './components/LandingView'
import { MetricCard } from './components/MetricCard'
import {
  BusinessPulsePanel,
  EmailsPanel,
  FollowUpsPanel,
  MeetingsPanel,
  RecommendationsPanel,
  TasksPanel,
} from './components/OverviewWidgets'
import { SectionViews } from './components/SectionViews'
import { Sidebar } from './components/Sidebar'
import { Topbar } from './components/Topbar'
import { useSpeechSynthesis } from './hooks/useSpeechSynthesis'
import type {
  AIModelInfo,
  AIProviderInfo,
  AuthUser,
  BriefingPreferences,
  Business,
  ChatMessage,
  ConversationSummary,
  DashboardOverviewResponse,
  ExecutiveBriefingResponse,
  HealthResponse,
  NavSectionId,
  TokenResponse,
} from './types/lifeos'

const METRIC_ICONS: Record<string, React.ReactNode> = {
  'open-tasks': <CheckSquare size={16} />,
  meetings: <CalendarDays size={16} />,
  emails: <Inbox size={16} />,
  pulse: <Activity size={16} />,
}

export default function App() {
  const [authChecking, setAuthChecking] = useState(true)
  const [user, setUser] = useState<AuthUser | null>(null)
  const [businesses, setBusinesses] = useState<Business[]>([])
  const [activeBusinessId, setActiveBusinessId] = useState<string | null>(getStoredBusinessId())
  const [sessionNotice, setSessionNotice] = useState<string | null>(null)
  const [oauthNotice, setOauthNotice] = useState<string | null>(null)
  const [authScreen, setAuthScreen] = useState<'login' | 'register' | null>(null)

  const [activeSection, setActiveSection] = useState<NavSectionId>('overview')
  const [mobileOpen, setMobileOpen] = useState(false)

  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [healthError, setHealthError] = useState(false)

  const [overview, setOverview] = useState<DashboardOverviewResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Phase 3: AI Intelligence Engine state
  const [providers, setProviders] = useState<AIProviderInfo[]>([])
  const [models, setModels] = useState<AIModelInfo[]>([])
  const [activeProvider, setActiveProvider] = useState<string>('gemini')
  const [activeModel, setActiveModel] = useState<string>('gemini-2.5-flash')
  const [conversations, setConversations] = useState<ConversationSummary[]>([])
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [sending, setSending] = useState(false)
  const [quickPrompt, setQuickPrompt] = useState('')
  const quickAskInputRef = useRef<HTMLInputElement | null>(null)

  // Daily Executive Briefing & Voice Output state
  const [briefing, setBriefing] = useState<ExecutiveBriefingResponse | null>(null)
  const [briefingPrefs, setBriefingPrefs] = useState<BriefingPreferences>({
    auto_play_on_login: false,
    voice_name: null,
    speech_rate: 1.0,
    briefing_length: 'concise',
  })
  const justLoggedInRef = useRef(false)
  const speech = useSpeechSynthesis()

  const handleLogout = useCallback((notice?: string) => {
    speech.stop()
    justLoggedInRef.current = false
    clearSessionStorage()
    setUser(null)
    setBusinesses([])
    setActiveBusinessId(null)
    setOverview(null)
    setBriefing(null)
    setConversations([])
    setActiveConversationId(null)
    setMessages([])
    setSessionNotice(notice ?? null)
  }, [speech])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const gmailParam = params.get('gmail')
    const calendarParam = params.get('calendar')
    const driveParam = params.get('drive')
    if (gmailParam === 'connected') {
      const email = params.get('email')
      setOauthNotice(email ? `Gmail connected: ${email}` : 'Gmail connected successfully.')
      setActiveSection('inbox')
      window.history.replaceState({}, '', window.location.pathname)
    } else if (gmailParam === 'error') {
      const reason = params.get('reason') || 'authorization_failed'
      setOauthNotice(`Gmail connection failed (${reason}).`)
      setActiveSection('integrations')
      window.history.replaceState({}, '', window.location.pathname)
    } else if (calendarParam === 'connected') {
      const email = params.get('email')
      setOauthNotice(
        email ? `Google Calendar connected: ${email}` : 'Google Calendar connected successfully.',
      )
      setActiveSection('calendar')
      window.history.replaceState({}, '', window.location.pathname)
    } else if (calendarParam === 'error') {
      const reason = params.get('reason') || 'authorization_failed'
      setOauthNotice(`Google Calendar connection failed (${reason}).`)
      setActiveSection('integrations')
      window.history.replaceState({}, '', window.location.pathname)
    } else if (driveParam === 'connected') {
      const email = params.get('email')
      setOauthNotice(
        email ? `Google Drive connected: ${email}` : 'Google Drive connected successfully.',
      )
      setActiveSection('research')
      window.history.replaceState({}, '', window.location.pathname)
    } else if (driveParam === 'error') {
      const reason = params.get('reason') || 'authorization_failed'
      setOauthNotice(`Google Drive connection failed (${reason}).`)
      setActiveSection('integrations')
      window.history.replaceState({}, '', window.location.pathname)
    } else if (params.get('contacts') === 'connected') {
      const email = params.get('email')
      setOauthNotice(
        email ? `Google Contacts connected: ${email}` : 'Google Contacts connected successfully.',
      )
      setActiveSection('customers')
      window.history.replaceState({}, '', window.location.pathname)
    } else if (params.get('contacts') === 'error') {
      const reason = params.get('reason') || 'authorization_failed'
      setOauthNotice(`Google Contacts connection failed (${reason}).`)
      setActiveSection('integrations')
      window.history.replaceState({}, '', window.location.pathname)
    }
  }, [])

  useEffect(() => {
    setSessionExpiredHandler(() => {
      handleLogout('Your session expired. Please sign in again.')
    })
    return () => setSessionExpiredHandler(null)
  }, [handleLogout])

  useEffect(() => {
    const { accessToken } = getStoredTokens()
    if (!accessToken) {
      setAuthChecking(false)
      return
    }

    getMe()
      .then((me) => {
        setUser(me.user)
        setBusinesses(me.businesses)
        const storedId = getStoredBusinessId()
        const validId =
          me.businesses.find((b) => b.id === storedId)?.id ?? me.businesses[0]?.id ?? null
        setActiveBusinessId(validId)
        if (validId) setStoredBusinessId(validId)
      })
      .catch(() => {
        clearSessionStorage()
      })
      .finally(() => setAuthChecking(false))
  }, [])

  const loadWorkspace = useCallback(async () => {
    if (!user) return
    setLoading(true)
    setError(null)
    try {
      const [healthRes, overviewRes, providersRes, modelsRes, convsRes, calStatus, briefingRes, prefsRes] =
        await Promise.all([
          getHealth().catch(() => null),
          getDashboardOverview(activeBusinessId),
          getAIProviders().catch(() => []),
          getAIModels().catch(() => []),
          listConversations(activeBusinessId).catch(() => []),
          getGoogleCalendarStatus(activeBusinessId).catch(() => null),
          getExecutiveBriefing(undefined, activeBusinessId).catch(() => null),
          getBriefingPreferences(activeBusinessId).catch(() => null),
        ])
      if (healthRes) {
        setHealth(healthRes)
        setHealthError(false)
      } else {
        setHealthError(true)
      }
      let mergedOverview = overviewRes
      if (calStatus?.connected) {
        const calEvents = await listGoogleCalendarEvents(
          { today_only: true, max_results: 8 },
          activeBusinessId,
        ).catch(() => null)
        if (calEvents) {
          mergedOverview = {
            ...overviewRes,
            meetings: calEvents.events.map((ev) => ({
              id: ev.id,
              title: ev.title,
              time_range: ev.all_day
                ? 'All day'
                : `${new Date(ev.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} – ${new Date(ev.end_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
              participants: ev.attendees.map((a) => a.display_name || a.email),
              location: ev.location || 'Google Calendar',
              status: ev.has_conflict ? 'conflict' : 'confirmed',
              brief: ev.has_conflict ? 'Overlapping Google Calendar event detected' : 'Synced from Google Calendar',
            })),
          }
        }
      }
      setOverview(mergedOverview)
      if (briefingRes) setBriefing(briefingRes)
      if (prefsRes) setBriefingPrefs(prefsRes)

      if (
        justLoggedInRef.current &&
        briefingRes &&
        prefsRes?.auto_play_on_login
      ) {
        const sessionKey = `lifeos_briefing_played_${user.id}_${mergedOverview.business_id}`
        if (sessionStorage.getItem(sessionKey) !== '1') {
          sessionStorage.setItem(sessionKey, '1')
          justLoggedInRef.current = false
          speech.play(briefingRes.spoken_script, {
            voiceName: prefsRes.voice_name,
            rate: prefsRes.speech_rate,
            isAutoPlay: true,
          })
        }
      }

      setProviders(providersRes)
      setModels(modelsRes)
      setConversations(convsRes)

      const defaultProv = providersRes.find((p) => p.is_default) ?? providersRes[0]
      if (defaultProv) {
        setActiveProvider(defaultProv.id)
        setActiveModel(defaultProv.default_model)
      }
    } catch (err) {
      setHealthError(true)
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to reach LifeOS backend. Make sure FastAPI is running on port 8000.',
      )
    } finally {
      setLoading(false)
    }
  }, [user, activeBusinessId])

  useEffect(() => {
    void loadWorkspace()
  }, [loadWorkspace])

  function handleAuthenticated(auth: TokenResponse) {
    setSessionNotice(null)
    justLoggedInRef.current = true
    const firstBizId = auth.businesses[0]?.id ?? null
    if (firstBizId) {
      sessionStorage.removeItem(`lifeos_briefing_played_${auth.user.id}_${firstBizId}`)
    }
    setUser(auth.user)
    setBusinesses(auth.businesses)
    setActiveBusinessId(firstBizId)
    if (firstBizId) setStoredBusinessId(firstBizId)
  }

  async function handleSaveBriefingPreferences(nextPrefs: BriefingPreferences) {
    const saved = await saveBriefingPreferences(nextPrefs, activeBusinessId)
    setBriefingPrefs(saved)
    const updatedBriefing = await getExecutiveBriefing(saved.briefing_length, activeBusinessId).catch(
      () => null,
    )
    if (updatedBriefing) setBriefing(updatedBriefing)
  }

  useEffect(() => {
    if (activeSection !== 'overview') {
      speech.stop()
    }
  }, [activeSection, speech])

  function handleSelectBusiness(businessId: string) {
    setActiveBusinessId(businessId)
    setStoredBusinessId(businessId)
    setActiveConversationId(null)
    setMessages([])
  }

  function handleSelectProvider(providerId: string) {
    setActiveProvider(providerId)
    const providerInfo = providers.find((p) => p.id === providerId)
    if (providerInfo) {
      setActiveModel(providerInfo.default_model)
    }
  }

  function handleNewConversation() {
    setActiveConversationId(null)
    setMessages([])
  }

  async function handleSelectConversation(conversationId: string) {
    const detail = await getConversationDetail(conversationId, activeBusinessId)
    setActiveConversationId(detail.conversation.id)
    setMessages(
      detail.messages
        .filter((m) => m.role !== 'system')
        .map((m) => {
          const meta = m.metadata_json
          const hasOrchestration = m.role === 'assistant' && meta?.execution_id
          return {
            id: m.id,
            role: m.role === 'assistant' ? 'assistant' : 'user',
            content: m.content,
            timestamp: new Date(m.created_at).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            }),
            orchestrationMeta: hasOrchestration
              ? {
                  execution_id: meta!.execution_id!,
                  intent: meta?.intent ?? 'unknown',
                  intent_confidence: meta?.intent_confidence ?? 0.8,
                  intent_explanation: meta?.intent_explanation ?? '',
                  complexity: meta?.complexity ?? 'simple',
                  requires_planning: meta?.requires_planning ?? false,
                  execution_plan: meta?.execution_plan ?? [],
                  agent_results: meta?.agent_results ?? [],
                  selected_agents: meta?.selected_agents ?? ['executive_assistant'],
                  operation_scope: meta?.operation_scope ?? 'response_only',
                  action_proposals: meta?.action_proposals ?? [],
                  approval_required: meta?.approval_required ?? false,
                  approval_status: meta?.approval_status ?? 'not_required',
                  execution_status:
                    meta?.execution_status && meta.execution_status !== 'response_only'
                      ? meta.execution_status
                      : 'completed',
                  provider: meta?.provider ?? activeProvider,
                  model: meta?.model ?? activeModel,
                }
              : undefined,
          }
        }),
    )
  }

  async function handleDeleteConversation(conversationId: string) {
    await deleteConversation(conversationId, activeBusinessId)
    setConversations((prev) => prev.filter((c) => c.id !== conversationId))
    if (activeConversationId === conversationId) {
      setActiveConversationId(null)
      setMessages([])
    }
  }

  async function handleSendMessage(text: string) {
    const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: nowLabel,
    }
    setMessages((prev) => [...prev, userMsg])
    setSending(true)

    try {
      const res = await runOrchestrator(
        {
          message: text,
          conversation_id: activeConversationId,
          provider: activeProvider,
          model: activeModel,
        },
        activeBusinessId,
      )
      setActiveConversationId(res.conversation_id)
      const assistantMsg: ChatMessage = {
        id: res.message_id,
        role: 'assistant',
        content: res.final_response,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        orchestrationMeta: {
          execution_id: res.execution_id,
          intent: res.intent,
          intent_confidence: res.intent_confidence,
          intent_explanation: res.intent_explanation,
          complexity: res.complexity,
          requires_planning: res.requires_planning,
          execution_plan: res.execution_plan,
          agent_results: res.agent_results ?? [],
          selected_agents: res.selected_agents,
          operation_scope: res.operation_scope,
          action_proposals: res.action_proposals,
          approval_required: res.approval_required,
          approval_status: res.approval_status,
          execution_status: res.execution_status,
          provider: res.provider,
          model: res.model,
        },
      }
      setMessages((prev) => [...prev, assistantMsg])

      const updatedConvs = await listConversations(activeBusinessId).catch(() => null)
      if (updatedConvs) setConversations(updatedConvs)
    } catch (err) {
      const errorMsg: ChatMessage = {
        id: `e-${Date.now()}`,
        role: 'assistant',
        content:
          err instanceof Error
            ? err.message
            : 'Unable to reach LifeOS AI Intelligence Engine.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        isError: true,
      }
      setMessages((prev) => [...prev, errorMsg])
    } finally {
      setSending(false)
    }
  }

  async function handleToggleTask(taskId: string, completed: boolean) {
    const updated = await toggleTask(taskId, completed, activeBusinessId)
    setOverview((prev) => {
      if (!prev) return prev
      const tasks = prev.tasks.map((t) => (t.id === taskId ? updated : t))
      const openCount = tasks.filter((t) => !t.completed).length
      const highCount = tasks.filter((t) => !t.completed && t.priority === 'high').length
      const metrics = prev.metrics.map((m) =>
        m.id === 'open-tasks'
          ? { ...m, value: String(openCount), delta: `${highCount} high priority` }
          : m,
      )
      return { ...prev, tasks, metrics }
    })
  }

  async function handleCreateTask(title: string, priority: 'critical' | 'high' | 'normal' | 'medium' | 'low') {
    const created = await createTask({ title, priority }, activeBusinessId)
    setOverview((prev) => {
      if (!prev) return prev
      const tasks = [created, ...prev.tasks]
      const openCount = tasks.filter((t) => !t.completed).length
      const highCount = tasks.filter((t) => !t.completed && t.priority === 'high').length
      const metrics = prev.metrics.map((m) =>
        m.id === 'open-tasks'
          ? { ...m, value: String(openCount), delta: `${highCount} high priority` }
          : m,
      )
      return { ...prev, tasks, metrics }
    })
  }

  function handleRunRecommendation(prompt: string) {
    setActiveSection('overview')
    void handleSendMessage(prompt)
  }

  function handleSummarizeFromInbox(prompt: string): Promise<void> {
    setActiveSection('assistant')
    return handleSendMessage(prompt)
  }

  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center text-xs text-outline">
        Checking LifeOS session…
      </div>
    )
  }

  if (!user) {
    if (authScreen === null && !sessionNotice) {
      return (
        <LandingView
          onSignIn={() => setAuthScreen('login')}
          onGetStarted={() => setAuthScreen('register')}
        />
      )
    }
    return (
      <AuthView
        onAuthenticated={handleAuthenticated}
        sessionNotice={sessionNotice}
        initialMode={authScreen ?? 'login'}
        onBackToHome={() => {
          setSessionNotice(null)
          setAuthScreen(null)
        }}
      />
    )
  }

  return (
    <div className="flex min-h-screen text-on-surface">
      <Sidebar
        activeSection={activeSection}
        onSelect={setActiveSection}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        user={user}
        businesses={businesses}
        activeBusinessId={activeBusinessId}
        onSelectBusiness={handleSelectBusiness}
        onLogout={() => handleLogout()}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          activeSection={activeSection}
          health={health}
          healthError={healthError}
          userName={user.full_name}
          onOpenMobileNav={() => setMobileOpen(true)}
          onQuickJumpAssistant={() => setActiveSection('assistant')}
        />

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-8 sm:py-8">
          {loading ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-24 rounded-2xl bg-surface-container-low" />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-28 rounded-xl bg-surface-container-low" />
                ))}
              </div>
              <div className="h-96 rounded-2xl bg-surface-container-low" />
            </div>
          ) : error || !overview ? (
            <div className="rounded-2xl border border-error/30 bg-error-container p-6 text-center">
              <AlertCircle className="mx-auto text-error" size={26} />
              <h2 className="mt-3 font-display text-base font-bold text-on-error-container">
                Could not load LifeOS Workspace
              </h2>
              <p className="mt-1 text-xs text-on-error-container/80">{error}</p>
              <button
                type="button"
                onClick={() => void loadWorkspace()}
                className="mt-4 inline-flex items-center gap-2 rounded-lg border border-error/30 bg-surface-container-high px-3.5 py-2 text-xs font-semibold text-on-surface hover:bg-surface-bright"
              >
                <RefreshCw size={14} />
                Retry connection
              </button>
            </div>
          ) : activeSection === 'overview' ? (
            <div className="space-y-6">
              <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-primary">
                    <Sparkles size={13} />
                    <span>{overview.workspace_name}</span>
                  </div>
                  <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-tight text-on-surface sm:text-[34px] sm:leading-[42px]">
                    {overview.greeting}
                  </h1>
                  <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-on-surface-variant">
                    {overview.executive_summary}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
                  <div className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 font-mono text-xs font-medium text-on-surface-variant tabular-nums">
                    <CalendarDays size={14} className="text-primary" />
                    <span>{overview.date_label}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSendMessage('Prepare my daily briefing.')}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-on-primary shadow-xs transition-colors hover:bg-primary-container"
                  >
                    <Sparkles size={14} />
                    <span>Run Daily Brief</span>
                  </button>
                </div>
              </section>

              {/* Stitch Quick Ask LifeOS Prompt Bar with 3D Motion Orb */}
              <section aria-label="Quick Ask LifeOS">
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    const trimmed = quickPrompt.trim()
                    if (!trimmed || sending) return
                    setQuickPrompt('')
                    void handleSendMessage(trimmed)
                  }}
                  className="flex flex-wrap items-center gap-3 rounded-xl border border-outline-variant bg-surface-container-lowest p-3 shadow-xs sm:flex-nowrap sm:gap-4"
                >
                  <button
                    type="button"
                    aria-label="Focus LifeOS AI prompt"
                    onClick={() => quickAskInputRef.current?.focus()}
                    className="ai-orb-stage relative flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <div className="ai-orb-float relative flex h-9 w-9 items-center justify-center">
                      <div className="ai-orb-ring ai-orb-ring--secondary" aria-hidden="true" />
                      <div className="ai-orb-ring ai-orb-ring--primary" aria-hidden="true">
                        <span className="ai-orb-satellite" />
                      </div>
                      <div className="ai-orb-sphere flex h-9 w-9 items-center justify-center">
                        <div className="ai-orb-core" aria-hidden="true" />
                      </div>
                    </div>
                  </button>
                  <input
                    ref={quickAskInputRef}
                    type="text"
                    value={quickPrompt}
                    onChange={(e) => setQuickPrompt(e.target.value)}
                    placeholder="Ask LifeOS to brief your next meeting, triage unread emails, or analyze revenue..."
                    className="min-w-0 flex-1 border-0 bg-transparent text-sm text-on-surface placeholder-on-surface-variant outline-none focus:ring-0"
                  />
                  <div className="flex w-full items-center justify-end gap-2 sm:w-auto sm:shrink-0">
                    <span className="hidden rounded-md border border-outline-variant bg-surface-container-low px-2.5 py-1 text-xs font-medium text-on-surface-variant md:inline-flex">
                      LangGraph Ready
                    </span>
                    <button
                      type="submit"
                      disabled={sending || !quickPrompt.trim()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary transition-colors hover:bg-primary-container disabled:opacity-50"
                    >
                      <span>{sending ? 'Running…' : 'Ask LifeOS'}</span>
                    </button>
                  </div>
                </form>
              </section>

              <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {overview.metrics.map((metric) => (
                  <MetricCard
                    key={metric.id}
                    metric={metric}
                    icon={METRIC_ICONS[metric.id] ?? <Activity size={16} />}
                  />
                ))}
              </section>

              <ExecutiveBriefingPanel
                briefing={briefing}
                loading={loading}
                preferences={briefingPrefs}
                speechStatus={speech.status}
                speechSupported={speech.isSupported}
                speechError={speech.error}
                autoplayBlocked={speech.autoplayBlocked}
                onPlay={() => {
                  if (briefing) {
                    speech.play(briefing.spoken_script, {
                      voiceName: briefingPrefs.voice_name,
                      rate: briefingPrefs.speech_rate,
                    })
                  }
                }}
                onPause={speech.pause}
                onResume={speech.resume}
                onStop={speech.stop}
                onClearSpeechError={speech.clearError}
                onNavigate={setActiveSection}
                onAskFollowup={(prompt) => {
                  void handleSendMessage(prompt)
                }}
              />

              {/* Stitch Option 1: 7-col Focused AI Command Center + 5-col Agenda & Tasks */}
              <section className="grid gap-5 xl:grid-cols-12">
                <div className="xl:col-span-7">
                  <AssistantPanel
                    messages={messages}
                    suggestedPrompts={overview.suggested_prompts}
                    sending={sending}
                    activeProvider={activeProvider}
                    activeModel={activeModel}
                    conversations={conversations}
                    activeConversationId={activeConversationId}
                    onSendMessage={handleSendMessage}
                    onNewConversation={handleNewConversation}
                    onSelectConversation={handleSelectConversation}
                    onDeleteConversation={handleDeleteConversation}
                  />
                </div>
                <div className="space-y-5 xl:col-span-5">
                  <MeetingsPanel meetings={overview.meetings} />
                  <TasksPanel
                    tasks={overview.tasks}
                    onToggleTask={handleToggleTask}
                    onCreateTask={handleCreateTask}
                  />
                </div>
              </section>

              {/* Stitch Option 1: 3-col Operational Intelligence Band */}
              <section className="grid gap-5 lg:grid-cols-3">
                <EmailsPanel emails={overview.important_emails} />
                <FollowUpsPanel followups={overview.customer_followups} />
                <BusinessPulsePanel activity={overview.business_activity} />
              </section>

              <section>
                <RecommendationsPanel
                  recommendations={overview.recommendations}
                  onRunPrompt={handleRunRecommendation}
                />
              </section>
            </div>
          ) : (
            <SectionViews
              section={activeSection}
              overview={overview}
              health={health}
              businessId={activeBusinessId}
              oauthNotice={oauthNotice}
              messages={messages}
              sending={sending}
              providers={providers}
              models={models}
              activeProvider={activeProvider}
              activeModel={activeModel}
              conversations={conversations}
              activeConversationId={activeConversationId}
              onSelectProvider={handleSelectProvider}
              onSelectModel={setActiveModel}
              onSendMessage={handleSummarizeFromInbox}
              onNewConversation={handleNewConversation}
              onSelectConversation={handleSelectConversation}
              onDeleteConversation={handleDeleteConversation}
              onToggleTask={handleToggleTask}
              onCreateTask={handleCreateTask}
              onRefreshOverview={loadWorkspace}
              briefingPreferences={briefingPrefs}
              speechVoices={speech.voices}
              onSaveBriefingPreferences={handleSaveBriefingPreferences}
            />
          )}
        </main>
      </div>
    </div>
  )
}
