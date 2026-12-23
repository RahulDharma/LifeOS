import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Mail,
  RefreshCw,
  Search,
  Sparkles,
  Unlink,
} from 'lucide-react'
import {
  connectGoogleGmail,
  disconnectGoogleGmail,
  getGmailMessageDetail,
  getGoogleStatus,
  listGmailMessages,
} from '../api/client'
import type {
  GmailMessageDetailResponse,
  GmailMessageSummary,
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
                  Gmail (Read-Only)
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
