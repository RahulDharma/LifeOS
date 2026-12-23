import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Mail,
  PenSquare,
  RefreshCw,
  Reply,
  ReplyAll,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Unlink,
  X,
} from 'lucide-react'
import {
  approveAndSendGmail,
  connectGoogleGmail,
  disconnectGoogleGmail,
  draftGmailEmail,
  getGmailMessageDetail,
  getGoogleStatus,
  listGmailMessages,
  rejectGmailSendApproval,
  requestGmailSendApproval,
} from '../api/client'
import type {
  GmailMessageDetailResponse,
  GmailMessageSummary,
  GmailSendApprovalResponse,
  GoogleConnectionStatusResponse,
} from '../types/lifeos'

interface GmailSectionProps {
  businessId: string | null
  showInbox?: boolean
  onSummarizePrompt?: (prompt: string) => void
  oauthNotice?: string | null
}

export function GmailSection({
  businessId,
  showInbox = true,
  onSummarizePrompt,
  oauthNotice,
}: GmailSectionProps) {
  const [status, setStatus] = useState<GoogleConnectionStatusResponse | null>(null)
  const [loadingStatus, setLoadingStatus] = useState(true)
  const [connecting, setConnecting] = useState(false)
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [messages, setMessages] = useState<GmailMessageSummary[]>([])
  const [nextPageToken, setNextPageToken] = useState<string | null>(null)
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [unreadOnly, setUnreadOnly] = useState(false)

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<GmailMessageDetailResponse | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)

  // Compose / Reply / Approval state
  const [composerOpen, setComposerOpen] = useState(false)
  const [composeMode, setComposeMode] = useState<'compose' | 'reply' | 'reply_all'>('compose')
  const [composeTone, setComposeTone] = useState<'professional' | 'friendly' | 'concise'>('professional')
  const [aiInstruction, setAiInstruction] = useState('')
  const [draftTo, setDraftTo] = useState('')
  const [draftCc, setDraftCc] = useState('')
  const [draftBcc, setDraftBcc] = useState('')
  const [draftSubject, setDraftSubject] = useState('')
  const [draftBody, setDraftBody] = useState('')
  const [draftThreadId, setDraftThreadId] = useState<string | null>(null)
  const [draftInReplyTo, setDraftInReplyTo] = useState<string | null>(null)
  const [draftReferences, setDraftReferences] = useState<string | null>(null)
  const [replyTargetId, setReplyTargetId] = useState<string | null>(null)
  const [drafting, setDrafting] = useState(false)
  const [requestingApproval, setRequestingApproval] = useState(false)
  const [pendingApproval, setPendingApproval] = useState<GmailSendApprovalResponse | null>(null)
  const [decidingApproval, setDecidingApproval] = useState(false)
  const [sentNotice, setSentNotice] = useState<string | null>(null)

  const hasSendScope = Boolean(
    status?.scopes?.includes('https://www.googleapis.com/auth/gmail.send'),
  )

  const splitEmails = (raw: string) =>
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)

  const openCompose = () => {
    setComposeMode('compose')
    setReplyTargetId(null)
    setDraftThreadId(null)
    setDraftInReplyTo(null)
    setDraftReferences(null)
    setDraftTo('')
    setDraftCc('')
    setDraftBcc('')
    setDraftSubject('')
    setDraftBody('')
    setAiInstruction('')
    setPendingApproval(null)
    setSentNotice(null)
    setComposerOpen(true)
  }

  const openReply = async (mode: 'reply' | 'reply_all') => {
    if (!detail) return
    setComposeMode(mode)
    setReplyTargetId(detail.id)
    setPendingApproval(null)
    setSentNotice(null)
    setComposerOpen(true)
    setDrafting(true)
    setError(null)
    try {
      const res = await draftGmailEmail(
        {
          mode,
          tone: composeTone,
          instruction: 'Draft a helpful reply.',
          reply_to_message_id: detail.id,
        },
        businessId,
      )
      setDraftTo(res.to.join(', '))
      setDraftCc(res.cc.join(', '))
      setDraftBcc(res.bcc.join(', '))
      setDraftSubject(res.subject)
      setDraftBody(res.body)
      setDraftThreadId(res.thread_id ?? null)
      setDraftInReplyTo(res.in_reply_to ?? null)
      setDraftReferences(res.references ?? null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to prepare reply draft')
    } finally {
      setDrafting(false)
    }
  }

  const handleGenerateDraft = async (modeOverride?: 'improve') => {
    setDrafting(true)
    setError(null)
    try {
      const res = await draftGmailEmail(
        {
          mode: modeOverride ?? composeMode,
          tone: composeTone,
          instruction:
            modeOverride === 'improve'
              ? 'Improve grammar, clarity, and tone while preserving meaning.'
              : aiInstruction.trim() || 'Draft a clear executive email.',
          to: splitEmails(draftTo),
          cc: splitEmails(draftCc),
          bcc: splitEmails(draftBcc),
          subject: draftSubject,
          body: draftBody,
          reply_to_message_id: replyTargetId,
        },
        businessId,
      )
      if (res.to.length > 0 && !draftTo.trim()) setDraftTo(res.to.join(', '))
      if (res.cc.length > 0 && !draftCc.trim()) setDraftCc(res.cc.join(', '))
      setDraftSubject(res.subject)
      setDraftBody(res.body)
      setDraftThreadId(res.thread_id ?? draftThreadId)
      setDraftInReplyTo(res.in_reply_to ?? draftInReplyTo)
      setDraftReferences(res.references ?? draftReferences)
      setPendingApproval(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate AI draft')
    } finally {
      setDrafting(false)
    }
  }

  const handleRequestApproval = async () => {
    const toList = splitEmails(draftTo)
    if (toList.length === 0 || !draftSubject.trim() || !draftBody.trim()) {
      setError('Recipient (To), Subject, and Body are required before requesting approval.')
      return
    }
    setRequestingApproval(true)
    setError(null)
    try {
      const res = await requestGmailSendApproval(
        {
          to: toList,
          cc: splitEmails(draftCc),
          bcc: splitEmails(draftBcc),
          subject: draftSubject.trim(),
          body: draftBody.trim(),
          thread_id: draftThreadId,
          in_reply_to: draftInReplyTo,
          references: draftReferences,
        },
        businessId,
      )
      setPendingApproval(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create send approval request')
    } finally {
      setRequestingApproval(false)
    }
  }

  const handleApproveAndSend = async () => {
    if (!pendingApproval) return
    setDecidingApproval(true)
    setError(null)
    try {
      const res = await approveAndSendGmail(
        pendingApproval.approval_id,
        {
          to: splitEmails(draftTo),
          cc: splitEmails(draftCc),
          bcc: splitEmails(draftBcc),
          subject: draftSubject.trim(),
          body: draftBody.trim(),
          draft_hash: pendingApproval.draft_hash,
        },
        businessId,
      )
      setPendingApproval(null)
      setComposerOpen(false)
      setSentNotice(
        `Email sent via Gmail (ID: ${res.gmail_message_id || 'confirmed'}) to ${res.to.join(', ')}.`,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send email')
    } finally {
      setDecidingApproval(false)
    }
  }

  const handleRejectApproval = async () => {
    if (!pendingApproval) return
    setDecidingApproval(true)
    setError(null)
    try {
      await rejectGmailSendApproval(pendingApproval.approval_id, businessId)
      setPendingApproval(null)
      setSentNotice('Send request rejected. No email was sent.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reject send request')
    } finally {
      setDecidingApproval(false)
    }
  }

  const handleEnableSend = async () => {
    setConnecting(true)
    setError(null)
    try {
      const res = await connectGoogleGmail(businessId, true)
      window.location.href = res.authorization_url
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initiate Gmail Send OAuth')
      setConnecting(false)
    }
  }

  const loadInbox = useCallback(
    async (opts: { pageToken?: string | null; append?: boolean } = {}) => {
      setLoadingMessages(true)
      setError(null)
      try {
        const res = await listGmailMessages(
          {
            max_results: 12,
            page_token: opts.pageToken ?? null,
            q: searchQuery.trim() || undefined,
            unread_only: unreadOnly,
          },
          businessId,
        )
        setMessages((prev) => (opts.append ? [...prev, ...res.messages] : res.messages))
        setNextPageToken(res.next_page_token ?? null)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load Gmail inbox')
      } finally {
        setLoadingMessages(false)
      }
    },
    [businessId, searchQuery, unreadOnly],
  )

  const loadStatus = useCallback(async () => {
    setLoadingStatus(true)
    setError(null)
    try {
      const st = await getGoogleStatus(businessId)
      setStatus(st)
      if (st.connected && showInbox) {
        void loadInbox()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to check Gmail status')
    } finally {
      setLoadingStatus(false)
    }
  }, [businessId, showInbox, loadInbox])

  useEffect(() => {
    void loadStatus()
  }, [loadStatus])

  async function handleConnect() {
    setConnecting(true)
    setError(null)
    try {
      const res = await connectGoogleGmail(businessId)
      window.location.href = res.authorization_url
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start Google OAuth')
      setConnecting(false)
    }
  }

  async function handleDisconnect() {
    setDisconnecting(true)
    setError(null)
    try {
      const res = await disconnectGoogleGmail(businessId)
      setStatus(res)
      setMessages([])
      setDetail(null)
      setSelectedId(null)
      setConfirmDisconnect(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to disconnect Gmail')
    } finally {
      setDisconnecting(false)
    }
  }

  async function handleSelectMessage(msgId: string) {
    setSelectedId(msgId)
    setLoadingDetail(true)
    setError(null)
    try {
      const d = await getGmailMessageDetail(msgId, businessId)
      setDetail(d)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load email details')
    } finally {
      setLoadingDetail(false)
    }
  }

  return (
    <div className="space-y-4">
      {oauthNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-primary-container/35 bg-surface-container-high px-4 py-3 text-xs text-primary">
          <CheckCircle2 size={15} className="shrink-0 text-primary-container" />
          <span>{oauthNotice}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-error/35 bg-error-container px-4 py-3 text-xs text-on-error-container">
          <AlertCircle size={15} className="shrink-0 text-error" />
          <span>{error}</span>
        </div>
      )}

      {/* Connection Card */}
      <div className="rounded-2xl border border-outline-variant bg-surface-container-low p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl border border-outline-variant bg-surface-container-high text-primary-container">
              <Mail size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display text-sm font-bold text-on-surface">
                  {hasSendScope ? 'Gmail (Read & Send)' : 'Gmail (Read-Only)'}
                </h3>
                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                    status?.connected
                      ? 'bg-surface-container-high text-primary'
                      : 'bg-surface-container text-outline'
                  }`}
                >
                  {loadingStatus ? 'Checking…' : status?.connected ? 'Connected' : status?.status ?? 'Disconnected'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-outline">
                {status?.connected && status.account_email
                  ? `Connected account: ${status.account_email}`
                  : 'Connect your Google account with read-only Gmail access to summarize and triage emails.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {status?.connected ? (
              <>
                {!hasSendScope && (
                  <button
                    type="button"
                    disabled={connecting}
                    onClick={() => void handleEnableSend()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-warning-container/50 bg-warning-container/15 px-3 py-2 text-xs font-semibold text-warning hover:bg-warning-container/25"
                  >
                    <ShieldAlert size={14} />
                    <span>Enable Gmail Send</span>
                  </button>
                )}
                {showInbox && (
                  <button
                    type="button"
                    onClick={openCompose}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-primary-container/40 bg-surface-container-high px-3 py-2 text-xs font-semibold text-primary hover:border-primary"
                  >
                    <PenSquare size={14} />
                    <span>Compose</span>
                  </button>
                )}
                {onSummarizePrompt && (
                  <button
                    type="button"
                    onClick={() =>
                      onSummarizePrompt('Summarize my unread Gmail messages and highlight urgent replies.')
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary-container px-3 py-2 text-xs font-bold text-on-primary-container hover:bg-primary"
                  >
                    <Sparkles size={14} />
                    <span>Summarize Unread with AI</span>
                  </button>
                )}
                {!confirmDisconnect ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDisconnect(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-xs font-semibold text-on-surface-variant hover:border-error/40 hover:text-error"
                  >
                    <Unlink size={14} />
                    <span>Disconnect</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5 rounded-lg border border-error/40 bg-error-container px-2.5 py-1.5 text-xs">
                    <span className="text-on-error-container">Revoke access?</span>
                    <button
                      type="button"
                      disabled={disconnecting}
                      onClick={() => void handleDisconnect()}
                      className="rounded bg-error px-2 py-0.5 text-[11px] font-bold text-[#2d0003]"
                    >
                      {disconnecting ? 'Revoking…' : 'Confirm'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDisconnect(false)}
                      className="px-1.5 text-[11px] text-on-error-container/80 hover:text-white"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </>
            ) : (
              <button
                type="button"
                disabled={connecting || loadingStatus}
                onClick={() => void handleConnect()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary-container px-4 py-2 text-xs font-bold text-on-primary-container hover:bg-primary disabled:opacity-50"
              >
                {connecting ? <Loader2 size={14} className="animate-spin" /> : <ExternalLink size={14} />}
                <span>Connect Gmail</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {sentNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-primary-container/35 bg-surface-container-high px-4 py-3 text-xs text-primary">
          <CheckCircle2 size={15} className="shrink-0 text-primary-container" />
          <span>{sentNotice}</span>
        </div>
      )}

      {/* Compose / Reply / Approval Drawer */}
      {showInbox && status?.connected && composerOpen && (
        <div className="rounded-2xl border border-primary-container/35 bg-surface-container-low p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-outline-variant pb-3">
            <div className="flex items-center gap-2">
              <PenSquare size={16} className="text-primary-container" />
              <h4 className="font-display text-sm font-bold text-on-surface">
                {pendingApproval
                  ? 'Approve Email Before Sending'
                  : composeMode === 'reply_all'
                    ? 'Reply All'
                    : composeMode === 'reply'
                      ? 'Reply'
                      : 'Compose New Email'}
              </h4>
            </div>
            <button
              type="button"
              onClick={() => {
                setComposerOpen(false)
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
                Explicit Approval Required: Review exact recipient, subject, and body before sending.
              </p>
              <div className="space-y-1 text-on-surface">
                <p><strong>To:</strong> {pendingApproval.to.join(', ')}</p>
                {pendingApproval.cc.length > 0 && <p><strong>CC:</strong> {pendingApproval.cc.join(', ')}</p>}
                {pendingApproval.bcc.length > 0 && <p><strong>BCC:</strong> {pendingApproval.bcc.join(', ')}</p>}
                <p><strong>Subject:</strong> {pendingApproval.subject}</p>
              </div>
              <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg border border-outline-variant bg-surface-container-lowest p-3 font-sans text-xs text-on-surface">
                {pendingApproval.body}
              </pre>
              {!hasSendScope && (
                <p className="text-[11px] text-warning">
                  Note: You must click &ldquo;Enable Gmail Send&rdquo; above to grant <code>gmail.send</code> permission before approving.
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={decidingApproval}
                  onClick={() => void handleApproveAndSend()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary-container px-4 py-2 text-xs font-bold text-on-primary-container hover:bg-primary disabled:opacity-50"
                >
                  {decidingApproval ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                  <span>{decidingApproval ? 'Sending…' : 'Approve & Send'}</span>
                </button>
                <button
                  type="button"
                  disabled={decidingApproval}
                  onClick={() => void handleRejectApproval()}
                  className="rounded-lg border border-error/40 bg-error-container/30 px-4 py-2 text-xs font-semibold text-error hover:bg-error-container/50"
                >
                  Reject
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={aiInstruction}
                  onChange={(e) => setAiInstruction(e.target.value)}
                  placeholder="AI prompt: e.g., Follow up on Q1 pricing proposal..."
                  className="min-w-[220px] flex-1 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface placeholder-outline outline-none"
                />
                <select
                  value={composeTone}
                  onChange={(e) => setComposeTone(e.target.value as 'professional' | 'friendly' | 'concise')}
                  className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-2 text-xs text-on-surface outline-none"
                >
                  <option value="professional">Professional</option>
                  <option value="friendly">Friendly</option>
                  <option value="concise">Concise</option>
                </select>
                <button
                  type="button"
                  disabled={drafting}
                  onClick={() => void handleGenerateDraft()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-primary-container/40 bg-surface-container-high px-3 py-2 text-xs font-semibold text-primary hover:border-primary disabled:opacity-50"
                >
                  {drafting ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                  <span>AI Draft</span>
                </button>
                <button
                  type="button"
                  disabled={drafting || !draftBody.trim()}
                  onClick={() => void handleGenerateDraft('improve')}
                  className="rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-xs text-on-surface-variant hover:text-on-surface disabled:opacity-50"
                >
                  Improve Grammar
                </button>
              </div>

              <div className="grid gap-2 md:grid-cols-3">
                <input
                  type="text"
                  value={draftTo}
                  onChange={(e) => setDraftTo(e.target.value)}
                  placeholder="To (comma-separated)"
                  className="rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface placeholder-outline outline-none"
                />
                <input
                  type="text"
                  value={draftCc}
                  onChange={(e) => setDraftCc(e.target.value)}
                  placeholder="CC (optional)"
                  className="rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface placeholder-outline outline-none"
                />
                <input
                  type="text"
                  value={draftBcc}
                  onChange={(e) => setDraftBcc(e.target.value)}
                  placeholder="BCC (optional)"
                  className="rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface placeholder-outline outline-none"
                />
              </div>

              <input
                type="text"
                value={draftSubject}
                onChange={(e) => setDraftSubject(e.target.value)}
                placeholder="Subject"
                className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface placeholder-outline outline-none"
              />

              <textarea
                rows={6}
                value={draftBody}
                onChange={(e) => setDraftBody(e.target.value)}
                placeholder="Write or generate your email draft..."
                className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest p-3 text-xs leading-relaxed text-on-surface placeholder-outline outline-none"
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={requestingApproval || drafting}
                  onClick={() => void handleRequestApproval()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary-container px-4 py-2 text-xs font-bold text-on-primary-container hover:bg-primary disabled:opacity-50"
                >
                  {requestingApproval ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                  <span>Request Send Approval</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Live Inbox & Detail Split */}
      {showInbox && status?.connected && (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Inbox List */}
          <div className="rounded-2xl border border-outline-variant bg-surface-container-low p-4 lg:col-span-5">
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void loadInbox()
              }}
              className="flex items-center gap-2"
            >
              <div className="flex flex-1 items-center gap-2 rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5">
                <Search size={13} className="text-outline" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search Gmail…"
                  className="w-full bg-transparent text-xs text-on-surface placeholder-outline outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setUnreadOnly((u) => !u)}
                className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
                  unreadOnly
                    ? 'border-primary-container bg-surface-container-high text-primary'
                    : 'border-outline-variant bg-surface-container text-outline'
                }`}
              >
                Unread
              </button>
              <button
                type="button"
                onClick={() => void loadInbox()}
                className="rounded-lg border border-outline-variant bg-surface-container p-1.5 text-on-surface-variant hover:text-on-surface"
                aria-label="Refresh inbox"
              >
                <RefreshCw size={14} className={loadingMessages ? 'animate-spin' : ''} />
              </button>
            </form>

            <div className="mt-3 max-h-[460px] divide-y divide-outline-variant overflow-y-auto">
              {messages.length === 0 && !loadingMessages ? (
                <p className="py-8 text-center text-xs text-outline">No messages found.</p>
              ) : (
                messages.map((msg) => (
                  <button
                    key={msg.id}
                    type="button"
                    onClick={() => void handleSelectMessage(msg.id)}
                    className={`w-full px-2 py-3 text-left transition-colors ${
                      selectedId === msg.id
                        ? 'bg-surface-container-high'
                        : 'hover:bg-surface-container'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 truncate text-xs font-semibold text-on-surface">
                        {msg.unread && (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-primary-container" />
                        )}
                        <span className="truncate">{msg.sender}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-outline">
                        {msg.date.slice(0, 16)}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[11px] font-medium text-on-surface-variant">
                      {msg.subject}
                    </div>
                    <p className="mt-0.5 line-clamp-1 text-[11px] text-outline">{msg.snippet}</p>
                  </button>
                ))
              )}
            </div>

            {nextPageToken && (
              <button
                type="button"
                disabled={loadingMessages}
                onClick={() => void loadInbox({ pageToken: nextPageToken, append: true })}
                className="mt-3 w-full rounded-lg border border-outline-variant bg-surface-container py-2 text-xs font-semibold text-primary hover:bg-surface-container-high"
              >
                {loadingMessages ? 'Loading…' : 'Load older messages'}
              </button>
            )}
          </div>

          {/* Email Detail View */}
          <div className="rounded-2xl border border-outline-variant bg-surface-container-low p-5 lg:col-span-7">
            {loadingDetail ? (
              <div className="flex h-64 items-center justify-center gap-2 text-xs text-outline">
                <Loader2 size={15} className="animate-spin" />
                <span>Loading email…</span>
              </div>
            ) : detail ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-outline-variant pb-3">
                  <div>
                    <h4 className="font-display text-base font-bold text-on-surface">
                      {detail.subject}
                    </h4>
                    <p className="mt-1 text-xs text-on-surface-variant">
                      From: <span className="font-semibold text-on-surface">{detail.sender}</span>
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-outline">{detail.date}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void openReply('reply')}
                      className="inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-surface-container px-2.5 py-1.5 text-[11px] font-semibold text-on-surface hover:border-primary-container"
                    >
                      <Reply size={13} />
                      <span>Reply</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void openReply('reply_all')}
                      className="inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-surface-container px-2.5 py-1.5 text-[11px] font-semibold text-on-surface hover:border-primary-container"
                    >
                      <ReplyAll size={13} />
                      <span>Reply All</span>
                    </button>
                    {onSummarizePrompt && (
                      <button
                        type="button"
                        onClick={() =>
                          onSummarizePrompt(
                            `Summarize this email from ${detail.sender} with subject "${detail.subject}" and draft a suggested reply without sending it:\n\n${detail.body_text.slice(0, 1200)}`,
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-primary-container px-3 py-1.5 text-[11px] font-bold text-on-primary-container hover:bg-primary"
                      >
                        <Sparkles size={13} />
                        <span>Summarize &amp; Draft Reply</span>
                      </button>
                    )}
                  </div>
                </div>

                {detail.body_html ? (
                  <iframe
                    title={detail.subject}
                    srcDoc={detail.body_html}
                    sandbox=""
                    className="h-[360px] w-full rounded-xl border border-outline-variant bg-white"
                  />
                ) : (
                  <pre className="max-h-[380px] overflow-y-auto whitespace-pre-wrap rounded-xl border border-outline-variant bg-surface-container-lowest p-4 font-sans text-xs leading-relaxed text-on-surface">
                    {detail.body_text || detail.snippet}
                  </pre>
                )}
              </div>
            ) : (
              <div className="flex h-64 flex-col items-center justify-center text-center text-xs text-outline">
                <Mail size={22} className="mb-2 text-primary-container" />
                <p>Select an email from your inbox to read it or summarize it with LifeOS.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
