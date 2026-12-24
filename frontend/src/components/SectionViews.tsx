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
  ChatMessage,
  ConversationSummary,
  DashboardOverviewResponse,
  HealthResponse,
  NavSectionId,
} from '../types/lifeos'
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
  onCreateTask: (title: string, priority: 'high' | 'medium' | 'low') => Promise<void>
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
}: SectionViewsProps) {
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
            title="Tasks & Priorities"
            subtitle="Interactive executive task queue persisted in MySQL 8"
            badge="Executive Assistant Agent"
          />
          <TasksPanel
            tasks={overview.tasks}
            onToggleTask={onToggleTask}
            onCreateTask={onCreateTask}
          />
        </div>
      )

    case 'customers':
      return (
        <div className="space-y-4">
          <SectionHeader
            title="Customers & CRM"
            subtitle="Lead tracking, follow-up pipeline, and Google Contacts CRM matching"
            badge="CRM Agent"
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
            subtitle="Revenue, expenses, margin, and operational pulse"
            badge="BI Agent"
          />
          <div className="grid gap-4 lg:grid-cols-2">
            <BusinessPulsePanel activity={overview.business_activity} />
            <RecommendationsPanel
              recommendations={overview.recommendations}
              onRunPrompt={onSendMessage}
            />
          </div>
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
        <PlaceholderModule
          icon={<Megaphone size={20} />}
          title="Marketing & Content"
          badge="Marketing Agent"
          description="Draft social campaigns, founder thought-leadership posts, and promotional messaging."
          items={[
            'LinkedIn & X executive post drafts',
            'Product launch campaign briefs',
            'Approval-gated publishing queue',
          ]}
        />
      )

    case 'memory':
      return (
        <PlaceholderModule
          icon={<Brain size={20} />}
          title="Semantic Business Memory"
          badge="Memory"
          description="User- and business-scoped long-term memory with full visibility and deletion controls."
          items={[
            'Short-term conversation context',
            'Long-term executive preferences & SOPs',
            'Semantic retrieval scoped per business',
          ]}
        />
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
          <div className="grid gap-4 md:grid-cols-3">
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
              {
                name: 'Google Calendar',
                desc: 'Read-only availability & conflict sync',
                status: 'Managed via OAuth above',
              },
            ].map((item) => (
              <div
                key={item.name}
                className="rounded-2xl border border-outline-variant bg-surface-container-low p-5"
              >
                <div className="flex items-center justify-between">
                  <Plug size={17} className="text-primary-container" />
                  <span className="rounded bg-surface-container-high px-2 py-0.5 text-[10px] font-medium text-primary">
                    {item.status}
                  </span>
                </div>
                <h3 className="mt-3 font-display text-sm font-bold text-on-surface">{item.name}</h3>
                <p className="mt-1 text-xs text-outline">{item.desc}</p>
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
      <span className="rounded-md border border-outline-variant bg-surface-container-high px-2.5 py-1 text-[11px] font-semibold text-primary">
        {badge}
      </span>
    </div>
  )
}

function PlaceholderModule({
  icon,
  title,
  badge,
  description,
  items,
}: {
  icon: React.ReactNode
  title: string
  badge: string
  description: string
  items: string[]
}) {
  return (
    <div className="space-y-4">
      <SectionHeader title={title} subtitle={description} badge={badge} />
      <div className="rounded-2xl border border-outline-variant bg-surface-container-low p-6">
        <div className="flex items-center gap-2.5 text-sm font-semibold text-on-surface">
          <span className="grid h-9 w-9 place-items-center rounded-xl border border-outline-variant bg-surface-container-high text-primary-container">
            {icon}
          </span>
          <span>Scheduled Capabilities</span>
        </div>
        <ul className="mt-4 grid gap-2.5 sm:grid-cols-3">
          {items.map((item) => (
            <li
              key={item}
              className="rounded-xl border border-outline-variant bg-surface-container-lowest p-3.5 text-xs text-on-surface-variant"
            >
              <BarChart3 size={14} className="mb-2 text-primary-container" />
              {item}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
