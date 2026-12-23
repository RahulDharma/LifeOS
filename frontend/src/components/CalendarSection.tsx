import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Unlink,
  Users,
  Video,
  X,
} from 'lucide-react'
import {
  aiScheduleCalendar,
  approveCalendarAction,
  connectGoogleCalendar,
  disconnectGoogleCalendar,
  getGoogleCalendarEventDetail,
  getGoogleCalendarStatus,
  listGoogleCalendarEvents,
  rejectCalendarAction,
  requestCancelCalendarEvent,
  requestCreateCalendarEvent,
  requestUpdateCalendarEvent,
} from '../api/client'
import type {
  CalendarAIScheduleResponse,
  CalendarApprovalResponse,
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

  // Event creation, editing, AI scheduling & approval state
  const [schedulerOpen, setSchedulerOpen] = useState(false)
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create')
  const [editingEventId, setEditingEventId] = useState<string | null>(null)
  const [aiPrompt, setAiPrompt] = useState('')
  const [aiRunning, setAiRunning] = useState(false)
  const [aiSuggestion, setAiSuggestion] = useState<CalendarAIScheduleResponse | null>(null)

  const [evTitle, setEvTitle] = useState('')
  const [evStart, setEvStart] = useState('')
  const [evEnd, setEvEnd] = useState('')
  const [evTz, setEvTz] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')
  const [evLocation, setEvLocation] = useState('')
  const [evAttendees, setEvAttendees] = useState('')
  const [evDesc, setEvDesc] = useState('')
  const [addMeetLink, setAddMeetLink] = useState(false)

  const [requestingApproval, setRequestingApproval] = useState(false)
  const [pendingApproval, setPendingApproval] = useState<CalendarApprovalResponse | null>(null)
  const [decidingApproval, setDecidingApproval] = useState(false)
  const [calNotice, setCalNotice] = useState<string | null>(null)
  const [copiedMeet, setCopiedMeet] = useState(false)

  const handleCopyMeetLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      setCopiedMeet(true)
      setTimeout(() => setCopiedMeet(false), 2000)
    } catch {
      setError('Could not copy Meet link to clipboard.')
    }
  }

  const handleRequestAddMeet = async () => {
    if (!detail) return
    setRequestingApproval(true)
    setError(null)
    try {
      const res = await requestUpdateCalendarEvent(
        detail.id,
        { add_meeting_link: true },
        businessId,
      )
      setPendingApproval(res)
      setSchedulerOpen(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to request Google Meet link')
    } finally {
      setRequestingApproval(false)
    }
  }

  const hasEventsScope = Boolean(
    status?.scopes?.includes('https://www.googleapis.com/auth/calendar.events'),
  )

  const handleEnableManagement = async () => {
    setConnecting(true)
    setError(null)
    try {
      const res = await connectGoogleCalendar(businessId, true)
      window.location.href = res.authorization_url
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not initiate Calendar management OAuth')
      setConnecting(false)
    }
  }

  const openCreateForm = () => {
    const start = new Date(Date.now() + 24 * 60 * 60 * 1000)
    start.setMinutes(0, 0, 0)
    const end = new Date(start.getTime() + 60 * 60 * 1000)
    setFormMode('create')
    setEditingEventId(null)
    setEvTitle('')
    setEvStart(start.toISOString())
    setEvEnd(end.toISOString())
    setEvLocation('')
    setEvAttendees('')
    setEvDesc('')
    setAddMeetLink(false)
    setAiSuggestion(null)
    setPendingApproval(null)
    setCalNotice(null)
    setSchedulerOpen(true)
  }

  const openEditForm = () => {
    if (!detail) return
    setFormMode('edit')
    setEditingEventId(detail.id)
    setEvTitle(detail.title)
    setEvStart(detail.start_time)
    setEvEnd(detail.end_time)
    setEvTz(detail.time_zone || evTz)
    setEvLocation(detail.location)
    setEvAttendees(detail.attendees.map((a) => a.email).join(', '))
    setEvDesc(detail.description)
    setPendingApproval(null)
    setCalNotice(null)
    setSchedulerOpen(true)
  }

  const handleAISchedule = async () => {
    if (!aiPrompt.trim()) return
    setAiRunning(true)
    setError(null)
    try {
      const res = await aiScheduleCalendar(
        { instruction: aiPrompt.trim(), time_zone: evTz },
        businessId,
      )
      setAiSuggestion(res)
      if (res.proposed_event) {
        setEvTitle(res.proposed_event.title)
        setEvStart(res.proposed_event.start_time)
        setEvEnd(res.proposed_event.end_time)
        setEvTz(res.proposed_event.time_zone)
        setEvLocation(res.proposed_event.location)
        setAddMeetLink(Boolean(res.proposed_event.add_meeting_link))
      }
      setSchedulerOpen(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI scheduling failed')
    } finally {
      setAiRunning(false)
    }
  }

  const handleRequestApproval = async () => {
    if (!evTitle.trim() || !evStart.trim() || !evEnd.trim()) {
      setError('Title, start time, and end time are required.')
      return
    }
    setRequestingApproval(true)
    setError(null)
    const attendeeList = evAttendees
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    try {
      const res =
        formMode === 'edit' && editingEventId
          ? await requestUpdateCalendarEvent(
              editingEventId,
              {
                title: evTitle.trim(),
                description: evDesc,
                start_time: evStart.trim(),
                end_time: evEnd.trim(),
                time_zone: evTz,
                location: evLocation,
                attendees: attendeeList,
              },
              businessId,
            )
          : await requestCreateCalendarEvent(
              {
                title: evTitle.trim(),
                description: evDesc,
                start_time: evStart.trim(),
                end_time: evEnd.trim(),
                time_zone: evTz,
                location: evLocation,
                attendees: attendeeList,
                add_meeting_link: addMeetLink,
              },
              businessId,
            )
      setPendingApproval(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create calendar approval request')
    } finally {
      setRequestingApproval(false)
    }
  }

  const handleRequestCancel = async () => {
    if (!detail) return
    setRequestingApproval(true)
    setError(null)
    try {
      const res = await requestCancelCalendarEvent(
        detail.id,
        { send_updates: 'all', reason: 'Cancelled via LifeOS' },
        businessId,
      )
      setPendingApproval(res)
      setSchedulerOpen(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to request event cancellation')
    } finally {
      setRequestingApproval(false)
    }
  }

  const handleApproveExecution = async () => {
    if (!pendingApproval) return
    setDecidingApproval(true)
    setError(null)
    try {
      const res = await approveCalendarAction(
        pendingApproval.approval_id,
        pendingApproval.action_hash,
        businessId,
      )
      setPendingApproval(null)
      setSchedulerOpen(false)
      setCalNotice(
        res.meet_link
          ? `Calendar ${res.operation} confirmed (${res.title}) · Meet link: ${res.meet_link}`
          : `Calendar ${res.operation} confirmed on Google Calendar (${res.title}).`,
      )
      await loadEvents()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to execute calendar operation')
    } finally {
      setDecidingApproval(false)
    }
  }

  const handleRejectExecution = async () => {
    if (!pendingApproval) return
    setDecidingApproval(true)
    setError(null)
    try {
      await rejectCalendarAction(pendingApproval.approval_id, businessId)
      setPendingApproval(null)
      setCalNotice('Calendar operation rejected. No changes were made.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reject calendar operation')
    } finally {
      setDecidingApproval(false)
    }
  }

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
                  {hasEventsScope ? 'Google Calendar (Read & Manage)' : 'Google Calendar (Read-Only)'}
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
                {!hasEventsScope && (
                  <button
                    type="button"
                    disabled={connecting}
                    onClick={() => void handleEnableManagement()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-warning-container/40 bg-warning-container/15 px-3 py-2 text-xs font-semibold text-warning hover:bg-warning-container/25"
                  >
                    <ShieldAlert size={13} />
                    <span>Enable Calendar Management</span>
                  </button>
                )}
                {showEvents && (
                  <button
                    type="button"
                    onClick={openCreateForm}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-primary-container/30 bg-primary-container/10 px-3 py-2 text-xs font-semibold text-primary hover:bg-primary-container/20"
                  >
                    <CalendarPlus size={13} />
                    <span>Create Event</span>
                  </button>
                )}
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

      {calNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-primary-container/30 bg-primary-container/10 px-4 py-2.5 text-xs text-primary">
          <CheckCircle2 size={15} className="shrink-0" />
          <span>{calNotice}</span>
        </div>
      )}

      {showEvents && isConnected && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-outline-variant bg-surface-container-low p-4">
          <input
            type="text"
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleAISchedule()
            }}
            placeholder="AI Schedule Assistant: e.g., Schedule a 1-hour sync tomorrow at 3 PM..."
            className="min-w-[240px] flex-1 rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2 text-xs text-on-surface placeholder:text-outline focus:border-primary-container focus:outline-none"
          />
          <button
            type="button"
            disabled={aiRunning || !aiPrompt.trim()}
            onClick={() => void handleAISchedule()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary-container px-4 py-2 text-xs font-semibold text-on-primary transition hover:opacity-90 disabled:opacity-50"
          >
            {aiRunning ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
            <span>{aiRunning ? 'Planning...' : 'AI Propose Slot'}</span>
          </button>
        </div>
      )}

      {showEvents && isConnected && schedulerOpen && (
        <div className="space-y-4 rounded-2xl border border-primary-container/35 bg-surface-container-low p-5">
          <div className="flex items-center justify-between border-b border-outline-variant pb-3">
            <h4 className="font-display text-sm font-bold text-on-surface">
              {pendingApproval
                ? `Approve Calendar ${pendingApproval.operation.toUpperCase()}`
                : formMode === 'edit'
                  ? 'Edit / Reschedule Event'
                  : 'Create Google Calendar Event'}
            </h4>
            <button
              type="button"
              onClick={() => {
                setSchedulerOpen(false)
                setPendingApproval(null)
              }}
              className="rounded-lg p-1 text-outline hover:text-on-surface"
            >
              <X size={15} />
            </button>
          </div>

          {pendingApproval ? (
            <div className="space-y-3 rounded-xl border border-warning-container/40 bg-warning-container/10 p-4 text-xs">
              <p className="font-semibold text-warning">
                Approval Required: Confirm exact calendar changes before executing.
              </p>
              <div className="space-y-1 text-on-surface">
                <p><strong>Operation:</strong> {pendingApproval.operation}</p>
                <p><strong>Title:</strong> {pendingApproval.title}</p>
                {pendingApproval.start_time && (
                  <p><strong>When:</strong> {pendingApproval.start_time} → {pendingApproval.end_time} ({pendingApproval.time_zone})</p>
                )}
                {pendingApproval.location && <p><strong>Location:</strong> {pendingApproval.location}</p>}
                {pendingApproval.attendees.length > 0 && (
                  <p><strong>Attendees:</strong> {pendingApproval.attendees.join(', ')}</p>
                )}
                {pendingApproval.add_meeting_link && (
                  <p className="text-primary"><strong>Google Meet:</strong> Will generate unique Meet conference link (hangoutsMeet)</p>
                )}
              </div>

              {pendingApproval.conflicts.length > 0 && (
                <div className="rounded-lg border border-warning/40 bg-warning-container/20 p-2.5 text-[11px] text-warning">
                  <p className="font-semibold">
                    Conflict detected with {pendingApproval.conflicts.map((c) => `"${c.title}"`).join(', ')}
                  </p>
                  {pendingApproval.suggested_slots.length > 0 && (
                    <p className="mt-1">
                      Suggested open slots: {pendingApproval.suggested_slots.map((s) => formatEventTime(s.start_time, false)).join(', ')}
                    </p>
                  )}
                </div>
              )}

              {!hasEventsScope && (
                <p className="text-[11px] text-warning">
                  Click &ldquo;Enable Calendar Management&rdquo; above to grant <code>calendar.events</code> permission before approving.
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={decidingApproval}
                  onClick={() => void handleApproveExecution()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary-container px-4 py-2 text-xs font-semibold text-on-primary disabled:opacity-50"
                >
                  {decidingApproval ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                  <span>{decidingApproval ? 'Executing...' : 'Approve & Execute'}</span>
                </button>
                <button
                  type="button"
                  disabled={decidingApproval}
                  onClick={() => void handleRejectExecution()}
                  className="rounded-xl border border-error/40 bg-error-container/20 px-4 py-2 text-xs font-semibold text-error"
                >
                  Reject
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {aiSuggestion && (
                <div className="rounded-xl border border-primary-container/30 bg-primary-container/10 p-3 text-xs text-on-surface">
                  <p className="font-semibold text-primary">AI Proposal: {aiSuggestion.summary}</p>
                  {aiSuggestion.suggested_slots.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {aiSuggestion.suggested_slots.map((slot) => (
                        <button
                          key={slot.start_time}
                          type="button"
                          onClick={() => {
                            setEvStart(slot.start_time)
                            setEvEnd(slot.end_time)
                          }}
                          className="rounded-lg border border-primary-container/40 bg-surface-container px-2.5 py-1 text-[11px] text-primary hover:bg-primary-container/20"
                        >
                          Use {formatEventDate(slot.start_time)} {formatEventTime(slot.start_time, false)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="grid gap-2 md:grid-cols-2">
                <input
                  type="text"
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  placeholder="Event title"
                  className="rounded-xl border border-outline-variant bg-surface-container px-3 py-2 text-xs text-on-surface placeholder:text-outline focus:outline-none"
                />
                <input
                  type="text"
                  value={evLocation}
                  onChange={(e) => setEvLocation(e.target.value)}
                  placeholder="Location or link (optional)"
                  className="rounded-xl border border-outline-variant bg-surface-container px-3 py-2 text-xs text-on-surface placeholder:text-outline focus:outline-none"
                />
                <input
                  type="text"
                  value={evStart}
                  onChange={(e) => setEvStart(e.target.value)}
                  placeholder="Start ISO-8601 (e.g. 2026-12-25T15:00:00Z)"
                  className="rounded-xl border border-outline-variant bg-surface-container px-3 py-2 text-xs text-on-surface placeholder:text-outline focus:outline-none"
                />
                <input
                  type="text"
                  value={evEnd}
                  onChange={(e) => setEvEnd(e.target.value)}
                  placeholder="End ISO-8601 (e.g. 2026-12-25T16:00:00Z)"
                  className="rounded-xl border border-outline-variant bg-surface-container px-3 py-2 text-xs text-on-surface placeholder:text-outline focus:outline-none"
                />
                <input
                  type="text"
                  value={evAttendees}
                  onChange={(e) => setEvAttendees(e.target.value)}
                  placeholder="Attendee emails (comma-separated)"
                  className="rounded-xl border border-outline-variant bg-surface-container px-3 py-2 text-xs text-on-surface placeholder:text-outline focus:outline-none"
                />
                <input
                  type="text"
                  value={evTz}
                  onChange={(e) => setEvTz(e.target.value)}
                  placeholder="Time zone (e.g. Asia/Kolkata, UTC)"
                  className="rounded-xl border border-outline-variant bg-surface-container px-3 py-2 text-xs text-on-surface placeholder:text-outline focus:outline-none"
                />
              </div>
              <textarea
                rows={2}
                value={evDesc}
                onChange={(e) => setEvDesc(e.target.value)}
                placeholder="Description (optional)"
                className="w-full rounded-xl border border-outline-variant bg-surface-container p-3 text-xs text-on-surface placeholder:text-outline focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                {formMode === 'create' ? (
                  <label className="inline-flex items-center gap-2 text-xs text-on-surface-variant">
                    <input
                      type="checkbox"
                      checked={addMeetLink}
                      onChange={(e) => setAddMeetLink(e.target.checked)}
                    />
                    <span>Generate Google Meet link</span>
                  </label>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  disabled={requestingApproval}
                  onClick={() => void handleRequestApproval()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary-container px-4 py-2 text-xs font-semibold text-on-primary disabled:opacity-50"
                >
                  {requestingApproval ? <Loader2 size={13} className="animate-spin" /> : <CalendarPlus size={13} />}
                  <span>Request Approval</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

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
                          <div className="flex items-center gap-1">
                            {ev.meet_link && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-primary-container/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                                <Video size={10} />
                                Meet
                              </span>
                            )}
                            {ev.has_conflict && (
                              <span className="rounded bg-warning-container/25 px-1.5 py-0.5 text-[10px] font-semibold text-warning">
                                Conflict
                              </span>
                            )}
                          </div>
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

                    <div className="flex flex-wrap items-center gap-2">
                      {!detail.meet_link && (
                        <button
                          type="button"
                          disabled={requestingApproval}
                          onClick={() => void handleRequestAddMeet()}
                          className="inline-flex items-center gap-1 rounded-xl border border-primary-container/30 bg-primary-container/10 px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary-container/20"
                        >
                          <Video size={12} />
                          <span>Add Google Meet</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={openEditForm}
                        className="inline-flex items-center gap-1 rounded-xl border border-outline-variant bg-surface-container px-3 py-1.5 text-xs font-medium text-on-surface hover:border-primary-container"
                      >
                        <Edit3 size={12} />
                        <span>Edit / Reschedule</span>
                      </button>
                      <button
                        type="button"
                        disabled={requestingApproval}
                        onClick={() => void handleRequestCancel()}
                        className="inline-flex items-center gap-1 rounded-xl border border-error/40 bg-error-container/20 px-3 py-1.5 text-xs font-medium text-error"
                      >
                        <Trash2 size={12} />
                        <span>Cancel Event</span>
                      </button>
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
                  </div>

                  {detail.meet_link && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary-container/30 bg-primary-container/10 px-4 py-3 text-xs">
                      <div className="flex items-center gap-2">
                        <Video size={15} className="text-primary" />
                        <div>
                          <p className="font-semibold text-primary">Google Meet Ready</p>
                          <p className="text-[11px] text-on-surface-variant">{detail.meet_link}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopyMeetLink(detail.meet_link!)}
                          className="inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-surface-container px-2.5 py-1.5 text-[11px] font-medium text-on-surface hover:border-primary-container"
                        >
                          <Copy size={11} />
                          <span>{copiedMeet ? 'Copied!' : 'Copy Link'}</span>
                        </button>
                        <a
                          href={detail.meet_link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-primary-container px-3 py-1.5 text-[11px] font-semibold text-on-primary"
                        >
                          <ExternalLink size={11} />
                          <span>Join Meeting</span>
                        </a>
                      </div>
                    </div>
                  )}

                  {!detail.meet_link && detail.conference_status === 'pending' && (
                    <div className="flex items-center justify-between rounded-xl border border-warning-container/40 bg-warning-container/15 px-4 py-2.5 text-xs text-warning">
                      <span>Google Meet conference creation is pending...</span>
                      <button
                        type="button"
                        onClick={() => void handleSelectEvent(detail.id)}
                        className="rounded-lg border border-warning/40 px-2.5 py-1 text-[11px] font-semibold"
                      >
                        Refresh Status
                      </button>
                    </div>
                  )}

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
