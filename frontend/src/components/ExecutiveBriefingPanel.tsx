import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckSquare,
  Mail,
  Pause,
  Play,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react'
import type { SpeechOutputStatus } from '../hooks/useSpeechSynthesis'
import type { BriefingPreferences, ExecutiveBriefingResponse, NavSectionId } from '../types/lifeos'

interface ExecutiveBriefingPanelProps {
  briefing: ExecutiveBriefingResponse | null
  loading: boolean
  preferences: BriefingPreferences
  speechStatus: SpeechOutputStatus
  speechSupported: boolean
  speechError: string | null
  autoplayBlocked: boolean
  onPlay: () => void
  onPause: () => void
  onResume: () => void
  onStop: () => void
  onClearSpeechError: () => void
  onNavigate: (section: NavSectionId) => void
  onAskFollowup: (prompt: string) => void
}

const FOLLOWUP_QUESTIONS = [
  'What should I prioritize today?',
  'Tell me about my overdue tasks.',
  'Who sent the latest important email?',
  'What is my next meeting?',
]

export function ExecutiveBriefingPanel({
  briefing,
  loading,
  preferences,
  speechStatus,
  speechSupported,
  speechError,
  autoplayBlocked,
  onPlay,
  onPause,
  onResume,
  onStop,
  onClearSpeechError,
  onNavigate,
  onAskFollowup,
}: ExecutiveBriefingPanelProps) {
  if (loading && !briefing) {
    return (
      <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 animate-pulse">
        <div className="h-6 w-56 rounded bg-surface-container-low" />
        <div className="mt-3 h-14 rounded bg-surface-container-low" />
      </section>
    )
  }

  if (!briefing) return null

  return (
    <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-outline-variant pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary-container px-2.5 py-0.5 text-xs font-medium text-on-secondary-container">
              <Volume2 size={13} />
              Daily Executive Briefing
            </span>
            <span className="font-mono text-xs text-on-surface-variant">{briefing.date_label}</span>
            <span className="rounded-sm bg-surface-container-low px-2 py-0.5 text-xs capitalize text-on-surface-variant">
              {briefing.briefing_length}
            </span>
          </div>
          <h2 className="font-display text-lg font-semibold text-on-surface">
            {briefing.greeting}
          </h2>
        </div>

        {/* Voice Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {speechStatus === 'idle' && (
            <button
              type="button"
              onClick={onPlay}
              disabled={!speechSupported}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-on-primary transition-colors hover:bg-primary-container disabled:opacity-50"
            >
              <Play size={13} />
              <span>Play Briefing</span>
            </button>
          )}
          {speechStatus === 'speaking' && (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-success-container px-2.5 py-1 text-xs font-medium text-on-success-container">
                <span className="h-2 w-2 animate-pulse rounded-full bg-success" aria-hidden="true" />
                Speaking…
              </span>
              <button
                type="button"
                onClick={onPause}
                className="inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-surface-container-low px-3 py-1.5 text-xs font-medium text-on-surface hover:bg-surface-container"
              >
                <Pause size={13} />
                Pause
              </button>
              <button
                type="button"
                onClick={onStop}
                className="inline-flex items-center gap-1 rounded-lg border border-error/30 bg-error-container px-3 py-1.5 text-xs font-medium text-on-error-container"
              >
                <Square size={12} />
                Stop
              </button>
            </>
          )}
          {speechStatus === 'paused' && (
            <>
              <button
                type="button"
                onClick={onResume}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary hover:bg-primary-container"
              >
                <Play size={13} />
                Resume
              </button>
              <button
                type="button"
                onClick={onStop}
                className="inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-surface-container-low px-3 py-1.5 text-xs font-medium text-on-surface"
              >
                <Square size={12} />
                Stop
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-xs font-medium text-on-surface-variant hover:text-on-surface"
          >
            Voice Settings ({preferences.auto_play_on_login ? 'Auto: On' : 'Auto: Off'})
          </button>
        </div>
      </div>

      {autoplayBlocked && speechStatus === 'idle' && (
        <div className="rounded-lg border border-warning/30 bg-warning-container px-3.5 py-2 text-xs text-on-warning-container">
          Browser autoplay blocked automatic voice playback. Click <strong>Play Briefing</strong>{' '}
          above to listen.
        </div>
      )}

      {speechError && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-error/30 bg-error-container px-3.5 py-2 text-xs text-on-error-container">
          <span>{speechError}</span>
          <button type="button" onClick={onClearSpeechError} aria-label="Dismiss speech error">
            <X size={13} />
          </button>
        </div>
      )}

      {/* Spoken Script Preview */}
      <p className="rounded-xl border border-outline-variant bg-surface-container-low px-4 py-3 text-[13px] leading-relaxed text-on-surface">
        {briefing.spoken_script}
      </p>

      {/* Live Counts + Integration Status */}
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('tasks')}
          className="flex items-center justify-between rounded-lg border border-outline-variant bg-surface p-3 text-left transition-colors hover:border-primary/40"
        >
          <div>
            <div className="text-xs text-on-surface-variant">Pending Tasks</div>
            <div className="font-display text-lg font-semibold tabular-nums text-on-surface">
              {briefing.counts.pending_tasks}
            </div>
          </div>
          <CheckSquare size={16} className="text-primary" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('tasks')}
          className="flex items-center justify-between rounded-lg border border-outline-variant bg-surface p-3 text-left transition-colors hover:border-primary/40"
        >
          <div>
            <div className="text-xs text-on-surface-variant">Overdue Work</div>
            <div
              className={`font-display text-lg font-semibold tabular-nums ${
                briefing.counts.overdue_tasks > 0 ? 'text-error' : 'text-on-surface'
              }`}
            >
              {briefing.counts.overdue_tasks}
            </div>
          </div>
          <AlertTriangle
            size={16}
            className={briefing.counts.overdue_tasks > 0 ? 'text-error' : 'text-outline'}
          />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('inbox')}
          className="flex items-center justify-between rounded-lg border border-outline-variant bg-surface p-3 text-left transition-colors hover:border-primary/40"
        >
          <div>
            <div className="text-xs text-on-surface-variant">
              Unread Emails · {briefing.integrations.gmail_connected ? 'Gmail' : 'Disconnected'}
            </div>
            <div className="font-display text-lg font-semibold tabular-nums text-on-surface">
              {briefing.counts.unread_emails}
            </div>
          </div>
          <Mail size={16} className="text-primary" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('calendar')}
          className="flex items-center justify-between rounded-lg border border-outline-variant bg-surface p-3 text-left transition-colors hover:border-primary/40"
        >
          <div>
            <div className="text-xs text-on-surface-variant">
              Today&apos;s Meetings ·{' '}
              {briefing.integrations.calendar_connected ? 'Calendar' : 'Local'}
            </div>
            <div className="font-display text-lg font-semibold tabular-nums text-on-surface">
              {briefing.counts.upcoming_meetings}
            </div>
          </div>
          <CalendarDays size={16} className="text-primary" />
        </button>
      </div>

      {/* Prioritized Action Items */}
      {briefing.priorities.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
            Top Priorities
          </div>
          <div className="grid gap-2 md:grid-cols-2">
            {briefing.priorities.slice(0, 4).map((item) => (
              <div
                key={`${item.rank}-${item.category}`}
                className="flex items-center justify-between gap-3 rounded-lg border border-outline-variant bg-surface p-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-medium text-primary">{item.category}</div>
                  <div className="truncate font-semibold text-on-surface">{item.title}</div>
                  <div className="truncate text-on-surface-variant">{item.detail}</div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(item.target_section)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-secondary-container px-2.5 py-1 text-xs font-medium text-on-secondary-container hover:bg-surface-container-high"
                >
                  Open
                  <ArrowRight size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Interactive Voice / Assistant Follow-Ups */}
      <div className="flex flex-wrap items-center gap-2 border-t border-outline-variant pt-3">
        <span className="inline-flex items-center gap-1 text-xs font-medium text-on-surface-variant">
          <Sparkles size={13} className="text-primary" />
          Ask follow-up:
        </span>
        {FOLLOWUP_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => onAskFollowup(q)}
            className="rounded-full border border-outline-variant bg-surface-container-low px-2.5 py-1 text-xs text-on-surface-variant transition-colors hover:border-primary/40 hover:text-primary"
          >
            {q}
          </button>
        ))}
      </div>
    </section>
  )
}
