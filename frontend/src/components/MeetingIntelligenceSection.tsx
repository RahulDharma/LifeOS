import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  FileText,
  History,
  Loader2,
  Mail,
  Send,
  Sparkles,
  Upload,
} from 'lucide-react'
import {
  analyzeMeetingTranscript,
  createTaskFromMeetingAction,
  draftMeetingFollowup,
  getMeetingSummary,
  listMeetingHistory,
  listUpcomingMeetings,
  prepareMeeting,
  requestGmailSendApproval,
  uploadMeetingTranscript,
} from '../api/client'
import type {
  GmailDraftResponse,
  MeetingActionItem,
  MeetingAnalysisResponse,
  MeetingHistoryItem,
  MeetingPrepResponse,
  UpcomingMeetingCard,
} from '../types/lifeos'

interface MeetingIntelligenceSectionProps {
  businessId: string | null
}

export function MeetingIntelligenceSection({ businessId }: MeetingIntelligenceSectionProps) {
  const [upcoming, setUpcoming] = useState<UpcomingMeetingCard[]>([])
  const [history, setHistory] = useState<MeetingHistoryItem[]>([])
  const [prep, setPrep] = useState<MeetingPrepResponse | null>(null)
  const [preparingId, setPreparingId] = useState<string | null>(null)

  const [meetingTitle, setMeetingTitle] = useState('')
  const [transcriptText, setTranscriptText] = useState('')
  const [analyzing, setAnalyzing] = useState(false)
  const [analysis, setAnalysis] = useState<MeetingAnalysisResponse | null>(null)

  const [followupDraft, setFollowupDraft] = useState<GmailDraftResponse | null>(null)
  const [followupTo, setFollowupTo] = useState('')
  const [followupTone, setFollowupTone] = useState<'professional' | 'friendly' | 'concise'>('professional')
  const [draftingFollowup, setDraftingFollowup] = useState(false)

  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)

  const loadData = useCallback(async () => {
    try {
      const [up, hist] = await Promise.all([
        listUpcomingMeetings(businessId).catch(() => []),
        listMeetingHistory(businessId).catch(() => []),
      ])
      setUpcoming(up)
      setHistory(hist)
    } catch {
      // Keep UI responsive
    }
  }, [businessId])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const handlePrepare = async (eventId: string) => {
    setPreparingId(eventId)
    setError(null)
    try {
      const res = await prepareMeeting(eventId, businessId)
      setPrep(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Meeting preparation failed')
    } finally {
      setPreparingId(null)
    }
  }

  const handleAnalyzeText = async () => {
    if (transcriptText.trim().length < 10) {
      setError('Please enter at least 10 characters of meeting notes or transcript.')
      return
    }
    setAnalyzing(true)
    setError(null)
    setFollowupDraft(null)
    try {
      const res = await analyzeMeetingTranscript(
        {
          meeting_title: meetingTitle.trim() || 'Executive Meeting',
          transcript_text: transcriptText.trim(),
        },
        businessId,
      )
      setAnalysis(res)
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transcript analysis failed')
    } finally {
      setAnalyzing(false)
    }
  }

  const processTranscriptFile = async (file: File) => {
    setAnalyzing(true)
    setError(null)
    setFollowupDraft(null)
    try {
      const res = await uploadMeetingTranscript(
        file,
        meetingTitle.trim() || file.name.replace(/\.[^.]+$/, ''),
        businessId,
      )
      setAnalysis(res)
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transcript upload failed')
    } finally {
      setAnalyzing(false)
    }
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    await processTranscriptFile(file)
    e.target.value = ''
  }

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    if (!isDragging) setIsDragging(true)
  }

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
  }

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (!file) return
    await processTranscriptFile(file)
  }

  const handleCreateTask = async (item: MeetingActionItem) => {
    if (!analysis) return
    setError(null)
    try {
      const res = await createTaskFromMeetingAction(
        {
          analysis_id: analysis.analysis_id,
          meeting_title: analysis.meeting_title,
          title: item.title,
          description: item.description,
          owner: item.owner,
          due_label: item.due_label,
          priority: item.priority,
        },
        businessId,
      )
      setNotice(`Task created: "${res.title}"`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create task')
    }
  }

  const handleDraftFollowup = async () => {
    if (!analysis) return
    setDraftingFollowup(true)
    setError(null)
    try {
      const res = await draftMeetingFollowup(
        {
          to: followupTo
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          meeting_title: analysis.meeting_title,
          summary: analysis.summary,
          decisions: analysis.decisions,
          action_items: analysis.action_items.map((a) => `${a.title} (${a.owner || 'Unassigned'})`),
          unresolved_questions: analysis.unresolved_questions,
          tone: followupTone,
        },
        businessId,
      )
      setFollowupDraft(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate follow-up draft')
    } finally {
      setDraftingFollowup(false)
    }
  }

  const handleRequestSendApproval = async () => {
    if (!followupDraft) return
    const toList = followupTo
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    const recipients = toList.length > 0 ? toList : followupDraft.to
    if (recipients.length === 0) {
      setError('Enter at least one recipient email before requesting send approval.')
      return
    }
    setError(null)
    try {
      const res = await requestGmailSendApproval(
        {
          to: recipients,
          subject: followupDraft.subject,
          body: followupDraft.body,
        },
        businessId,
      )
      setFollowupDraft(null)
      setNotice(`Follow-up send approval created (ID: ${res.approval_id.slice(0, 8)}…).`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to request send approval')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-display text-base font-bold text-on-surface">
            AI Meeting Intelligence
          </h3>
          <p className="text-xs text-on-surface-variant">
            Pre-meeting briefs, TXT/DOCX/PDF transcript analysis, action-item tasks, and approval-gated follow-ups
          </p>
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-primary-container/30 bg-primary-container/10 px-4 py-2.5 text-xs text-primary">
          <CheckCircle2 size={15} className="shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-error/30 bg-error-container/20 px-4 py-2.5 text-xs text-error">
          <AlertCircle size={15} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Upcoming Meetings + Prepare */}
      {upcoming.length > 0 && (
        <div className="rounded-2xl border border-outline-variant bg-surface-container-low p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-on-surface">
            <CalendarDays size={15} className="text-primary-container" />
            <span>Upcoming Meetings ({upcoming.length})</span>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {upcoming.slice(0, 6).map((m) => (
              <div
                key={m.id}
                className="flex flex-col justify-between rounded-xl border border-outline-variant/60 bg-surface-container p-3.5 text-xs"
              >
                <div>
                  <p className="font-semibold text-on-surface line-clamp-1">{m.title}</p>
                  <p className="mt-0.5 text-[11px] text-outline">{m.start_time.slice(0, 16)}</p>
                  {m.participants.length > 0 && (
                    <p className="mt-1 truncate text-[10px] text-on-surface-variant">
                      {m.participants.join(', ')}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={preparingId === m.id}
                  onClick={() => void handlePrepare(m.id)}
                  className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary-container px-3 py-1.5 text-[11px] font-semibold text-on-primary disabled:opacity-50"
                >
                  {preparingId === m.id ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                  <span>Prepare Meeting</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Preparation Brief */}
      {prep && (
        <div className="rounded-2xl border border-primary-container/35 bg-surface-container-low p-5 space-y-3 text-xs">
          <div className="flex items-center justify-between border-b border-outline-variant pb-2">
            <h4 className="font-display text-sm font-bold text-primary">
              Preparation Brief: {prep.title}
            </h4>
            <span className="text-[11px] text-outline">{prep.participants.length} participants</span>
          </div>
          <p className="text-on-surface">{prep.ai_generated_brief}</p>
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-outline-variant/60 bg-surface-container p-3">
              <p className="font-semibold text-primary">Discussion Points</p>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-on-surface-variant">
                {prep.discussion_points.map((d, i) => <li key={i}>{d}</li>)}
              </ul>
            </div>
            <div className="rounded-xl border border-outline-variant/60 bg-surface-container p-3">
              <p className="font-semibold text-primary">Questions to Ask</p>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-on-surface-variant">
                {prep.questions_to_ask.map((q, i) => <li key={i}>{q}</li>)}
              </ul>
            </div>
            <div className="rounded-xl border border-outline-variant/60 bg-surface-container p-3">
              <p className="font-semibold text-primary">Objectives</p>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-on-surface-variant">
                {prep.objectives.map((o, i) => <li key={i}>{o}</li>)}
              </ul>
            </div>
          </div>
          {prep.missing_context.length > 0 && (
            <p className="text-[11px] text-warning">
              Missing context: {prep.missing_context.join(' · ')}
            </p>
          )}
        </div>
      )}

      {/* Transcript Analysis + History */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-4 rounded-2xl border border-outline-variant bg-surface-container-low p-5 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-on-surface">
              <FileText size={15} className="text-primary-container" />
              <span>Analyze Meeting Transcript or Notes</span>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-outline-variant bg-surface-container px-3 py-1.5 text-xs font-medium text-on-surface hover:border-primary-container">
              <Upload size={12} />
              <span>Upload TXT / DOCX / PDF</span>
              <input
                type="file"
                accept=".txt,.md,.pdf,.docx"
                onChange={(e) => void handleFileUpload(e)}
                className="hidden"
              />
            </label>
          </div>

          <input
            type="text"
            value={meetingTitle}
            onChange={(e) => setMeetingTitle(e.target.value)}
            placeholder="Meeting title (e.g. Q1 Enterprise Alignment)"
            className="w-full rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2 text-xs text-on-surface placeholder:text-outline focus:outline-none"
          />

          <div
            onDragOver={handleDragOver}
            onDragEnter={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={(e) => void handleDrop(e)}
            className={`rounded-xl border-2 border-dashed p-4 text-center transition ${
              isDragging
                ? 'border-primary-container bg-primary-container/10'
                : 'border-outline-variant/70 bg-surface-container/60 hover:border-outline-variant'
            }`}
          >
            <Upload size={18} className="mx-auto mb-1.5 text-primary-container" />
            <p className="text-xs font-medium text-on-surface">
              {isDragging
                ? 'Drop transcript file to analyze'
                : 'Drag & drop a .txt, .md, .docx, or .pdf transcript here'}
            </p>
            <p className="mt-0.5 text-[11px] text-outline">
              Or use the Upload button above · Max 5 MB
            </p>
          </div>

          <textarea
            rows={4}
            value={transcriptText}
            onChange={(e) => setTranscriptText(e.target.value)}
            placeholder="Paste meeting transcript or notes here..."
            className="w-full rounded-xl border border-outline-variant bg-surface-container p-3 text-xs text-on-surface placeholder:text-outline focus:outline-none"
          />

          <div className="flex justify-end">
            <button
              type="button"
              disabled={analyzing || transcriptText.trim().length < 10}
              onClick={() => void handleAnalyzeText()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary-container px-4 py-2 text-xs font-semibold text-on-primary disabled:opacity-50"
            >
              {analyzing ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
              <span>{analyzing ? 'Analyzing...' : 'Analyze Transcript'}</span>
            </button>
          </div>

          {analysis && (
            <div className="space-y-4 border-t border-outline-variant pt-4 text-xs">
              <h4 className="font-display text-sm font-bold text-on-surface">
                {analysis.meeting_title}
              </h4>
              <p className="text-on-surface-variant">{analysis.summary}</p>

              {analysis.decisions.length > 0 && (
                <div>
                  <p className="font-bold text-primary">Decisions Made</p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-on-surface-variant">
                    {analysis.decisions.map((d, i) => <li key={i}>{d}</li>)}
                  </ul>
                </div>
              )}

              {analysis.action_items.length > 0 && (
                <div className="space-y-2">
                  <p className="font-bold text-primary">Extracted Action Items</p>
                  {analysis.action_items.map((item, i) => (
                    <div
                      key={i}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-outline-variant/60 bg-surface-container p-3"
                    >
                      <div>
                        <p className="font-semibold text-on-surface">{item.title}</p>
                        <p className="text-[11px] text-outline">
                          Owner: {item.owner || 'Unassigned'} · Due: {item.due_label} · Priority: {item.priority}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCreateTask(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-primary-container/40 bg-primary-container/10 px-2.5 py-1 text-[11px] font-semibold text-primary"
                      >
                        <CheckSquare size={11} />
                        <span>Create Task</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <input
                  type="text"
                  value={followupTo}
                  onChange={(e) => setFollowupTo(e.target.value)}
                  placeholder="Recipient emails for follow-up (comma-separated)"
                  className="min-w-[220px] flex-1 rounded-xl border border-outline-variant bg-surface-container px-3 py-1.5 text-xs text-on-surface placeholder:text-outline"
                />
                <select
                  value={followupTone}
                  onChange={(e) => setFollowupTone(e.target.value as 'professional' | 'friendly' | 'concise')}
                  className="rounded-xl border border-outline-variant bg-surface-container px-2.5 py-1.5 text-xs text-on-surface"
                >
                  <option value="professional">Professional</option>
                  <option value="friendly">Friendly</option>
                  <option value="concise">Concise</option>
                </select>
                <button
                  type="button"
                  disabled={draftingFollowup}
                  onClick={() => void handleDraftFollowup()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-primary-container/30 bg-primary-container/10 px-3 py-1.5 text-xs font-semibold text-primary"
                >
                  <Mail size={12} />
                  <span>{draftingFollowup ? 'Drafting...' : 'Generate Follow-up Email'}</span>
                </button>
              </div>

              {followupDraft && (
                <div className="space-y-2 rounded-xl border border-primary-container/35 bg-surface-container p-4">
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
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => void handleRequestSendApproval()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-primary-container px-3 py-1.5 text-xs font-semibold text-on-primary"
                    >
                      <Send size={12} />
                      <span>Request Send Approval</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Meeting History */}
        <div className="rounded-2xl border border-outline-variant bg-surface-container-low p-4 lg:col-span-4">
          <div className="mb-3 flex items-center gap-1.5 text-xs font-bold text-on-surface">
            <History size={14} className="text-primary-container" />
            <span>Meeting History</span>
          </div>
          {history.length === 0 ? (
            <p className="py-6 text-center text-xs text-outline">No analyzed meetings yet.</p>
          ) : (
            <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
              {history.map((h) => (
                <button
                  key={h.analysis_id}
                  type="button"
                  onClick={() => void getMeetingSummary(h.analysis_id, businessId).then(setAnalysis)}
                  className="w-full rounded-xl border border-outline-variant/60 bg-surface-container p-3 text-left hover:border-outline-variant"
                >
                  <p className="truncate text-xs font-semibold text-on-surface">{h.meeting_title}</p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] text-on-surface-variant">{h.summary}</p>
                  <p className="mt-1 text-[10px] text-outline">
                    {h.decision_count} decisions · {h.action_item_count} action items
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
