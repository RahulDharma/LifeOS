import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react'
import {
  analyzeBIQuestion,
  createBIActivity,
  deleteBIActivity,
  getBISummary,
  listBIActivities,
  updateBIActivity,
} from '../api/client'
import type {
  ActivityType,
  BIAnalyzeResponse,
  BusinessActivityItem,
  BusinessSummary,
} from '../types/lifeos'

interface BusinessIntelligenceSectionProps {
  businessId: string | null
  onRefreshOverview?: () => Promise<void> | void
}

function formatMoney(amount: number, currency = 'USD'): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount)
  } catch {
    return `${currency} ${amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}`
  }
}

export function BusinessIntelligenceSection({
  businessId,
  onRefreshOverview,
}: BusinessIntelligenceSectionProps) {
  const [summary, setSummary] = useState<BusinessSummary | null>(null)
  const [activities, setActivities] = useState<BusinessActivityItem[]>([])
  const [loading, setLoading] = useState(true)

  // Filters
  const [typeFilter, setTypeFilter] = useState<'all' | ActivityType>('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'>(
    'date_desc',
  )

  // Add / Edit form
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formType, setFormType] = useState<ActivityType>('revenue')
  const [formTitle, setFormTitle] = useState('')
  const [formAmount, setFormAmount] = useState('')
  const [formCurrency, setFormCurrency] = useState('USD')
  const [formCategory, setFormCategory] = useState('Sales')
  const [formDate, setFormDate] = useState('')
  const [formNotes, setFormNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  // BI Agent Q&A
  const [question, setQuestion] = useState('')
  const [analyzing, setAnalyzing] = useState(false)
  const [analysis, setAnalysis] = useState<BIAnalyzeResponse | null>(null)

  // Feedback
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const startIso = startDate ? new Date(`${startDate}T00:00:00Z`).toISOString() : undefined
      const endIso = endDate ? new Date(`${endDate}T23:59:59Z`).toISOString() : undefined
      const [sumRes, actRes] = await Promise.all([
        getBISummary({ start_date: startIso, end_date: endIso }, businessId),
        listBIActivities(
          {
            activity_type: typeFilter,
            category: categoryFilter,
            q: search,
            start_date: startIso,
            end_date: endIso,
            sort_by: sortBy,
          },
          businessId,
        ),
      ])
      setSummary(sumRes)
      setActivities(actRes)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load financial data')
    } finally {
      setLoading(false)
    }
  }, [businessId, typeFilter, categoryFilter, search, startDate, endDate, sortBy])

  useEffect(() => {
    void loadData()
  }, [loadData])

  function resetForm() {
    setEditingId(null)
    setFormType('revenue')
    setFormTitle('')
    setFormAmount('')
    setFormCurrency('USD')
    setFormCategory('Sales')
    setFormDate('')
    setFormNotes('')
  }

  function startEdit(item: BusinessActivityItem) {
    setEditingId(item.id)
    setFormType((item.activity_type as ActivityType) || 'revenue')
    setFormTitle(item.title)
    setFormAmount(String(item.amount))
    setFormCurrency(item.currency)
    setFormCategory(item.category)
    setFormDate(item.recorded_at.slice(0, 10))
    setFormNotes(item.notes ?? '')
    setShowForm(true)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const parsedAmount = Number(formAmount)
    if (!formTitle.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0 || saving) {
      setError('Enter a valid description and positive amount.')
      return
    }
    setError(null)
    setNotice(null)
    setSaving(true)
    try {
      const payload = {
        activity_type: formType,
        title: formTitle.trim(),
        amount: parsedAmount,
        currency: formCurrency.trim().toUpperCase() || 'USD',
        category: formCategory.trim() || 'General',
        notes: formNotes.trim() || null,
        recorded_at: formDate ? new Date(`${formDate}T12:00:00Z`).toISOString() : null,
      }
      if (editingId) {
        await updateBIActivity(editingId, payload, businessId)
        setNotice('Financial activity updated.')
      } else {
        await createBIActivity(payload, businessId)
        setNotice('Financial activity recorded.')
      }
      resetForm()
      setShowForm(false)
      await loadData()
      await onRefreshOverview?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save financial activity')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: string) {
    setError(null)
    try {
      await deleteBIActivity(id, businessId)
      setConfirmDeleteId(null)
      setNotice('Financial activity deleted.')
      await loadData()
      await onRefreshOverview?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete activity')
    }
  }

  async function handleAnalyze(e: React.FormEvent) {
    e.preventDefault()
    if (!question.trim() || analyzing) return
    setError(null)
    setAnalyzing(true)
    try {
      const startIso = startDate ? new Date(`${startDate}T00:00:00Z`).toISOString() : undefined
      const endIso = endDate ? new Date(`${endDate}T23:59:59Z`).toISOString() : undefined
      const res = await analyzeBIQuestion(
        { question: question.trim(), start_date: startIso, end_date: endIso },
        businessId,
      )
      setAnalysis(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to analyze BI question')
    } finally {
      setAnalyzing(false)
    }
  }

  const currency = summary?.currency || 'USD'
  const categories = Array.from(
    new Set(summary?.category_breakdown.map((c) => c.category) ?? []),
  )
  const maxMonthlyVal = Math.max(
    1,
    ...(summary?.monthly_breakdown.flatMap((m) => [m.revenue, m.expenses]) ?? [1]),
  )

  return (
    <div className="space-y-5">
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

      {/* Real Financial Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5">
          <div className="flex items-center justify-between text-xs font-medium text-on-surface-variant">
            <span>Total Revenue</span>
            <ArrowUpRight size={16} className="text-success" />
          </div>
          <div className="mt-2 font-display text-2xl font-semibold tabular-nums text-on-surface">
            {summary?.has_data ? formatMoney(summary.total_revenue, currency) : '—'}
          </div>
          <p className="mt-1 text-xs text-on-surface-variant">
            This month:{' '}
            {summary?.has_data ? formatMoney(summary.current_month_revenue, currency) : 'No data'}
          </p>
        </div>

        <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5">
          <div className="flex items-center justify-between text-xs font-medium text-on-surface-variant">
            <span>Total Expenses</span>
            <ArrowDownRight size={16} className="text-error" />
          </div>
          <div className="mt-2 font-display text-2xl font-semibold tabular-nums text-on-surface">
            {summary?.has_data ? formatMoney(summary.total_expenses, currency) : '—'}
          </div>
          <p className="mt-1 text-xs text-on-surface-variant">
            This month:{' '}
            {summary?.has_data ? formatMoney(summary.current_month_expenses, currency) : 'No data'}
          </p>
        </div>

        <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5">
          <div className="flex items-center justify-between text-xs font-medium text-on-surface-variant">
            <span>Net Balance</span>
            <TrendingUp size={16} className="text-primary" />
          </div>
          <div className="mt-2 font-display text-2xl font-semibold tabular-nums text-on-surface">
            {summary?.has_data ? formatMoney(summary.net_balance, currency) : '—'}
          </div>
          <p className="mt-1 text-xs text-on-surface-variant">
            {summary?.activity_count ?? 0} recorded transactions
          </p>
        </div>

        <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5">
          <div className="flex items-center justify-between text-xs font-medium text-on-surface-variant">
            <span>Prior Month Comparison</span>
            <BarChart3 size={16} className="text-primary" />
          </div>
          <div className="mt-2 font-display text-lg font-semibold tabular-nums text-on-surface">
            {summary?.has_prior_month_data
              ? `${formatMoney(summary.previous_month_revenue, currency)} rev`
              : 'Insufficient history'}
          </div>
          <p className="mt-1 text-xs text-on-surface-variant">
            {summary?.has_prior_month_data
              ? `Prior expenses: ${formatMoney(summary.previous_month_expenses, currency)}`
              : 'Requires at least 2 months of data'}
          </p>
        </div>
      </div>

      {summary?.insufficient_data_note && (
        <div className="rounded-xl border border-outline-variant bg-surface-container-low px-4 py-3 text-xs text-on-surface-variant">
          {summary.insufficient_data_note}
        </div>
      )}

      {/* Charts: Monthly Revenue vs Expenses + Category Breakdown */}
      {summary?.has_data && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 lg:col-span-7">
            <h3 className="font-display text-sm font-semibold text-on-surface">
              Monthly Revenue vs. Expenses
            </h3>
            <p className="mt-0.5 text-xs text-on-surface-variant">
              Calculated directly from MySQL BusinessActivity records
            </p>
            <div className="mt-4 space-y-3">
              {summary.monthly_breakdown.map((m) => (
                <div key={m.month} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between font-mono">
                    <span className="font-medium text-on-surface">{m.month}</span>
                    <span className="text-on-surface-variant">
                      Rev {formatMoney(m.revenue, currency)} · Exp {formatMoney(m.expenses, currency)}
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-container-low">
                      <div
                        className="h-full rounded-full bg-success"
                        style={{ width: `${Math.min(100, (m.revenue / maxMonthlyVal) * 100)}%` }}
                      />
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-container-low">
                      <div
                        className="h-full rounded-full bg-error/80"
                        style={{ width: `${Math.min(100, (m.expenses / maxMonthlyVal) * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 lg:col-span-5">
            <h3 className="font-display text-sm font-semibold text-on-surface">
              Category Breakdown
            </h3>
            <p className="mt-0.5 text-xs text-on-surface-variant">
              Totals grouped by category &amp; type
            </p>
            <div className="mt-4 divide-y divide-outline-variant">
              {summary.category_breakdown.slice(0, 6).map((cat) => (
                <div
                  key={`${cat.category}-${cat.activity_type}`}
                  className="flex items-center justify-between py-2.5 text-xs"
                >
                  <div>
                    <span className="font-medium text-on-surface">{cat.category}</span>
                    <span className="ml-2 rounded-sm bg-surface-container-low px-1.5 py-0.5 text-xs capitalize text-on-surface-variant">
                      {cat.activity_type} ({cat.count})
                    </span>
                  </div>
                  <span className="font-mono font-semibold text-on-surface">
                    {formatMoney(cat.total, currency)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* BI Agent Q&A */}
      <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles size={16} className="text-primary" />
          <h3 className="font-display text-sm font-semibold text-on-surface">
            Ask Business Intelligence Agent
          </h3>
        </div>
        <form onSubmit={handleAnalyze} className="flex flex-col gap-2 sm:flex-row">
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g., What is my total revenue this month? What are my largest expense categories?"
            className="flex-1 rounded-lg border border-outline-variant bg-surface px-3 py-2 text-xs text-on-surface placeholder-outline outline-none focus:border-primary"
          />
          <button
            type="submit"
            disabled={analyzing || question.trim().length < 2}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary hover:bg-primary-container disabled:opacity-50"
          >
            {analyzing ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
            <span>Analyze</span>
          </button>
        </form>

        {analysis && (
          <div className="space-y-2 rounded-xl border border-primary/25 bg-surface-container-low p-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-primary">AI Interpretation</span>
              <span className="rounded-sm bg-secondary-container px-2 py-0.5 text-xs font-medium text-on-secondary-container">
                AI-Generated from Verified Facts
              </span>
            </div>
            <p className="leading-relaxed text-on-surface">{analysis.ai_interpretation}</p>
          </div>
        )}
      </div>

      {/* Financial Activity Table + Add/Edit */}
      <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant pb-3.5">
          <div>
            <h3 className="font-display text-base font-semibold text-on-surface">
              Financial Activities
            </h3>
            <p className="text-xs text-on-surface-variant">
              Record and audit revenue, expenses, and operational entries
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (showForm) {
                resetForm()
                setShowForm(false)
              } else {
                resetForm()
                setShowForm(true)
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-on-primary hover:bg-primary-container"
          >
            <Plus size={14} />
            <span>{showForm ? 'Close Form' : 'Record Activity'}</span>
          </button>
        </div>

        {showForm && (
          <form
            onSubmit={handleSubmit}
            className="space-y-3 rounded-xl border border-outline-variant bg-surface-container-low p-4"
          >
            <div className="grid gap-2.5 sm:grid-cols-12">
              <select
                aria-label="Activity type"
                value={formType}
                onChange={(e) => setFormType(e.target.value as ActivityType)}
                className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-2 text-xs text-on-surface outline-none sm:col-span-2"
              >
                <option value="revenue">Revenue</option>
                <option value="expense">Expense</option>
                <option value="operation">Operation</option>
              </select>
              <input
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="Description *"
                required
                minLength={2}
                className="rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface placeholder-outline outline-none sm:col-span-4"
              />
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={formAmount}
                onChange={(e) => setFormAmount(e.target.value)}
                placeholder="Amount *"
                required
                className="rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface placeholder-outline outline-none sm:col-span-2"
              />
              <input
                value={formCurrency}
                onChange={(e) => setFormCurrency(e.target.value.toUpperCase())}
                maxLength={3}
                placeholder="USD"
                className="rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 font-mono text-xs uppercase text-on-surface outline-none sm:col-span-2"
              />
              <input
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value)}
                placeholder="Category"
                className="rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface outline-none sm:col-span-2"
              />
            </div>

            <div className="grid gap-2.5 sm:grid-cols-12">
              <input
                type="date"
                aria-label="Transaction date"
                value={formDate}
                onChange={(e) => setFormDate(e.target.value)}
                className="rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface outline-none sm:col-span-3"
              />
              <input
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                placeholder="Optional notes..."
                className="rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface placeholder-outline outline-none sm:col-span-7"
              />
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary hover:bg-primary-container disabled:opacity-50 sm:col-span-2"
              >
                {saving && <Loader2 size={13} className="animate-spin" />}
                <span>{editingId ? 'Update' : 'Save'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Filters */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1">
            {(['all', 'revenue', 'expense', 'operation'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium capitalize ${
                  typeFilter === t
                    ? 'bg-secondary-container text-on-secondary-container'
                    : 'bg-surface-container-low text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-xs text-on-surface outline-none"
            >
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="date"
              aria-label="Start date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-xs text-on-surface outline-none"
            />
            <input
              type="date"
              aria-label="End date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-xs text-on-surface outline-none"
            />
            <div className="flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5">
              <Search size={13} className="text-outline" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search..."
                className="w-28 bg-transparent text-xs text-on-surface placeholder-outline outline-none"
              />
            </div>
            <select
              aria-label="Sort activities"
              value={sortBy}
              onChange={(e) =>
                setSortBy(
                  e.target.value as 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc',
                )
              }
              className="rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-xs text-on-surface outline-none"
            >
              <option value="date_desc">Newest</option>
              <option value="date_asc">Oldest</option>
              <option value="amount_desc">Highest Amount</option>
              <option value="amount_asc">Lowest Amount</option>
            </select>
          </div>
        </div>

        {/* Table */}
        {loading ? (
          <div className="flex items-center justify-center py-8 text-xs text-on-surface-variant">
            <Loader2 size={16} className="mr-2 animate-spin text-primary" />
            Loading financial activities…
          </div>
        ) : activities.length === 0 ? (
          <p className="py-8 text-center text-xs text-on-surface-variant">
            No financial activities recorded yet. Click &ldquo;Record Activity&rdquo; above to add
            your first revenue or expense entry.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-outline-variant text-on-surface-variant">
                  <th className="py-2 pr-3 font-medium">Date</th>
                  <th className="py-2 pr-3 font-medium">Type</th>
                  <th className="py-2 pr-3 font-medium">Description</th>
                  <th className="py-2 pr-3 font-medium">Category</th>
                  <th className="py-2 pr-3 font-medium text-right">Amount</th>
                  <th className="py-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {activities.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5 pr-3 font-mono text-on-surface-variant">
                      {item.recorded_at.slice(0, 10)}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`rounded-sm px-2 py-0.5 font-medium capitalize ${
                          item.activity_type === 'revenue'
                            ? 'bg-success-container text-on-success-container'
                            : item.activity_type === 'expense'
                              ? 'bg-error-container text-on-error-container'
                              : 'bg-secondary-container text-on-secondary-container'
                        }`}
                      >
                        {item.activity_type}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-on-surface">{item.title}</div>
                      {item.notes && (
                        <div className="text-on-surface-variant">{item.notes}</div>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-on-surface-variant">{item.category}</td>
                    <td className="py-2.5 pr-3 text-right font-mono font-semibold text-on-surface">
                      {formatMoney(item.amount, item.currency)}
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          aria-label="Edit activity"
                          className="rounded p-1 text-on-surface-variant hover:bg-surface-container-low hover:text-primary"
                        >
                          <Edit3 size={13} />
                        </button>
                        {confirmDeleteId === item.id ? (
                          <span className="inline-flex items-center gap-1 rounded border border-error/30 bg-error-container px-1.5 py-0.5">
                            <button
                              type="button"
                              onClick={() => void handleDelete(item.id)}
                              className="font-semibold text-on-error-container hover:underline"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-on-error-container/80"
                            >
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            aria-label="Delete activity"
                            className="rounded p-1 text-on-surface-variant hover:bg-error-container hover:text-error"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
