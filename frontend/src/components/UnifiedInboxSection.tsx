import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  Bell,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  Clock,
  Inbox,
  Loader2,
  Mail,
  PenSquare,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react'
import {
  analyzeCommunication,
  createReminderFromCommunication,
  createTaskFromCommunication,
  draftFollowupFromCommunication,
  getCommunicationDetail,
  getCommunicationsBriefing,
  listCommunications,
  prioritizeCommunications,
  requestGmailSendApproval,
} from '../api/client'
import type {
  CommunicationAnalyzeResponse,
  CommunicationBriefingResponse,
  GmailDraftResponse,
  UnifiedCommunicationDetail,
  UnifiedCommunicationItem,
} from '../types/lifeos'

interface UnifiedInboxSectionProps {
  businessId: string | null
  onRunPrompt?: (prompt: string) => void
}

function priorityBadgeClass(priority: string): string {
  if (priority === 'critical') return 'bg-error-container/30 text-error'
  if (priority === 'high') return 'bg-warning-container/25 text-warning'
  if (priority === 'normal') return 'bg-primary-container/15 text-primary'
  return 'bg-surface-container-high text-outline'
}

export function UnifiedInboxSection({ businessId, onRunPrompt }: UnifiedInboxSectionProps) {
  const [tab, setTab] = useState<'all' | 'email' | 'customer'>('all')
  const [sourceFilter, setSourceFilter] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('')
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [needsReplyOnly, setNeedsReplyOnly] = useState(false)
  const [followupDueOnly, setFollowupDueOnly] = useState(false)
  const [overdueOnly, setOverdueOnly] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(1)
  const [prioritizing, setPrioritizing] = useState(false)
  const [actionNotice, setActionNotice] = useState<string | null>(null)
  const [followupDraft, setFollowupDraft] = useState<GmailDraftResponse | null>(null)
  const [followupTone, setFollowupTone] = useState<'professional' | 'friendly' | 'concise'>('professional')
  const [draftingFollowup, setDraftingFollowup] = useState(false)
  const [creatingTask, setCreatingTask] = useState(false)
  const [creatingReminder, setCreatingReminder] = useState(false)

  const [items, setItems] = useState<UnifiedCommunicationItem[]>([])
  const [total, setTotal] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [partialErrors, setPartialErrors] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<UnifiedCommunicationDetail | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)

  const [analysis, setAnalysis] = useState<CommunicationAnalyzeResponse | null>(null)
  const [analyzing, setAnalyzing] = useState(false)

  const [showBriefing, setShowBriefing] = useState(false)
  const [briefing, setBriefing] = useState<CommunicationBriefingResponse | null>(null)
  const [loadingBriefing, setLoadingBriefing] = useState(false)

  const loadList = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await listCommunications(
        {
          tab,
          source: sourceFilter || undefined,
          priority: priorityFilter || undefined,
          unread_only: unreadOnly,
          needs_reply: needsReplyOnly,
          followup_due: followupDueOnly,
          overdue_only: overdueOnly,
          q: searchQuery.trim() || undefined,
          page,
          page_size: 15,
        },
        businessId,
      )
      setItems(res.items)
      setTotal(res.total)
      setHasMore(res.has_more)
      setPartialErrors(res.partial_errors)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load unified inbox')
    } finally {
      setLoading(false)
    }
  }, [businessId, tab, sourceFilter, priorityFilter, unreadOnly, needsReplyOnly, followupDueOnly, overdueOnly, searchQuery, page])

  const handleAIPrioritize = async () => {
    setPrioritizing(true)
    setError(null)
    try {
      const res = await prioritizeCommunications(businessId)
      setItems(res.items)
      setTotal(res.total)
      setHasMore(res.has_more)
      setActionNotice('AI email prioritization updated.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI prioritization failed')
    } finally {
      setPrioritizing(false)
    }
  }

  const handleCreateTask = async () => {
    if (!detail) return
    setCreatingTask(true)
    setError(null)
    try {
      const res = await createTaskFromCommunication(
        detail.id,
        {
          priority: detail.priority === 'critical' || detail.priority === 'high' ? 'high' : 'medium',
          due_label: detail.recommended_followup_date || 'Tomorrow',
        },
        businessId,
      )
      setActionNotice(`Task created: "${res.title}"`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create task')
    } finally {
      setCreatingTask(false)
    }
  }

  const handleCreateReminder = async () => {
    if (!detail) return
    setCreatingReminder(true)
    setError(null)
    try {
      const res = await createReminderFromCommunication(detail.id, {}, businessId)
      setActionNotice(`Reminder set: "${res.title}"`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not set reminder')
    } finally {
      setCreatingReminder(false)
    }
  }

  const handleGenerateFollowup = async () => {
    if (!detail) return
    setDraftingFollowup(true)
    setError(null)
    try {
      const res = await draftFollowupFromCommunication(
        detail.id,
        { tone: followupTone, mode: detail.source === 'gmail' ? 'reply' : 'compose' },
        businessId,
      )
      setFollowupDraft(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to draft follow-up')
    } finally {
      setDraftingFollowup(false)
    }
  }

  const handleRequestFollowupApproval = async () => {
    if (!followupDraft || followupDraft.to.length === 0) return
    setError(null)
    try {
      const res = await requestGmailSendApproval(
        {
          to: followupDraft.to,
          cc: followupDraft.cc,
          bcc: followupDraft.bcc,
          subject: followupDraft.subject,
          body: followupDraft.body,
          thread_id: followupDraft.thread_id,
          in_reply_to: followupDraft.in_reply_to,
          references: followupDraft.references,
        },
        businessId,
      )
      setFollowupDraft(null)
      setActionNotice(`Send approval requested (ID: ${res.approval_id.slice(0, 8)}…). Review in Gmail Compose to approve.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to request send approval')
    }
  }

  useEffect(() => {
    void loadList()
  }, [loadList])

  const handleSelectItem = async (id: string) => {
    setSelectedId(id)
    setLoadingDetail(true)
    setAnalysis(null)
    setFollowupDraft(null)
    setActionNotice(null)
    setError(null)
    try {
      const d = await getCommunicationDetail(id, businessId)
      setDetail(d)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load communication detail')
    } finally {
      setLoadingDetail(false)
    }
  }

  const handleAnalyze = async () => {
    if (!detail) return
    setAnalyzing(true)
    setError(null)
    try {
      const res = await analyzeCommunication(detail.id, businessId)
      setAnalysis(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI communication analysis failed')
    } finally {
      setAnalyzing(false)
    }
  }

  const handleToggleBriefing = async () => {
    const next = !showBriefing
    setShowBriefing(next)
    if (next && !briefing) {
      setLoadingBriefing(true)
      try {
        const res = await getCommunicationsBriefing(businessId)
        setBriefing(res)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to generate daily briefing')
      } finally {
        setLoadingBriefing(false)
      }
    }
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-error/30 bg-error-container/20 px-4 py-2.5 text-xs text-error">
          <AlertCircle size={15} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {actionNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-primary-container/30 bg-primary-container/10 px-4 py-2.5 text-xs text-primary">
          <CheckCircle2 size={15} className="shrink-0" />
          <span>{actionNotice}</span>
        </div>
      )}

      {partialErrors.length > 0 && (
        <div className="rounded-xl border border-warning-container/40 bg-warning-container/15 px-4 py-2 text-[11px] text-warning">
          Partial source notice: {partialErrors.join(' · ')}
        </div>
      )}

      {/* Unified Inbox Toolbar */}
      <div className="rounded-2xl border border-outline-variant bg-surface-container-low p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 rounded-xl border border-outline-variant bg-surface-container p-1">
            {(
              [
                { id: 'all', label: 'All Communications' },
                { id: 'email', label: 'Email (Gmail)' },
                { id: 'customer', label: 'Customer (CRM)' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id)
                  setSourceFilter('')
                  setPage(1)
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  tab === t.id
                    ? 'bg-primary-container/20 text-primary'
                    : 'text-outline hover:text-on-surface'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void handleToggleBriefing()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-primary-container/30 bg-primary-container/10 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary-container/20"
          >
            <Sparkles size={13} />
            <span>{showBriefing ? 'Hide Daily Briefing' : 'Daily Communication Briefing'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-outline" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setPage(1)
              }}
              placeholder="Search sender, recipient, subject, or content..."
              className="w-full rounded-xl border border-outline-variant bg-surface-container py-2 pl-8 pr-3 text-xs text-on-surface placeholder:text-outline focus:border-primary-container focus:outline-none"
            />
          </div>

          <select
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value)
              setPage(1)
            }}
            className="rounded-xl border border-outline-variant bg-surface-container px-3 py-2 text-xs text-on-surface focus:outline-none"
          >
            <option value="">All Sources</option>
            <option value="gmail">Gmail</option>
            <option value="crm">CRM Interactions</option>
            <option value="calendar_context">Calendar Context</option>
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value)
              setPage(1)
            }}
            className="rounded-xl border border-outline-variant bg-surface-container px-3 py-2 text-xs text-on-surface focus:outline-none"
          >
            <option value="">All Priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="normal">Normal</option>
            <option value="low">Low</option>
          </select>

          <button
            type="button"
            onClick={() => {
              setUnreadOnly((u) => !u)
              setPage(1)
            }}
            className={`rounded-xl border px-3 py-2 text-xs font-medium ${
              unreadOnly
                ? 'border-primary-container bg-primary-container/15 text-primary'
                : 'border-outline-variant bg-surface-container text-outline'
            }`}
          >
            Unread
          </button>

          <button
            type="button"
            onClick={() => {
              setNeedsReplyOnly((v) => !v)
              setPage(1)
            }}
            className={`rounded-xl border px-3 py-2 text-xs font-medium ${
              needsReplyOnly
                ? 'border-primary-container bg-primary-container/15 text-primary'
                : 'border-outline-variant bg-surface-container text-outline'
            }`}
          >
            Needs Reply
          </button>

          <button
            type="button"
            onClick={() => {
              setFollowupDueOnly((v) => !v)
              setPage(1)
            }}
            className={`rounded-xl border px-3 py-2 text-xs font-medium ${
              followupDueOnly
                ? 'border-primary-container bg-primary-container/15 text-primary'
                : 'border-outline-variant bg-surface-container text-outline'
            }`}
          >
            Follow-up
          </button>

          <button
            type="button"
            onClick={() => {
              setOverdueOnly((v) => !v)
              setPage(1)
            }}
            className={`rounded-xl border px-3 py-2 text-xs font-medium ${
              overdueOnly
                ? 'border-error/50 bg-error-container/20 text-error'
                : 'border-outline-variant bg-surface-container text-outline'
            }`}
          >
            Overdue
          </button>

          <button
            type="button"
            disabled={prioritizing}
            onClick={() => void handleAIPrioritize()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary-container px-3 py-2 text-xs font-semibold text-on-primary disabled:opacity-50"
          >
            {prioritizing ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
            <span>AI Prioritize</span>
          </button>

          <button
            type="button"
            onClick={() => void loadList()}
            disabled={loading}
            className="rounded-xl border border-outline-variant bg-surface-container p-2 text-on-surface-variant hover:text-on-surface"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Daily Briefing Panel */}
      {showBriefing && (
        <div className="rounded-2xl border border-primary-container/30 bg-surface-container-low p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-display text-sm font-bold text-primary">
              Daily Communication Briefing
            </h4>
            {loadingBriefing && <Loader2 size={14} className="animate-spin text-primary" />}
          </div>
          {briefing && (
            <div className="space-y-3 text-xs">
              <p className="text-on-surface">{briefing.ai_generated_summary}</p>
              {briefing.recommended_actions.length > 0 && (
                <div className="rounded-xl border border-outline-variant/60 bg-surface-container p-3">
                  <p className="font-semibold text-primary">AI-Recommended Next Actions</p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-on-surface-variant">
                    {briefing.recommended_actions.map((act, idx) => (
                      <li key={idx}>{act}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="grid gap-3 md:grid-cols-4">
                <div className="rounded-xl border border-outline-variant/60 bg-surface-container p-3">
                  <p className="font-semibold text-error">
                    Critical ({briefing.critical_emails.length})
                  </p>
                  {briefing.critical_emails.slice(0, 3).map((m) => (
                    <p key={m.id} className="mt-1 truncate text-[11px] text-on-surface-variant">
                      • {m.title}
                    </p>
                  ))}
                </div>
                <div className="rounded-xl border border-outline-variant/60 bg-surface-container p-3">
                  <p className="font-semibold text-warning">
                    High Priority ({briefing.high_priority_emails.length})
                  </p>
                  {briefing.high_priority_emails.slice(0, 3).map((m) => (
                    <p key={m.id} className="mt-1 truncate text-[11px] text-on-surface-variant">
                      • {m.title}
                    </p>
                  ))}
                </div>
                <div className="rounded-xl border border-outline-variant/60 bg-surface-container p-3">
                  <p className="font-semibold text-on-surface">
                    Unanswered Customer ({briefing.unanswered_customer_emails.length})
                  </p>
                  {briefing.unanswered_customer_emails.slice(0, 3).map((m) => (
                    <p key={m.id} className="mt-1 truncate text-[11px] text-on-surface-variant">
                      • {m.customer?.name || m.sender}
                    </p>
                  ))}
                </div>
                <div className="rounded-xl border border-outline-variant/60 bg-surface-container p-3">
                  <p className="font-semibold text-error">
                    Overdue Follow-ups ({briefing.overdue_followups.length})
                  </p>
                  {briefing.overdue_followups.slice(0, 3).map((m) => (
                    <p key={m.id} className="mt-1 truncate text-[11px] text-on-surface-variant">
                      • {m.title}
                    </p>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* List & Detail Split */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-2 rounded-2xl border border-outline-variant bg-surface-container-low p-4 lg:col-span-5">
          <div className="flex items-center justify-between text-[11px] text-outline">
            <span>Showing {items.length} of {total} items</span>
            <span>Page {page}</span>
          </div>

          {loading && items.length === 0 ? (
            <div className="flex items-center justify-center py-10 text-xs text-outline">
              <Loader2 size={16} className="mr-2 animate-spin" />
              Loading unified communications...
            </div>
          ) : items.length === 0 ? (
            <div className="py-10 text-center text-xs text-outline">
              No communication records match your filters.
            </div>
          ) : (
            <div className="max-h-[480px] space-y-2 overflow-y-auto pr-1">
              {items.map((item) => {
                const active = selectedId === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void handleSelectItem(item.id)}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      active
                        ? 'border-primary-container/50 bg-primary-container/10'
                        : 'border-outline-variant/60 bg-surface-container hover:border-outline-variant'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-outline">
                        {item.source === 'gmail' ? (
                          <Mail size={11} className="text-primary" />
                        ) : item.source === 'crm' ? (
                          <Users size={11} className="text-primary" />
                        ) : (
                          <CalendarDays size={11} className="text-primary" />
                        )}
                        <span>{item.source}</span>
                        {item.thread_count > 1 && <span>({item.thread_count})</span>}
                      </span>
                      <div className="flex items-center gap-1">
                        {item.waiting_duration && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-surface-container-high px-1.5 py-0.5 text-[10px] text-warning">
                            <Clock size={9} />
                            {item.waiting_duration}
                          </span>
                        )}
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${priorityBadgeClass(item.priority)}`}>
                          {item.priority}
                        </span>
                      </div>
                    </div>
                    <div className="mt-1 flex items-center gap-1.5">
                      {item.unread && <span className="h-2 w-2 shrink-0 rounded-full bg-primary-container" />}
                      <p className="truncate text-xs font-semibold text-on-surface">{item.title}</p>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-on-surface-variant">
                      {item.sender}
                      {item.customer ? ` · ${item.customer.name}` : ''}
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-[10px] text-outline">{item.preview}</p>
                  </button>
                )
              })}
            </div>
          )}

          {(page > 1 || hasMore) && (
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-outline-variant bg-surface-container px-3 py-1 text-xs text-on-surface disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={!hasMore}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-outline-variant bg-surface-container px-3 py-1 text-xs text-on-surface disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-outline-variant bg-surface-container-low p-5 lg:col-span-7">
          {loadingDetail ? (
            <div className="flex h-64 items-center justify-center text-xs text-outline">
              <Loader2 size={16} className="mr-2 animate-spin" />
              Loading message...
            </div>
          ) : detail ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-outline-variant pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-base font-bold text-on-surface">
                      {detail.title}
                    </h3>
                    <span className={`rounded px-2 py-0.5 text-[10px] font-semibold ${priorityBadgeClass(detail.priority)}`}>
                      {detail.priority}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-on-surface-variant">
                    From: <strong>{detail.sender}</strong>
                    {detail.recipient ? ` → ${detail.recipient}` : ''}
                  </p>
                  {detail.customer && (
                    <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-primary">
                      <UserCheck size={12} />
                      CRM Customer: {detail.customer.name} ({detail.customer.stage})
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={creatingTask}
                    onClick={() => void handleCreateTask()}
                    className="inline-flex items-center gap-1 rounded-xl border border-outline-variant bg-surface-container px-3 py-2 text-xs font-medium text-on-surface hover:border-primary-container"
                  >
                    <CheckSquare size={12} />
                    <span>{creatingTask ? 'Saving…' : 'Create Task'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={creatingReminder}
                    onClick={() => void handleCreateReminder()}
                    className="inline-flex items-center gap-1 rounded-xl border border-outline-variant bg-surface-container px-3 py-2 text-xs font-medium text-on-surface hover:border-primary-container"
                  >
                    <Bell size={12} />
                    <span>{creatingReminder ? 'Saving…' : 'Set Reminder'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={draftingFollowup}
                    onClick={() => void handleGenerateFollowup()}
                    className="inline-flex items-center gap-1 rounded-xl border border-primary-container/30 bg-primary-container/10 px-3 py-2 text-xs font-medium text-primary"
                  >
                    <PenSquare size={12} />
                    <span>{draftingFollowup ? 'Drafting…' : 'Follow-up Draft'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={analyzing}
                    onClick={() => void handleAnalyze()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-primary-container px-3.5 py-2 text-xs font-semibold text-on-primary disabled:opacity-50"
                  >
                    {analyzing ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                    <span>{analyzing ? 'Analyzing...' : 'Analyze with AI'}</span>
                  </button>
                </div>
              </div>

              {detail.priority_reason && (
                <div className="rounded-xl border border-outline-variant/60 bg-surface-container px-3.5 py-2 text-[11px] text-on-surface-variant">
                  <strong className="text-primary">
                    {detail.ai_classified ? 'AI Priority Reason: ' : 'Classification: '}
                  </strong>
                  {detail.priority_reason}
                  {detail.recommended_followup_date && (
                    <span className="ml-2 text-warning">
                      · Recommended follow-up: {detail.recommended_followup_date} (AI suggestion)
                    </span>
                  )}
                </div>
              )}

              {followupDraft && (
                <div className="space-y-2.5 rounded-xl border border-primary-container/35 bg-surface-container p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-primary">Editable Follow-up Draft</span>
                    <div className="flex items-center gap-2">
                      <select
                        value={followupTone}
                        onChange={(e) => setFollowupTone(e.target.value as 'professional' | 'friendly' | 'concise')}
                        className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2 py-1 text-[11px] text-on-surface"
                      >
                        <option value="professional">Professional</option>
                        <option value="friendly">Friendly</option>
                        <option value="concise">Concise</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => void handleGenerateFollowup()}
                        className="rounded-lg border border-outline-variant px-2 py-1 text-[11px] text-primary"
                      >
                        Regenerate
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] text-outline">To: {followupDraft.to.join(', ') || 'No recipient'}</p>
                  <input
                    type="text"
                    value={followupDraft.subject}
                    onChange={(e) => setFollowupDraft({ ...followupDraft, subject: e.target.value })}
                    className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-1.5 text-xs text-on-surface"
                  />
                  <textarea
                    rows={4}
                    value={followupDraft.body}
                    onChange={(e) => setFollowupDraft({ ...followupDraft, body: e.target.value })}
                    className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest p-2.5 text-xs text-on-surface"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setFollowupDraft(null)}
                      className="rounded-lg px-3 py-1.5 text-xs text-outline"
                    >
                      Close
                    </button>
                    <button
                      type="button"
                      disabled={followupDraft.to.length === 0}
                      onClick={() => void handleRequestFollowupApproval()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-primary-container px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
                    >
                      <Send size={12} />
                      <span>Request Send Approval</span>
                    </button>
                  </div>
                </div>
              )}

              {analysis && (
                <div className="space-y-2.5 rounded-xl border border-primary-container/30 bg-primary-container/10 p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-primary">AI Intelligence Summary</span>
                    <span className={`rounded px-2 py-0.5 text-[10px] font-semibold ${priorityBadgeClass(analysis.priority)}`}>
                      {analysis.priority}
                    </span>
                  </div>
                  <p className="text-on-surface">{analysis.summary}</p>
                  {analysis.requests.length > 0 && (
                    <p className="text-on-surface-variant">
                      <strong className="text-on-surface">Requests: </strong>
                      {analysis.requests.join(' · ')}
                    </p>
                  )}
                  {analysis.deadlines.length > 0 && (
                    <p className="text-warning">
                      <strong>Deadlines: </strong>
                      {analysis.deadlines.join(' · ')}
                    </p>
                  )}
                  {analysis.suggested_actions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {analysis.suggested_actions.map((act, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() =>
                            onRunPrompt?.(
                              `Help me ${act.label.toLowerCase()} for "${detail.title}" from ${detail.sender} (require my approval before any external action).`,
                            )
                          }
                          className="rounded-lg border border-primary-container/40 bg-surface-container px-2.5 py-1 text-[11px] font-medium text-primary hover:bg-primary-container/20"
                        >
                          {act.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {detail.body_html ? (
                <iframe
                  title={detail.title}
                  srcDoc={detail.body_html}
                  sandbox=""
                  className="h-[320px] w-full rounded-xl border border-outline-variant bg-white"
                />
              ) : (
                <pre className="max-h-[340px] overflow-y-auto whitespace-pre-wrap rounded-xl border border-outline-variant bg-surface-container p-4 font-sans text-xs leading-relaxed text-on-surface">
                  {detail.body_text || detail.preview}
                </pre>
              )}
            </div>
          ) : (
            <div className="flex h-64 flex-col items-center justify-center text-center text-xs text-outline">
              <Inbox size={24} className="mb-2 opacity-50" />
              <p>Select any communication record to inspect details and run AI triage.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
