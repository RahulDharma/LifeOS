import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Mail,
  Phone,
  RefreshCw,
  Search,
  Unlink,
  UserCheck,
  Users,
} from 'lucide-react'
import {
  connectGoogleContacts,
  createCustomer,
  disconnectGoogleContacts,
  getGoogleContactDetail,
  getGoogleContactsStatus,
  listGoogleContacts,
  searchGoogleContacts,
} from '../api/client'
import type {
  GoogleConnectionStatusResponse,
  GoogleContactDetailResponse,
  GoogleContactSummary,
} from '../types/lifeos'

interface ContactsSectionProps {
  businessId: string | null
  showContacts?: boolean
  oauthNotice?: string | null
}

export function ContactsSection({
  businessId,
  showContacts = true,
  oauthNotice,
}: ContactsSectionProps) {
  const [status, setStatus] = useState<GoogleConnectionStatusResponse | null>(null)
  const [loadingStatus, setLoadingStatus] = useState(true)
  const [connecting, setConnecting] = useState(false)
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [contacts, setContacts] = useState<GoogleContactSummary[]>([])
  const [duplicateCount, setDuplicateCount] = useState(0)
  const [nextPageToken, setNextPageToken] = useState<string | null>(null)
  const [loadingContacts, setLoadingContacts] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  const [selectedResource, setSelectedResource] = useState<string | null>(null)
  const [detail, setDetail] = useState<GoogleContactDetailResponse | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [confirmImport, setConfirmImport] = useState(false)
  const [importing, setImporting] = useState(false)
  const [importNotice, setImportNotice] = useState<string | null>(null)

  const loadContacts = useCallback(
    async (opts: { pageToken?: string | null; append?: boolean } = {}) => {
      setLoadingContacts(true)
      setError(null)
      try {
        const q = searchQuery.trim()
        const res = q
          ? await searchGoogleContacts(q, businessId)
          : await listGoogleContacts(
              { page_size: 20, page_token: opts.pageToken ?? null },
              businessId,
            )
        setContacts((prev) => (opts.append ? [...prev, ...res.contacts] : res.contacts))
        setDuplicateCount(res.duplicate_count)
        setNextPageToken(res.next_page_token ?? null)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load Google Contacts')
      } finally {
        setLoadingContacts(false)
      }
    },
    [businessId, searchQuery],
  )

  const refreshStatus = useCallback(async () => {
    setLoadingStatus(true)
    setError(null)
    try {
      const res = await getGoogleContactsStatus(businessId)
      setStatus(res)
      if (res.connected && showContacts) {
        await loadContacts()
      } else if (!res.connected) {
        setContacts([])
        setDetail(null)
        setSelectedResource(null)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to check Google Contacts status')
    } finally {
      setLoadingStatus(false)
    }
  }, [businessId, showContacts, loadContacts])

  useEffect(() => {
    void refreshStatus()
  }, [refreshStatus])

  const handleConnect = async () => {
    setConnecting(true)
    setError(null)
    try {
      const res = await connectGoogleContacts(businessId)
      window.location.href = res.authorization_url
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not initiate Google Contacts OAuth')
      setConnecting(false)
    }
  }

  const handleDisconnect = async () => {
    setDisconnecting(true)
    setError(null)
    try {
      const res = await disconnectGoogleContacts(businessId)
      setStatus(res)
      setConfirmDisconnect(false)
      setContacts([])
      setDetail(null)
      setSelectedResource(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to disconnect Google Contacts')
    } finally {
      setDisconnecting(false)
    }
  }

  const handleSelectContact = async (resourceName: string) => {
    setSelectedResource(resourceName)
    setLoadingDetail(true)
    setError(null)
    try {
      const res = await getGoogleContactDetail(resourceName, businessId)
      setDetail(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load contact details')
    } finally {
      setLoadingDetail(false)
    }
  }

  const isConnected = Boolean(status?.connected)

  return (
    <div className="space-y-4">
      {oauthNotice && oauthNotice.toLowerCase().includes('contact') && (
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
              <Users size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display text-sm font-bold text-on-surface">
                  Google Contacts (Read-Only)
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
                  : 'Connect Google Contacts to look up people, match CRM customers, and suggest meeting attendees.'}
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
                <span>{connecting ? 'Redirecting...' : 'Connect Google Contacts'}</span>
              </button>
            ) : confirmDisconnect ? (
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
          </div>
        </div>
      </div>

      {showContacts && isConnected && (
        <div className="space-y-4">
          {duplicateCount > 0 && (
            <div className="flex items-center gap-2 rounded-xl border border-warning-container/40 bg-warning-container/15 px-4 py-2.5 text-xs text-warning">
              <AlertTriangle size={15} className="shrink-0" />
              <span>
                {duplicateCount} potential duplicate contact{duplicateCount > 1 ? 's' : ''} detected
                (highlighted below for review; CRM records are never modified automatically).
              </span>
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-12">
            <div className="space-y-3 rounded-2xl border border-outline-variant bg-surface-container-low p-4 lg:col-span-5">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-outline" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void loadContacts()
                    }}
                    placeholder="Search name, email, org..."
                    className="w-full rounded-xl border border-outline-variant bg-surface-container py-2 pl-8 pr-3 text-xs text-on-surface placeholder:text-outline focus:border-primary-container focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void loadContacts()}
                  disabled={loadingContacts}
                  className="inline-flex items-center gap-1 rounded-xl border border-outline-variant bg-surface-container px-3 py-2 text-xs text-on-surface-variant hover:text-on-surface"
                >
                  <RefreshCw size={12} className={loadingContacts ? 'animate-spin' : ''} />
                </button>
              </div>

              {loadingContacts && contacts.length === 0 ? (
                <div className="flex items-center justify-center py-10 text-xs text-outline">
                  <Loader2 size={16} className="mr-2 animate-spin" />
                  Loading Google Contacts...
                </div>
              ) : contacts.length === 0 ? (
                <div className="py-10 text-center text-xs text-outline">No contacts found.</div>
              ) : (
                <div className="max-h-[460px] space-y-2 overflow-y-auto pr-1">
                  {contacts.map((c) => {
                    const active = selectedResource === c.resource_name
                    return (
                      <button
                        key={c.resource_name}
                        type="button"
                        onClick={() => void handleSelectContact(c.resource_name)}
                        className={`w-full rounded-xl border p-3 text-left transition ${
                          active
                            ? 'border-primary-container/50 bg-primary-container/10'
                            : 'border-outline-variant/60 bg-surface-container hover:border-outline-variant'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-semibold text-on-surface">
                            {c.display_name}
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            {c.crm_matches.length > 0 && (
                              <span className="rounded bg-primary-container/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                                CRM Match
                              </span>
                            )}
                            {c.is_duplicate && (
                              <span className="rounded bg-warning-container/25 px-1.5 py-0.5 text-[10px] font-semibold text-warning">
                                Duplicate
                              </span>
                            )}
                          </div>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-on-surface-variant">
                          {c.emails[0] || c.phones[0] || 'No email or phone'}
                        </p>
                        {c.organization && (
                          <p className="mt-0.5 truncate text-[10px] text-outline">
                            {c.job_title ? `${c.job_title} · ${c.organization}` : c.organization}
                          </p>
                        )}
                      </button>
                    )
                  })}
                  {nextPageToken && (
                    <button
                      type="button"
                      onClick={() => void loadContacts({ pageToken: nextPageToken, append: true })}
                      disabled={loadingContacts}
                      className="w-full rounded-xl border border-outline-variant bg-surface-container py-2 text-xs font-medium text-on-surface-variant hover:text-on-surface"
                    >
                      {loadingContacts ? 'Loading...' : 'Load more contacts'}
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-outline-variant bg-surface-container-low p-5 lg:col-span-7">
              {loadingDetail ? (
                <div className="flex h-64 items-center justify-center text-xs text-outline">
                  <Loader2 size={16} className="mr-2 animate-spin" />
                  Loading contact details...
                </div>
              ) : detail ? (
                <div className="space-y-4">
                  <div className="border-b border-outline-variant pb-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-base font-bold text-on-surface">
                        {detail.display_name}
                      </h3>
                      {detail.is_duplicate && (
                        <span className="rounded bg-warning-container/25 px-2 py-0.5 text-[10px] font-semibold text-warning">
                          {detail.duplicate_reason || 'Potential Duplicate'}
                        </span>
                      )}
                    </div>
                    {(detail.job_title || detail.organization) && (
                      <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-on-surface-variant">
                        <Building2 size={12} />
                        {[detail.job_title, detail.organization].filter(Boolean).join(' at ')}
                      </p>
                    )}
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="rounded-xl border border-outline-variant/60 bg-surface-container p-3 text-xs">
                      <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-primary">
                        <Mail size={12} />
                        <span>Email Addresses</span>
                      </div>
                      {detail.emails.length > 0 ? (
                        detail.emails.map((em) => (
                          <p key={em} className="text-on-surface-variant">{em}</p>
                        ))
                      ) : (
                        <p className="text-outline">No email listed</p>
                      )}
                    </div>
                    <div className="rounded-xl border border-outline-variant/60 bg-surface-container p-3 text-xs">
                      <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-primary">
                        <Phone size={12} />
                        <span>Phone Numbers</span>
                      </div>
                      {detail.phones.length > 0 ? (
                        detail.phones.map((ph) => (
                          <p key={ph} className="text-on-surface-variant">{ph}</p>
                        ))
                      ) : (
                        <p className="text-outline">No phone listed</p>
                      )}
                    </div>
                  </div>

                  {detail.crm_matches.length > 0 ? (
                    <div className="rounded-xl border border-primary-container/30 bg-primary-container/10 p-4 text-xs">
                      <div className="mb-2 flex items-center gap-1.5 font-bold text-primary">
                        <UserCheck size={14} />
                        <span>Suggested CRM Customer Matches (Read-Only)</span>
                      </div>
                      <div className="space-y-2">
                        {detail.crm_matches.map((m) => (
                          <div
                            key={m.customer_id}
                            className="flex items-center justify-between rounded-lg border border-outline-variant/60 bg-surface-container px-3 py-2"
                          >
                            <div>
                              <p className="font-semibold text-on-surface">{m.customer_name}</p>
                              <p className="text-[11px] text-outline">
                                {m.customer_company || 'No company'} · Stage: {m.customer_stage}
                              </p>
                            </div>
                            <span className="rounded bg-surface-container-high px-2 py-0.5 text-[10px] text-primary">
                              {m.match_reason}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-3.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-on-surface-variant">
                          No existing CRM customer matched this contact.
                        </span>
                        {confirmImport ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={importing}
                              onClick={async () => {
                                setImporting(true)
                                setError(null)
                                setImportNotice(null)
                                try {
                                  await createCustomer(
                                    {
                                      name: detail.display_name,
                                      email: detail.emails[0] ?? null,
                                      phone: detail.phones[0] ?? null,
                                      company: detail.organization || '',
                                      stage: 'Lead',
                                      status: 'active',
                                    },
                                    businessId,
                                  )
                                  setConfirmImport(false)
                                  setImportNotice(`Imported "${detail.display_name}" into CRM.`)
                                  await handleSelectContact(detail.resource_name)
                                } catch (err) {
                                  setError(
                                    err instanceof Error ? err.message : 'Failed to import contact',
                                  )
                                } finally {
                                  setImporting(false)
                                }
                              }}
                              className="rounded-lg bg-primary px-3 py-1 font-semibold text-on-primary hover:bg-primary-container disabled:opacity-50"
                            >
                              {importing ? 'Importing…' : 'Confirm Import'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmImport(false)}
                              className="text-on-surface-variant hover:text-on-surface"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmImport(true)}
                            className="rounded-lg bg-secondary-container px-3 py-1.5 font-medium text-on-secondary-container hover:bg-surface-container-high"
                          >
                            Import to CRM
                          </button>
                        )}
                      </div>
                      {importNotice && (
                        <p className="mt-2 font-medium text-success">{importNotice}</p>
                      )}
                    </div>
                  )}

                  {detail.biography && (
                    <div className="rounded-xl border border-outline-variant/60 bg-surface-container p-3 text-xs text-on-surface-variant">
                      <p className="mb-1 font-semibold text-on-surface">Notes</p>
                      <p>{detail.biography}</p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex h-64 flex-col items-center justify-center text-center text-xs text-outline">
                  <Users size={24} className="mb-2 opacity-50" />
                  <p>Select a contact to view details, duplicate alerts, and CRM customer matches.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
