import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  MapPin,
  RefreshCw,
  Sparkles,
  Unlink,
  Users,
} from 'lucide-react'
import {
  connectGoogleCalendar,
  disconnectGoogleCalendar,
  getGoogleCalendarEventDetail,
  getGoogleCalendarStatus,
  listGoogleCalendarEvents,
} from '../api/client'
import type {
  CalendarConflictPair,
  CalendarEventDetailResponse,
  GoogleCalendarEventSummary,
  GoogleConnectionStatusResponse,
} from '../types/lifeos'

interface CalendarSectionProps {
  businessId: string | null
  showEvents?: boolean
  onAnalyzePrompt?: (prompt: string) => void
  oauthNotice?: string | null
}

function formatEventTime(iso: string, allDay: boolean): string {
  if (!iso) return ''
  if (allDay) return 'All day'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function formatEventDate(iso: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })
}

export function CalendarSection({
  businessId,
  showEvents = true,
  onAnalyzePrompt,
  oauthNotice,
}: CalendarSectionProps) {
  const [status, setStatus] = useState<GoogleConnectionStatusResponse | null>(null)
  const [loadingStatus, setLoadingStatus] = useState(true)
  const [connecting, setConnecting] = useState(false)
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [events, setEvents] = useState<GoogleCalendarEventSummary[]>([])
  const [conflicts, setConflicts] = useState<CalendarConflictPair[]>([])
  const [nextPageToken, setNextPageToken] = useState<string | null>(null)
  const [loadingEvents, setLoadingEvents] = useState(false)
  const [todayOnly, setTodayOnly] = useState(false)

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<CalendarEventDetailResponse | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)

  const loadEvents = useCallback(
    async (opts: { pageToken?: string | null; append?: boolean } = {}) => {
      setLoadingEvents(true)
      setError(null)
      try {
        const res = await listGoogleCalendarEvents(
          {
            today_only: todayOnly,
            max_results: 15,
            page_token: opts.pageToken ?? null,
          },
          businessId,
        )
        setEvents((prev) => (opts.append ? [...prev, ...res.events] : res.events))
        setConflicts(res.conflicts)
        setNextPageToken(res.next_page_token ?? null)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load Google Calendar events')
      } finally {
        setLoadingEvents(false)
      }
    },
    [businessId, todayOnly],
  )

  const refreshStatus = useCallback(async () => {
    setLoadingStatus(true)
    setError(null)
    try {
      const res = await getGoogleCalendarStatus(businessId)
      setStatus(res)
      if (res.connected && showEvents) {
        await loadEvents()
      } else if (!res.connected) {
        setEvents([])
        setConflicts([])
        setSelectedId(null)
        setDetail(null)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to check Google Calendar status')
    } finally {
      setLoadingStatus(false)
    }
  }, [businessId, showEvents, loadEvents])

  useEffect(() => {
    void refreshStatus()
  }, [refreshStatus])

  const handleConnect = async () => {
    setConnecting(true)
    setError(null)
    try {
      const res = await connectGoogleCalendar(businessId)
      window.location.href = res.authorization_url
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not initiate Google Calendar OAuth')
      setConnecting(false)
    }
  }

  const handleDisconnect = async () => {
    setDisconnecting(true)
    setError(null)
    try {
      const res = await disconnectGoogleCalendar(businessId)
      setStatus(res)
      setConfirmDisconnect(false)
      setEvents([])
      setConflicts([])
      setSelectedId(null)
      setDetail(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to disconnect Google Calendar')
    } finally {
      setDisconnecting(false)
    }
  }

  const handleSelectEvent = async (eventId: string) => {
    setSelectedId(eventId)
    setLoadingDetail(true)
    setError(null)
    try {
      const res = await getGoogleCalendarEventDetail(eventId, businessId)
      setDetail(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load event details')
    } finally {
      setLoadingDetail(false)
    }
  }

  const isConnected = Boolean(status?.connected)

  return (
    <div className="space-y-4">
      {oauthNotice && oauthNotice.toLowerCase().includes('calendar') && (
        <div className="flex items-center gap-2 rounded-xl border border-primary-container/30 bg-primary-container/10 px-4 py-2.5 text-xs text-primary">
          <CheckCircle2 size={15} className="shrink-0" />
          <span>{oauthNotice}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-error/30 bg-error-container/20 px-4 py-2.5 text-xs text-error">
          <AlertCircle size={15} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="rounded-2xl border border-outline-variant bg-surface-container-low p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-primary-container/25 bg-primary-container/10 text-primary-container">
              <CalendarDays size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display text-sm font-bold text-on-surface">
                  Google Calendar (Read-Only)
                </h3>
                {loadingStatus ? (
                  <span className="rounded bg-surface-container-high px-2 py-0.5 text-[10px] text-outline">
                    Checking...
                  </span>
                ) : isConnected ? (
                  <span className="rounded bg-primary-container/15 px-2 py-0.5 text-[10px] font-semibold text-primary">
                    Connected
                  </span>
                ) : (
                  <span className="rounded bg-surface-container-high px-2 py-0.5 text-[10px] font-medium text-outline">
                    {status?.status === 'revoked' ? 'Revoked' : 'Disconnected'}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-on-surface-variant">
                {isConnected && status?.account_email
                  ? `Connected account: ${status.account_email}`
                  : 'Connect Google Calendar to view today’s agenda, upcoming meetings, and scheduling conflicts.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isConnected ? (
              <button
                type="button"
                onClick={handleConnect}
                disabled={connecting || loadingStatus}
                className="inline-flex items-center gap-2 rounded-xl bg-primary-container px-4 py-2 text-xs font-semibold text-on-primary transition hover:opacity-90 disabled:opacity-50"
              >
                {connecting ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <ExternalLink size={14} />
                )}
                <span>{connecting ? 'Redirecting...' : 'Connect Google Calendar'}</span>
              </button>
            ) : (
              <>
                {onAnalyzePrompt && (
                  <button
                    type="button"
                    onClick={() =>
                      onAnalyzePrompt(
                        'Show my schedule for today and identify any scheduling conflicts.',
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-primary-container/30 bg-primary-container/10 px-3 py-2 text-xs font-medium text-primary transition hover:bg-primary-container/20"
                  >
                    <Sparkles size={13} />
                    <span>Analyze Schedule</span>
                  </button>
                )}

                {confirmDisconnect ? (
                  <div className="flex items-center gap-1.5 rounded-xl border border-error/30 bg-error-container/20 px-2.5 py-1.5">
                    <span className="text-[11px] text-error">Disconnect?</span>
                    <button
                      type="button"
                      onClick={handleDisconnect}
                      disabled={disconnecting}
                      className="rounded-lg bg-error px-2 py-1 text-[11px] font-semibold text-on-error"
                    >
                      {disconnecting ? '...' : 'Confirm'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDisconnect(false)}
                      className="rounded-lg px-2 py-1 text-[11px] text-on-surface-variant hover:text-on-surface"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDisconnect(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant bg-surface-container px-3 py-2 text-xs font-medium text-on-surface-variant transition hover:border-error/40 hover:text-error"
                  >
                    <Unlink size={13} />
                    <span>Disconnect</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {showEvents && isConnected && (
        <div className="space-y-4">
          {conflicts.length > 0 && (
            <div className="flex items-start gap-2.5 rounded-xl border border-warning-container/40 bg-warning-container/15 px-4 py-3 text-xs text-warning">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold">
                  {conflicts.length} scheduling conflict{conflicts.length > 1 ? 's' : ''} detected
                </p>
                <p className="mt-0.5 text-[11px] opacity-90">
                  {conflicts
                    .slice(0, 2)
                    .map((c) => `"${c.event_a_title}" overlaps with "${c.event_b_title}"`)
                    .join(' · ')}
                </p>
              </div>
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-12">
            <div className="space-y-3 rounded-2xl border border-outline-variant bg-surface-container-low p-4 lg:col-span-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 rounded-xl border border-outline-variant bg-surface-container p-1">
                  <button
                    type="button"
                    onClick={() => setTodayOnly(false)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                      !todayOnly
                        ? 'bg-primary-container/20 text-primary'
                        : 'text-outline hover:text-on-surface'
                    }`}
                  >
                    Upcoming
                  </button>
                  <button
                    type="button"
                    onClick={() => setTodayOnly(true)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                      todayOnly
                        ? 'bg-primary-container/20 text-primary'
                        : 'text-outline hover:text-on-surface'
                    }`}
                  >
                    Today
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => void loadEvents()}
                  disabled={loadingEvents}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant bg-surface-container px-3 py-1.5 text-xs text-on-surface-variant hover:text-on-surface"
                >
                  <RefreshCw size={12} className={loadingEvents ? 'animate-spin' : ''} />
                  <span>Refresh</span>
                </button>
              </div>

              {loadingEvents && events.length === 0 ? (
                <div className="flex items-center justify-center py-10 text-xs text-outline">
                  <Loader2 size={16} className="mr-2 animate-spin" />
                  Loading calendar events...
                </div>
              ) : events.length === 0 ? (
                <div className="py-10 text-center text-xs text-outline">
                  {todayOnly ? 'No meetings scheduled for today.' : 'No upcoming events found.'}
                </div>
              ) : (
                <div className="max-h-[460px] space-y-2 overflow-y-auto pr-1">
                  {events.map((ev) => {
                    const active = selectedId === ev.id
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => void handleSelectEvent(ev.id)}
                        className={`w-full rounded-xl border p-3 text-left transition ${
                          active
                            ? 'border-primary-container/50 bg-primary-container/10'
                            : 'border-outline-variant/60 bg-surface-container hover:border-outline-variant'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-primary">
                            {formatEventDate(ev.start_time)}
                          </span>
                          {ev.has_conflict && (
                            <span className="rounded bg-warning-container/25 px-1.5 py-0.5 text-[10px] font-semibold text-warning">
                              Conflict
                            </span>
                          )}
                        </div>
                        <p className="mt-1 truncate text-xs font-semibold text-on-surface">
                          {ev.title}
                        </p>
                        <div className="mt-1 flex items-center gap-3 text-[11px] text-outline">
                          <span className="inline-flex items-center gap-1">
                            <Clock size={11} />
                            {ev.all_day
                              ? 'All day'
                              : `${formatEventTime(ev.start_time, ev.all_day)} – ${formatEventTime(ev.end_time, ev.all_day)}`}
                          </span>
                          {ev.location && (
                            <span className="inline-flex truncate items-center gap-1">
                              <MapPin size={11} />
                              {ev.location}
                            </span>
                          )}
                        </div>
                      </button>
                    )
                  })}
                  {nextPageToken && (
                    <button
                      type="button"
                      onClick={() => void loadEvents({ pageToken: nextPageToken, append: true })}
                      disabled={loadingEvents}
                      className="w-full rounded-xl border border-outline-variant bg-surface-container py-2 text-xs font-medium text-on-surface-variant hover:text-on-surface"
                    >
                      {loadingEvents ? 'Loading...' : 'Load more events'}
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-outline-variant bg-surface-container-low p-5 lg:col-span-7">
              {loadingDetail ? (
                <div className="flex h-64 items-center justify-center text-xs text-outline">
                  <Loader2 size={16} className="mr-2 animate-spin" />
                  Loading event details...
                </div>
              ) : detail ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-outline-variant pb-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-display text-base font-bold text-on-surface">
                          {detail.title}
                        </h3>
                        {detail.has_conflict && (
                          <span className="rounded bg-warning-container/25 px-2 py-0.5 text-[10px] font-semibold text-warning">
                            Overlapping Event
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-on-surface-variant">
                        {formatEventDate(detail.start_time)} ·{' '}
                        {detail.all_day
                          ? 'All day'
                          : `${formatEventTime(detail.start_time, detail.all_day)} – ${formatEventTime(detail.end_time, detail.all_day)}`}
                      </p>
                      {detail.location && (
                        <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-outline">
                          <MapPin size={12} />
                          {detail.location}
                        </p>
                      )}
                    </div>

                    {detail.html_link && (
                      <a
                        href={detail.html_link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant bg-surface-container px-3 py-1.5 text-xs font-medium text-on-surface-variant hover:text-on-surface"
                      >
                        <ExternalLink size={12} />
                        <span>Open in Google</span>
                      </a>
                    )}
                  </div>

                  {detail.attendees.length > 0 && (
                    <div>
                      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-on-surface">
                        <Users size={13} className="text-primary-container" />
                        <span>Attendees ({detail.attendees.length})</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {detail.attendees.map((att) => (
                          <span
                            key={att.email}
                            className="rounded-lg border border-outline-variant bg-surface-container px-2.5 py-1 text-[11px] text-on-surface-variant"
                          >
                            {att.display_name || att.email}
                            {att.response_status ? ` · ${att.response_status}` : ''}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="rounded-xl border border-outline-variant/60 bg-surface-container p-4 text-xs leading-relaxed text-on-surface whitespace-pre-wrap">
                    {detail.description?.trim() || 'No description provided for this event.'}
                  </div>
                </div>
              ) : (
                <div className="flex h-64 flex-col items-center justify-center text-center text-xs text-outline">
                  <CalendarDays size={24} className="mb-2 opacity-50" />
                  <p>Select a calendar event to inspect details, attendees, and conflicts.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
