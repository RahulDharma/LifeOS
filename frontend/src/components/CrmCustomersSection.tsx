import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Edit3,
  Loader2,
  Mail,
  MessageSquarePlus,
  Phone,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import {
  createCustomer,
  createCustomerInteraction,
  deleteCustomer,
  getCustomerDetail,
  getCustomerInsights,
  listCustomers,
  updateCustomer,
} from '../api/client'
import type {
  CustomerDetail,
  CustomerInsights,
  CustomerStatus,
  CustomerSummary,
  InteractionChannel,
} from '../types/lifeos'

interface CrmCustomersSectionProps {
  businessId: string | null
  onRefreshOverview?: () => Promise<void> | void
}

const STAGES = ['Lead', 'Qualified Lead', 'Proposal', 'Onboarding', 'Active', 'Closed Won', 'Closed Lost']

export function CrmCustomersSection({
  businessId,
  onRefreshOverview,
}: CrmCustomersSectionProps) {
  const [customers, setCustomers] = useState<CustomerSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | CustomerStatus>('all')
  const [sortBy, setSortBy] = useState<'created' | 'name'>('created')

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<CustomerDetail | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)

  // Add customer form
  const [showAddForm, setShowAddForm] = useState(false)
  const [newName, setNewName] = useState('')
  const [newEmail, setNewEmail] = useState('')
  const [newPhone, setNewPhone] = useState('')
  const [newCompany, setNewCompany] = useState('')
  const [newStage, setNewStage] = useState('Lead')
  const [newStatus, setNewStatus] = useState<CustomerStatus>('active')
  const [newNotes, setNewNotes] = useState('')
  const [creating, setCreating] = useState(false)

  // Edit customer form
  const [editing, setEditing] = useState(false)
  const [editName, setEditName] = useState('')
  const [editEmail, setEditEmail] = useState('')
  const [editPhone, setEditPhone] = useState('')
  const [editCompany, setEditCompany] = useState('')
  const [editStage, setEditStage] = useState('Lead')
  const [editStatus, setEditStatus] = useState<CustomerStatus>('active')
  const [editNotes, setEditNotes] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  // Interaction form
  const [channel, setChannel] = useState<InteractionChannel>('call')
  const [summary, setSummary] = useState('')
  const [nextStep, setNextStep] = useState('')
  const [occurredAt, setOccurredAt] = useState('')
  const [loggingInteraction, setLoggingInteraction] = useState(false)

  // AI Insights
  const [insights, setInsights] = useState<CustomerInsights | null>(null)
  const [loadingInsights, setLoadingInsights] = useState(false)

  // Feedback
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadCustomers = useCallback(async () => {
    setLoading(true)
    try {
      const data = await listCustomers(
        { q: search, status: statusFilter, sort_by: sortBy },
        businessId,
      )
      setCustomers(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load customers')
    } finally {
      setLoading(false)
    }
  }, [businessId, search, statusFilter, sortBy])

  const loadDetail = useCallback(
    async (customerId: string) => {
      setLoadingDetail(true)
      setInsights(null)
      setEditing(false)
      setConfirmDelete(false)
      try {
        const res = await getCustomerDetail(customerId, businessId)
        setDetail(res)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load customer details')
      } finally {
        setLoadingDetail(false)
      }
    },
    [businessId],
  )

  useEffect(() => {
    void loadCustomers()
  }, [loadCustomers])

  useEffect(() => {
    setSelectedId(null)
    setDetail(null)
    setInsights(null)
  }, [businessId])

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!newName.trim() || creating) return
    setError(null)
    setNotice(null)
    setCreating(true)
    try {
      const created = await createCustomer(
        {
          name: newName.trim(),
          email: newEmail.trim() || null,
          phone: newPhone.trim() || null,
          company: newCompany.trim(),
          stage: newStage,
          status: newStatus,
          notes: newNotes.trim() || null,
        },
        businessId,
      )
      setNewName('')
      setNewEmail('')
      setNewPhone('')
      setNewCompany('')
      setNewStage('Lead')
      setNewStatus('active')
      setNewNotes('')
      setShowAddForm(false)
      setNotice(`Added customer "${created.name}".`)
      await loadCustomers()
      setSelectedId(created.id)
      await loadDetail(created.id)
      await onRefreshOverview?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create customer')
    } finally {
      setCreating(false)
    }
  }

  function startEdit() {
    if (!detail) return
    setEditName(detail.name)
    setEditEmail(detail.email ?? '')
    setEditPhone(detail.phone ?? '')
    setEditCompany(detail.company)
    setEditStage(detail.stage)
    setEditStatus((detail.status as CustomerStatus) || 'active')
    setEditNotes(detail.notes ?? '')
    setEditing(true)
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!detail || !editName.trim() || savingEdit) return
    setError(null)
    setSavingEdit(true)
    try {
      await updateCustomer(
        detail.id,
        {
          name: editName.trim(),
          email: editEmail.trim() || null,
          clear_email: !editEmail.trim(),
          phone: editPhone.trim(),
          company: editCompany.trim(),
          stage: editStage,
          status: editStatus,
          notes: editNotes.trim(),
        },
        businessId,
      )
      setEditing(false)
      setNotice('Customer updated.')
      await loadCustomers()
      await loadDetail(detail.id)
      await onRefreshOverview?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update customer')
    } finally {
      setSavingEdit(false)
    }
  }

  async function handleDelete() {
    if (!detail) return
    setError(null)
    try {
      await deleteCustomer(detail.id, businessId)
      setConfirmDelete(false)
      setSelectedId(null)
      setDetail(null)
      setNotice('Customer deleted.')
      await loadCustomers()
      await onRefreshOverview?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete customer')
    }
  }

  async function handleLogInteraction(e: React.FormEvent) {
    e.preventDefault()
    if (!detail || !summary.trim() || loggingInteraction) return
    setError(null)
    setLoggingInteraction(true)
    try {
      await createCustomerInteraction(
        detail.id,
        {
          channel,
          summary: summary.trim(),
          next_step: nextStep.trim() || null,
          occurred_at: occurredAt ? new Date(occurredAt).toISOString() : null,
        },
        businessId,
      )
      setSummary('')
      setNextStep('')
      setOccurredAt('')
      setNotice('Interaction logged.')
      await loadCustomers()
      await loadDetail(detail.id)
      await onRefreshOverview?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log interaction')
    } finally {
      setLoggingInteraction(false)
    }
  }

  async function handleLoadInsights() {
    if (!detail || loadingInsights) return
    setError(null)
    setLoadingInsights(true)
    try {
      const res = await getCustomerInsights(detail.id, businessId)
      setInsights(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate CRM insights')
    } finally {
      setLoadingInsights(false)
    }
  }

  return (
    <div className="space-y-4">
      {notice && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-success/30 bg-success-container px-4 py-2.5 text-xs font-medium text-on-success-container">
          <span className="flex items-center gap-2">
            <CheckCircle2 size={15} />
            {notice}
          </span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss notice">
            <X size={14} />
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-error/30 bg-error-container px-4 py-2.5 text-xs font-medium text-on-error-container">
          <span className="flex items-center gap-2">
            <AlertCircle size={15} />
            {error}
          </span>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss error">
            <X size={14} />
          </button>
        </div>
      )}

      <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant pb-3.5">
          <div>
            <h2 className="font-display text-base font-semibold text-on-surface">
              CRM Customer Directory
            </h2>
            <p className="text-xs text-on-surface-variant">
              Manage customer accounts, interaction history, and follow-up steps
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-on-primary transition-colors hover:bg-primary-container"
          >
            <Plus size={14} />
            <span>{showAddForm ? 'Close Form' : 'Add Customer'}</span>
          </button>
        </div>

        {showAddForm && (
          <form
            onSubmit={handleCreate}
            className="space-y-3 rounded-xl border border-outline-variant bg-surface-container-low p-4"
          >
            <div className="grid gap-2.5 sm:grid-cols-3">
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Customer full name *"
                required
                minLength={2}
                className="rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface placeholder-outline outline-none focus:border-primary"
              />
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="Email (optional)"
                className="rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface placeholder-outline outline-none focus:border-primary"
              />
              <input
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="Phone (optional)"
                className="rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface placeholder-outline outline-none focus:border-primary"
              />
            </div>
            <div className="grid gap-2.5 sm:grid-cols-3">
              <input
                value={newCompany}
                onChange={(e) => setNewCompany(e.target.value)}
                placeholder="Company"
                className="rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface placeholder-outline outline-none focus:border-primary"
              />
              <select
                aria-label="Customer stage"
                value={newStage}
                onChange={(e) => setNewStage(e.target.value)}
                className="rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface outline-none focus:border-primary"
              >
                {STAGES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <select
                aria-label="Customer status"
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as CustomerStatus)}
                className="rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface outline-none focus:border-primary"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="archived">Archived</option>
              </select>
            </div>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Notes (optional)"
                className="flex-1 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface placeholder-outline outline-none focus:border-primary"
              />
              <button
                type="submit"
                disabled={creating || newName.trim().length < 2}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary hover:bg-primary-container disabled:opacity-50"
              >
                {creating && <Loader2 size={13} className="animate-spin" />}
                <span>Save Customer</span>
              </button>
            </div>
          </form>
        )}

        {/* Search, Status Filter & Sort */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1">
            {(['all', 'active', 'inactive', 'archived'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium capitalize transition-colors ${
                  statusFilter === tab
                    ? 'bg-secondary-container text-on-secondary-container'
                    : 'bg-surface-container-low text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5">
              <Search size={13} className="text-outline" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customers..."
                className="w-40 bg-transparent text-xs text-on-surface placeholder-outline outline-none"
              />
            </div>
            <select
              aria-label="Sort customers"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'created' | 'name')}
              className="rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-xs text-on-surface outline-none"
            >
              <option value="created">Newest</option>
              <option value="name">Name (A–Z)</option>
            </select>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          {/* Customer List (5 cols) */}
          <div className="space-y-2 lg:col-span-5">
            {loading ? (
              <div className="flex items-center justify-center py-8 text-xs text-on-surface-variant">
                <Loader2 size={16} className="mr-2 animate-spin text-primary" />
                Loading customers…
              </div>
            ) : customers.length === 0 ? (
              <div className="rounded-xl border border-outline-variant bg-surface-container-low p-6 text-center text-xs text-on-surface-variant">
                No customers found. Add a customer above or import a confirmed Google Contact below.
              </div>
            ) : (
              customers.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(c.id)
                    void loadDetail(c.id)
                  }}
                  className={`w-full rounded-xl border p-3.5 text-left transition-colors ${
                    selectedId === c.id
                      ? 'border-primary bg-secondary-container/40'
                      : 'border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-on-surface">{c.name}</p>
                      <p className="truncate text-xs text-on-surface-variant">
                        {c.company || c.email || 'No company'} · {c.stage}
                      </p>
                    </div>
                    {c.needs_followup && (
                      <span className="shrink-0 rounded-sm bg-warning-container px-2 py-0.5 text-xs font-medium text-on-warning-container">
                        Follow-up
                      </span>
                    )}
                  </div>
                  {c.last_interaction_summary && (
                    <p className="mt-1.5 line-clamp-1 text-xs text-on-surface-variant">
                      Last: {c.last_interaction_summary}
                    </p>
                  )}
                </button>
              ))
            )}
          </div>

          {/* Customer Detail & Interactions (7 cols) */}
          <div className="rounded-xl border border-outline-variant bg-surface-container-low p-5 lg:col-span-7">
            {loadingDetail ? (
              <div className="flex h-48 items-center justify-center text-xs text-on-surface-variant">
                <Loader2 size={16} className="mr-2 animate-spin text-primary" />
                Loading customer details…
              </div>
            ) : !detail ? (
              <div className="flex h-48 flex-col items-center justify-center text-center text-xs text-on-surface-variant">
                <Users size={22} className="mb-2 text-primary" />
                Select a customer from the list to view details, log interactions, or run CRM
                insights.
              </div>
            ) : editing ? (
              <form onSubmit={handleSaveEdit} className="space-y-3">
                <div className="flex items-center justify-between border-b border-outline-variant pb-2.5">
                  <h3 className="font-display text-sm font-semibold text-on-surface">
                    Edit Customer
                  </h3>
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="text-xs text-on-surface-variant hover:text-on-surface"
                  >
                    Cancel
                  </button>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    required
                    minLength={2}
                    placeholder="Name"
                    className="rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface outline-none"
                  />
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    placeholder="Email"
                    className="rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface outline-none"
                  />
                  <input
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="Phone"
                    className="rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface outline-none"
                  />
                  <input
                    value={editCompany}
                    onChange={(e) => setEditCompany(e.target.value)}
                    placeholder="Company"
                    className="rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface outline-none"
                  />
                  <select
                    value={editStage}
                    onChange={(e) => setEditStage(e.target.value)}
                    className="rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface outline-none"
                  >
                    {STAGES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as CustomerStatus)}
                    className="rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface outline-none"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
                <textarea
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  rows={3}
                  placeholder="Notes"
                  className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary hover:bg-primary-container disabled:opacity-50"
                  >
                    {savingEdit ? 'Saving…' : 'Save Changes'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-outline-variant pb-3.5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-base font-semibold text-on-surface">
                        {detail.name}
                      </h3>
                      <span className="rounded-sm bg-secondary-container px-2 py-0.5 text-xs font-medium text-on-secondary-container">
                        {detail.stage}
                      </span>
                      <span className="rounded-sm bg-surface-container-lowest px-2 py-0.5 text-xs capitalize text-on-surface-variant">
                        {detail.status}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-3 text-xs text-on-surface-variant">
                      {detail.company && (
                        <span className="inline-flex items-center gap-1">
                          <Building2 size={12} />
                          {detail.company}
                        </span>
                      )}
                      {detail.email && (
                        <span className="inline-flex items-center gap-1">
                          <Mail size={12} />
                          {detail.email}
                        </span>
                      )}
                      {detail.phone && (
                        <span className="inline-flex items-center gap-1">
                          <Phone size={12} />
                          {detail.phone}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleLoadInsights()}
                      disabled={loadingInsights}
                      className="inline-flex items-center gap-1 rounded-lg bg-secondary-container px-2.5 py-1.5 text-xs font-medium text-on-secondary-container hover:bg-surface-container-high disabled:opacity-50"
                    >
                      {loadingInsights ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : (
                        <Sparkles size={12} />
                      )}
                      <span>CRM Insights</span>
                    </button>
                    <button
                      type="button"
                      onClick={startEdit}
                      aria-label="Edit customer"
                      className="rounded-lg border border-outline-variant bg-surface-container-lowest p-1.5 text-on-surface-variant hover:text-primary"
                    >
                      <Edit3 size={14} />
                    </button>
                    {confirmDelete ? (
                      <div className="flex items-center gap-1 rounded-lg border border-error/30 bg-error-container px-2 py-1 text-xs">
                        <button
                          type="button"
                          onClick={() => void handleDelete()}
                          className="font-semibold text-on-error-container hover:underline"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="text-on-error-container/80"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        aria-label="Delete customer"
                        className="rounded-lg border border-outline-variant bg-surface-container-lowest p-1.5 text-on-surface-variant hover:text-error"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>

                {detail.notes && (
                  <p className="rounded-lg border border-outline-variant bg-surface-container-lowest p-3 text-xs text-on-surface-variant">
                    {detail.notes}
                  </p>
                )}

                {insights && (
                  <div className="rounded-xl border border-primary/30 bg-surface-container-lowest p-3.5 text-xs">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="font-semibold text-primary">CRM Intelligence</span>
                      <span className="rounded-sm bg-secondary-container px-2 py-0.5 text-xs font-medium text-on-secondary-container">
                        AI-Generated Suggestion
                      </span>
                    </div>
                    <p className="leading-relaxed text-on-surface">{insights.summary}</p>
                    {insights.suggested_next_steps.length > 0 && (
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-on-surface-variant">
                        {insights.suggested_next_steps.map((s) => (
                          <li key={s}>{s}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {/* Log Interaction */}
                <form
                  onSubmit={handleLogInteraction}
                  className="space-y-2 rounded-xl border border-outline-variant bg-surface-container-lowest p-3.5"
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-on-surface">
                    <MessageSquarePlus size={14} className="text-primary" />
                    <span>Log Customer Interaction</span>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-12">
                    <select
                      aria-label="Interaction channel"
                      value={channel}
                      onChange={(e) => setChannel(e.target.value as InteractionChannel)}
                      className="rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-xs text-on-surface outline-none sm:col-span-3"
                    >
                      <option value="call">Call</option>
                      <option value="email">Email</option>
                      <option value="meeting">Meeting</option>
                      <option value="note">Note</option>
                      <option value="other">Other</option>
                    </select>
                    <input
                      type="datetime-local"
                      aria-label="Interaction date"
                      value={occurredAt}
                      onChange={(e) => setOccurredAt(e.target.value)}
                      className="rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-xs text-on-surface outline-none sm:col-span-4"
                    />
                    <input
                      value={nextStep}
                      onChange={(e) => setNextStep(e.target.value)}
                      placeholder="Next step (optional)"
                      className="rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-xs text-on-surface placeholder-outline outline-none sm:col-span-5"
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={summary}
                      onChange={(e) => setSummary(e.target.value)}
                      placeholder="Interaction summary..."
                      required
                      minLength={2}
                      className="flex-1 rounded-lg border border-outline-variant bg-surface px-3 py-1.5 text-xs text-on-surface placeholder-outline outline-none focus:border-primary"
                    />
                    <button
                      type="submit"
                      disabled={loggingInteraction || summary.trim().length < 2}
                      className="rounded-lg bg-primary px-3.5 py-1.5 text-xs font-semibold text-on-primary hover:bg-primary-container disabled:opacity-50"
                    >
                      {loggingInteraction ? 'Saving…' : 'Log'}
                    </button>
                  </div>
                </form>

                {/* Interaction History */}
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                    Interaction History ({detail.interactions.length})
                  </h4>
                  {detail.interactions.length === 0 ? (
                    <p className="text-xs text-on-surface-variant">
                      No interactions logged yet for this customer.
                    </p>
                  ) : (
                    <div className="divide-y divide-outline-variant rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5">
                      {detail.interactions.map((item) => (
                        <div key={item.id} className="py-2.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="rounded-sm bg-secondary-container px-2 py-0.5 font-medium capitalize text-on-secondary-container">
                              {item.channel}
                            </span>
                            <span className="font-mono text-on-surface-variant">
                              {new Date(item.occurred_at).toLocaleString()}
                            </span>
                          </div>
                          <p className="mt-1.5 text-on-surface">{item.summary}</p>
                          {item.next_step && (
                            <p className="mt-1 text-primary">Next step: {item.next_step}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
