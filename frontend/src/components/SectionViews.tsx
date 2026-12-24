import { useState } from 'react'
import {
  BarChart3,
  Bot,
  Brain,
  CalendarDays,
  Globe,
  Megaphone,
  Plug,
  Settings2,
  ShieldCheck,
} from 'lucide-react'
import type {
  AIModelInfo,
  AIProviderInfo,
  BriefingLength,
  BriefingPreferences,
  ChatMessage,
  ConversationSummary,
  DashboardOverviewResponse,
  HealthResponse,
  NavSectionId,
  TaskPriority,
} from '../types/lifeos'
import type { SpeechVoiceOption } from '../hooks/useSpeechSynthesis'
import { TasksAndRemindersSection } from './TasksAndRemindersSection'
import { CrmCustomersSection } from './CrmCustomersSection'
import { BusinessIntelligenceSection } from './BusinessIntelligenceSection'
import { AssistantPanel } from './AssistantPanel'
import { AutomationWorkspace } from './AutomationWorkspace'
import { CalendarSection } from './CalendarSection'
import { ContactsSection } from './ContactsSection'
import { DriveSection } from './DriveSection'
import { GmailSection } from './GmailSection'
import { MeetingIntelligenceSection } from './MeetingIntelligenceSection'
import { ResearchSection } from './ResearchSection'
import { UnifiedInboxSection } from './UnifiedInboxSection'
import {
  BusinessPulsePanel,
  EmailsPanel,
  FollowUpsPanel,
  MeetingsPanel,
  RecommendationsPanel,
  TasksPanel,
} from './OverviewWidgets'

interface SectionViewsProps {
  section: Exclude<NavSectionId, 'overview'>
  overview: DashboardOverviewResponse
  health: HealthResponse | null
  businessId: string | null
  oauthNotice?: string | null
  messages: ChatMessage[]
  sending: boolean
  providers: AIProviderInfo[]
  models: AIModelInfo[]
  activeProvider: string
  activeModel: string
  conversations: ConversationSummary[]
  activeConversationId: string | null
  onSelectProvider: (providerId: string) => void
  onSelectModel: (modelId: string) => void
  onSendMessage: (text: string) => Promise<void>
  onNewConversation: () => void
  onSelectConversation: (conversationId: string) => Promise<void>
  onDeleteConversation: (conversationId: string) => Promise<void>
  onToggleTask: (taskId: string, completed: boolean) => Promise<void>
  onCreateTask: (title: string, priority: TaskPriority) => Promise<void>
  onRefreshOverview?: () => Promise<void> | void
  briefingPreferences?: BriefingPreferences
  speechVoices?: SpeechVoiceOption[]
  onSaveBriefingPreferences?: (prefs: BriefingPreferences) => Promise<void>
}

export function SectionViews({
  section,
  overview,
  health,
  businessId,
  oauthNotice,
  messages,
  sending,
  providers,
  models,
  activeProvider,
  activeModel,
  conversations,
  activeConversationId,
  onSelectProvider,
  onSelectModel,
  onSendMessage,
  onNewConversation,
  onSelectConversation,
  onDeleteConversation,
  onToggleTask,
  onCreateTask,
  onRefreshOverview,
  briefingPreferences,
  speechVoices = [],
  onSaveBriefingPreferences,
}: SectionViewsProps) {
  const [savingPrefs, setSavingPrefs] = useState(false)
  const [prefsSavedMsg, setPrefsSavedMsg] = useState<string | null>(null)
  const [localPrefs, setLocalPrefs] = useState<BriefingPreferences>(
    briefingPreferences ?? {
      auto_play_on_login: false,
      voice_name: null,
      speech_rate: 1.0,
      briefing_length: 'concise',
    },
  )
  const providerModels = models.filter((m) => m.provider === activeProvider)

  switch (section) {
    case 'assistant':
      return (
        <div className="space-y-4">
          <SectionHeader
            title="AI Assistant"
            subtitle="Multi-provider executive AI powered by Google Gemini & OpenRouter"
            badge={`${activeProvider} · ${activeModel}`}
          />
          <AssistantPanel
            messages={messages}
            suggestedPrompts={overview.suggested_prompts}
            sending={sending}
            activeProvider={activeProvider}
            activeModel={activeModel}
            conversations={conversations}
            activeConversationId={activeConversationId}
            onSendMessage={onSendMessage}
            onNewConversation={onNewConversation}
            onSelectConversation={onSelectConversation}
            onDeleteConversation={onDeleteConversation}
            fullHeight
          />
          <AutomationWorkspace
            businessId={businessId}
            activeProvider={activeProvider}
            activeModel={activeModel}
          />
        </div>
      )

    case 'inbox':
      return (
        <div className="space-y-4">
          <SectionHeader
            title="Unified Communication Inbox"
            subtitle="Gmail messages, CRM customer interactions, and calendar meeting context in one view"
            badge="Communication Agent"
          />
          <UnifiedInboxSection businessId={businessId} onRunPrompt={onSendMessage} />
          <GmailSection
            businessId={businessId}
            showInbox
            oauthNotice={oauthNotice}
            onSummarizePrompt={onSendMessage}
          />
          <EmailsPanel emails={overview.important_emails} />
        </div>
      )

    case 'calendar':
      return (
        <div className="space-y-4">
          <SectionHeader
            title="Calendar & Availability"
            subtitle="Live Google Calendar read-only sync, conflict detection, and approval-gated scheduling"
            badge="Calendar Agent"
          />
          <CalendarSection
            businessId={businessId}
            showEvents
            oauthNotice={oauthNotice}
            onAnalyzePrompt={onSendMessage}
          />
          <MeetingIntelligenceSection businessId={businessId} />
          <div className="grid gap-4 lg:grid-cols-2">
            <MeetingsPanel meetings={overview.meetings} />
            <div className="rounded-2xl border border-outline-variant bg-surface-container-low p-5">
              <div className="flex items-center gap-2 text-sm font-bold text-on-surface">
                <CalendarDays size={16} className="text-primary-container" />
                <span>Scheduling Guardrails</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-on-surface-variant">
                Booking new customer appointments, cancelling meetings, or sending calendar
                reschedule notices always require your explicit approval before execution.
              </p>
            </div>
          </div>
        </div>
      )

    case 'tasks':
      return (
        <div className="space-y-4">
          <SectionHeader
            title="Tasks & Reminders"
            subtitle="Full task management, due dates, priority filtering, and scheduled reminders persisted in MySQL 8"
            badge="Executive Assistant Agent"
          />
          <TasksAndRemindersSection
            businessId={businessId}
            onRefreshOverview={onRefreshOverview}
          />
        </div>
      )

    case 'customers':
      return (
        <div className="space-y-4">
          <SectionHeader
            title="Customers & CRM"
            subtitle="Customer directory, interaction history, follow-up tracking, and Google Contacts CRM matching"
            badge="CRM Agent"
          />
          <CrmCustomersSection
            businessId={businessId}
            onRefreshOverview={onRefreshOverview}
          />
          <ContactsSection
            businessId={businessId}
            showContacts
            oauthNotice={oauthNotice}
          />
          <FollowUpsPanel followups={overview.customer_followups} />
        </div>
      )

    case 'bi':
      return (
        <div className="space-y-4">
          <SectionHeader
            title="Business Intelligence"
            subtitle="Real-time financial tracking, category breakdown, and BI Agent analysis"
            badge="BI Agent"
          />
          <BusinessIntelligenceSection
            businessId={businessId}
            onRefreshOverview={onRefreshOverview}
          />
        </div>
      )

    case 'research':
      return (
        <div className="space-y-4">
          <SectionHeader
            title="Market & Competitor Research"
            subtitle="Live Tavily web search, Google Drive document analysis, and persisted executive reports"
            badge="Research Agent"
          />
          <ResearchSection businessId={businessId} />
          <DriveSection businessId={businessId} showFiles oauthNotice={oauthNotice} />
        </div>
      )

    case 'marketing':
      return (
        <div className="space-y-4">
          <SectionHeader
            title="Marketing & Content"
            subtitle="Draft executive posts, campaign briefs, and positioning copy via the Marketing Agent"
            badge="Marketing Agent"
          />
          <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-secondary-container text-primary">
                  <Megaphone size={18} />
                </span>
                <div>
                  <h3 className="font-display text-sm font-semibold text-on-surface">
                    Marketing Agent Workspace
                  </h3>
                  <p className="mt-1 max-w-xl text-xs leading-relaxed text-on-surface-variant">
                    Use the AI Assistant to draft LinkedIn/X posts, launch announcements, and
                    campaign messaging grounded in your business context. Direct social publishing
                    integrations are not connected yet—all drafts require manual review before
                    posting.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onSendMessage(
                    'Draft a concise LinkedIn update and product positioning brief based on our current business priorities.',
                  )
                }
                className="shrink-0 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary transition-colors hover:bg-primary-container"
              >
                Draft with Marketing Agent
              </button>
            </div>
          </div>
        </div>
      )

    case 'memory':
      return (
        <div className="space-y-4">
          <SectionHeader
            title="Business Memory & Context"
            subtitle="Conversation history and workspace records persisted per business in MySQL 8"
            badge="Memory"
          />
          <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-6">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-secondary-container text-primary">
                <Brain size={18} />
              </span>
              <div className="space-y-2">
                <h3 className="font-display text-sm font-semibold text-on-surface">
                  Workspace Conversation &amp; Operational Memory
                </h3>
                <p className="max-w-2xl text-xs leading-relaxed text-on-surface-variant">
                  Conversation threads, task history, execution logs, and approval decisions are
                  persisted per business in MySQL 8 and accessible from the AI Assistant History
                  drawer. Long-term vector semantic retrieval is not enabled on this MySQL 8
                  deployment yet.
                </p>
              </div>
            </div>
          </div>
        </div>
      )

    case 'integrations':
      return (
        <div className="space-y-4">
          <SectionHeader
            title="Connected Integrations"
            subtitle="OAuth tokens and API keys are encrypted at rest and isolated per workspace"
            badge="Integrations"
          />
          <GmailSection
            businessId={businessId}
            showInbox={false}
            oauthNotice={oauthNotice}
            onSummarizePrompt={onSendMessage}
          />
          <CalendarSection
            businessId={businessId}
            showEvents={false}
            oauthNotice={oauthNotice}
            onAnalyzePrompt={onSendMessage}
          />
          <DriveSection businessId={businessId} showFiles={false} oauthNotice={oauthNotice} />
          <ContactsSection businessId={businessId} showContacts={false} oauthNotice={oauthNotice} />
          <div className="grid gap-4 md:grid-cols-2">
            {[
              {
                name: 'Google Gemini API',
                desc: 'Primary AI Intelligence provider',
                status: providers.find((p) => p.id === 'gemini')?.available
                  ? 'Configured'
                  : 'Key missing in .env',
              },
              {
                name: 'OpenRouter API',
                desc: 'Multi-model AI fallback & routing',
                status: providers.find((p) => p.id === 'openrouter')?.available
                  ? 'Configured'
                  : 'Key missing in .env',
              },
            ].map((item) => (
              <div
                key={item.name}
                className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5"
              >
                <div className="flex items-center justify-between">
                  <Plug size={17} className="text-primary" />
                  <span className="rounded bg-secondary-container px-2 py-0.5 text-xs font-medium text-on-secondary-container">
                    {item.status}
                  </span>
                </div>
                <h3 className="mt-3 font-display text-sm font-semibold text-on-surface">
                  {item.name}
                </h3>
                <p className="mt-1 text-xs text-on-surface-variant">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      )

    case 'settings':
      return (
        <div className="space-y-4">
          <SectionHeader
            title="Workspace Settings & AI Engine"
            subtitle="Select your AI provider & model, and inspect database and security status"
            badge="Settings"
          />
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-4 rounded-2xl border border-outline-variant bg-surface-container-low p-5">
              <div className="flex items-center gap-2 text-sm font-bold text-on-surface">
                <Bot size={16} className="text-primary-container" />
                <span>AI Provider &amp; Model Selection</span>
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-semibold text-on-surface-variant">
                  Active AI Provider
                </label>
                <div className="grid gap-2 sm:grid-cols-2">
                  {providers.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onSelectProvider(p.id)}
                      className={`rounded-xl border p-3 text-left transition-colors ${
                        activeProvider === p.id
                          ? 'border-primary-container bg-surface-container-high text-on-surface'
                          : 'border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:border-outline'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold">{p.name}</span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            p.available
                              ? 'bg-surface-container text-primary'
                              : 'bg-warning-container text-on-warning-container'
                          }`}
                        >
                          {p.available ? 'Ready' : 'No Key'}
                        </span>
                      </div>
                      <p className="mt-1 text-[10px] text-outline">
                        {p.status_reason ?? `Default: ${p.default_model}`}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-semibold text-on-surface-variant">
                  Model
                </label>
                <select
                  value={activeModel}
                  onChange={(e) => onSelectModel(e.target.value)}
                  className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface outline-none focus:border-primary-container"
                >
                  {providerModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} ({m.id})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-4">
              <div className="rounded-2xl border border-outline-variant bg-surface-container-low p-5">
                <div className="flex items-center gap-2 text-sm font-bold text-on-surface">
                  <Settings2 size={16} className="text-primary-container" />
                  <span>Backend &amp; MySQL 8 Connectivity</span>
                </div>
                <dl className="mt-4 space-y-2 text-xs">
                  <div className="flex justify-between border-b border-outline-variant pb-2">
                    <dt className="text-outline">Service</dt>
                    <dd className="font-mono text-on-surface">{health?.service ?? 'lifeos-api'}</dd>
                  </div>
                  <div className="flex justify-between border-b border-outline-variant pb-2">
                    <dt className="text-outline">Environment</dt>
                    <dd className="font-mono text-on-surface">
                      {health?.environment ?? 'development'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-outline">MySQL 8</dt>
                    <dd
                      className={`font-semibold ${
                        health?.database.status === 'connected' ? 'text-primary' : 'text-warning'
                      }`}
                    >
                      {health?.database.status ?? 'checking'}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-2xl border border-outline-variant bg-surface-container-low p-5">
                <div className="flex items-center gap-2 text-sm font-bold text-on-surface">
                  <ShieldCheck size={16} className="text-primary-container" />
                  <span>API Key &amp; Approval Security</span>
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-on-surface-variant">
                  Gemini and OpenRouter API keys are stored exclusively in backend environment
                  variables and are never exposed to the browser. External actions remain
                  approval-gated.
                </p>
              </div>
            </div>
          </div>

          {/* Daily Executive Briefing & Voice Preferences */}
          <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-3">
              <div>
                <h3 className="font-display text-sm font-semibold text-on-surface">
                  Daily Executive Briefing &amp; Voice Preferences
                </h3>
                <p className="text-xs text-on-surface-variant">
                  Configure spoken login briefing behavior, voice selection, speed, and length
                </p>
              </div>
              {prefsSavedMsg && (
                <span className="rounded-full bg-success-container px-2.5 py-0.5 text-xs font-medium text-on-success-container">
                  {prefsSavedMsg}
                </span>
              )}
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <label className="flex items-start gap-2.5 rounded-lg border border-outline-variant bg-surface p-3 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={localPrefs.auto_play_on_login}
                  onChange={(e) =>
                    setLocalPrefs((p) => ({ ...p, auto_play_on_login: e.target.checked }))
                  }
                  className="mt-0.5 rounded border-outline"
                />
                <span>
                  <strong className="block text-on-surface">
                    Enable automatic voice briefing after login
                  </strong>
                  <span className="text-on-surface-variant">
                    Plays once per login session (subject to browser autoplay rules)
                  </span>
                </span>
              </label>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-on-surface-variant">
                  Voice
                </label>
                <select
                  value={localPrefs.voice_name ?? ''}
                  onChange={(e) =>
                    setLocalPrefs((p) => ({ ...p, voice_name: e.target.value || null }))
                  }
                  className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-xs text-on-surface outline-none"
                >
                  <option value="">Default System Voice</option>
                  {speechVoices.map((v) => (
                    <option key={`${v.name}-${v.lang}`} value={v.name}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-on-surface-variant">
                  Speech Speed ({localPrefs.speech_rate.toFixed(2)}x)
                </label>
                <select
                  value={String(localPrefs.speech_rate)}
                  onChange={(e) =>
                    setLocalPrefs((p) => ({ ...p, speech_rate: Number(e.target.value) }))
                  }
                  className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-xs text-on-surface outline-none"
                >
                  <option value="0.85">0.85x (Slower)</option>
                  <option value="1">1.00x (Normal)</option>
                  <option value="1.15">1.15x (Brisk)</option>
                  <option value="1.3">1.30x (Fast)</option>
                  <option value="1.5">1.50x (Rapid)</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-on-surface-variant">
                  Briefing Length
                </label>
                <select
                  value={localPrefs.briefing_length}
                  onChange={(e) =>
                    setLocalPrefs((p) => ({
                      ...p,
                      briefing_length: e.target.value as BriefingLength,
                    }))
                  }
                  className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-xs text-on-surface outline-none"
                >
                  <option value="concise">Concise</option>
                  <option value="detailed">Detailed</option>
                </select>
              </div>
            </div>

            {onSaveBriefingPreferences && (
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingPrefs}
                  onClick={async () => {
                    setSavingPrefs(true)
                    setPrefsSavedMsg(null)
                    try {
                      await onSaveBriefingPreferences(localPrefs)
                      setPrefsSavedMsg('Preferences saved')
                    } finally {
                      setSavingPrefs(false)
                    }
                  }}
                  className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary hover:bg-primary-container disabled:opacity-50"
                >
                  {savingPrefs ? 'Saving…' : 'Save Voice Preferences'}
                </button>
              </div>
            )}
          </div>
        </div>
      )
  }
}

function SectionHeader({
  title,
  subtitle,
  badge,
}: {
  title: string
  subtitle: string
  badge: string
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-2">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-on-surface">{title}</h1>
        <p className="mt-1 text-xs text-outline">{subtitle}</p>
      </div>
      <span className="rounded-md border border-outline-variant bg-surface-container-lowest px-2.5 py-1 text-xs font-semibold text-primary">
        {badge}
      </span>
    </div>
  )
}
