import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FileText,
  Globe,
  History,
  Loader2,
  Search,
  Sparkles,
} from 'lucide-react'
import {
  createResearchReport,
  getResearchReport,
  listResearchHistory,
  searchWeb,
} from '../api/client'
import type {
  ResearchCategory,
  ResearchReportResponse,
  SearchResponse,
} from '../types/lifeos'

interface ResearchSectionProps {
  businessId: string | null
}

const CATEGORIES: { value: ResearchCategory; label: string }[] = [
  { value: 'competitor_analysis', label: 'Competitor Analysis' },
  { value: 'market_research', label: 'Market Research' },
  { value: 'industry_research', label: 'Industry Trends' },
  { value: 'product_comparison', label: 'Product Comparison' },
  { value: 'pricing_analysis', label: 'Pricing Analysis' },
  { value: 'business_opportunities', label: 'Business Opportunities' },
  { value: 'technology_research', label: 'Technology Research' },
  { value: 'general_research', label: 'General Research' },
]

export function ResearchSection({ businessId }: ResearchSectionProps) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<ResearchCategory>('competitor_analysis')
  const [searchDepth, setSearchDepth] = useState<'basic' | 'advanced'>('advanced')
  const [searching, setSearching] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [searchResult, setSearchResult] = useState<SearchResponse | null>(null)
  const [activeReport, setActiveReport] = useState<ResearchReportResponse | null>(null)
  const [history, setHistory] = useState<ResearchReportResponse[]>([])
  const [loadingHistory, setLoadingHistory] = useState(false)

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true)
    try {
      const items = await listResearchHistory(businessId, 15)
      setHistory(items)
    } catch {
      // Keep UI responsive if history cannot load
    } finally {
      setLoadingHistory(false)
    }
  }, [businessId])

  useEffect(() => {
    void loadHistory()
  }, [loadHistory])

  const handleSearch = async () => {
    if (query.trim().length < 2) return
    setSearching(true)
    setError(null)
    try {
      const res = await searchWeb(
        { query: query.trim(), category, search_depth: searchDepth, max_results: 6 },
        businessId,
      )
      setSearchResult(res)
      if (res.error) setError(res.error)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Live web search failed')
    } finally {
      setSearching(false)
    }
  }

  const handleGenerateReport = async () => {
    if (query.trim().length < 2) return
    setGenerating(true)
    setError(null)
    try {
      const res = await createResearchReport(
        {
          query: query.trim(),
          category,
          search_depth: searchDepth,
          max_results: 6,
          save_report: true,
        },
        businessId,
      )
      setActiveReport(res)
      await loadHistory()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate research report')
    } finally {
      setGenerating(false)
    }
  }

  const handleSelectHistory = async (id: string) => {
    setError(null)
    try {
      const res = await getResearchReport(id, businessId)
      setActiveReport(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load saved report')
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

      {/* Search & Report Controls */}
      <div className="rounded-2xl border border-outline-variant bg-surface-container-low p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Globe size={16} className="text-primary-container" />
            <h3 className="font-display text-sm font-bold text-on-surface">
              Live Web Research (Tavily)
            </h3>
          </div>
          <span className="rounded bg-surface-container-high px-2 py-0.5 text-[10px] font-medium text-primary">
            Citations &amp; MySQL Persistence
          </span>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-12">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g., Research 5 competitors in the Indian car rental market and compare pricing"
            className="rounded-xl border border-outline-variant bg-surface-container px-3.5 py-2.5 text-xs text-on-surface placeholder:text-outline focus:border-primary-container focus:outline-none md:col-span-7"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as ResearchCategory)}
            className="rounded-xl border border-outline-variant bg-surface-container px-3 py-2.5 text-xs text-on-surface focus:border-primary-container focus:outline-none md:col-span-3"
          >
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <select
            value={searchDepth}
            onChange={(e) => setSearchDepth(e.target.value as 'basic' | 'advanced')}
            className="rounded-xl border border-outline-variant bg-surface-container px-3 py-2.5 text-xs text-on-surface focus:border-primary-container focus:outline-none md:col-span-2"
          >
            <option value="basic">Basic Search</option>
            <option value="advanced">Deep Search</option>
          </select>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleSearch()}
            disabled={searching || generating || query.trim().length < 2}
            className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant bg-surface-container px-4 py-2 text-xs font-semibold text-on-surface transition hover:border-primary-container/50 disabled:opacity-50"
          >
            {searching ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
            <span>{searching ? 'Searching Web...' : 'Search Web Sources'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleGenerateReport()}
            disabled={searching || generating || query.trim().length < 2}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary-container px-4 py-2 text-xs font-semibold text-on-primary transition hover:opacity-90 disabled:opacity-50"
          >
            {generating ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
            <span>{generating ? 'Synthesizing Report...' : 'Generate & Save Report'}</span>
          </button>
        </div>
      </div>

      {/* Live Search Result Cards */}
      {searchResult && (
        <div className="rounded-2xl border border-outline-variant bg-surface-container-low p-5">
          <div className="mb-3 flex items-center justify-between">
            <h4 className="font-display text-xs font-bold uppercase tracking-wider text-on-surface-variant">
              Retrieved Web Sources ({searchResult.total_results})
            </h4>
            <span className="text-[11px] text-outline">
              Provider: {searchResult.provider} ·{' '}
              {searchResult.live_search_performed ? 'Live' : 'Unavailable'}
            </span>
          </div>
          {searchResult.results.length === 0 ? (
            <p className="text-xs text-outline">No web sources returned for this query.</p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {searchResult.results.map((src, idx) => (
                <div
                  key={src.url}
                  className="rounded-xl border border-outline-variant/60 bg-surface-container p-3.5"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] text-outline">
                    <span className="rounded bg-surface-container-high px-2 py-0.5 font-medium text-primary">
                      [{idx + 1}] {src.domain}
                    </span>
                    <span>{src.published_date || 'Date unavailable'}</span>
                  </div>
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-on-surface hover:text-primary"
                  >
                    <span className="line-clamp-1">{src.title}</span>
                    <ExternalLink size={11} className="shrink-0" />
                  </a>
                  <p className="mt-1 line-clamp-3 text-[11px] leading-relaxed text-on-surface-variant">
                    {src.snippet}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Split: Report Viewer + Research History */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-outline-variant bg-surface-container-low p-5 lg:col-span-8">
          {activeReport ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-outline-variant pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <FileText size={16} className="text-primary-container" />
                    <h3 className="font-display text-base font-bold text-on-surface">
                      {activeReport.report.research_question}
                    </h3>
                  </div>
                  <p className="mt-1 text-[11px] text-outline">
                    Category: {activeReport.research_type.replace('_', ' ')} ·{' '}
                    {activeReport.report.live_web_used ? (
                      <span className="inline-flex items-center gap-1 text-primary">
                        <CheckCircle2 size={11} /> Live Web Cited ({activeReport.report.citations.length} sources)
                      </span>
                    ) : (
                      'Live search not used'
                    )}
                  </p>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
                  Executive Summary
                </h4>
                <p className="mt-1 text-xs leading-relaxed text-on-surface">
                  {activeReport.report.executive_summary}
                </p>
              </div>

              {activeReport.report.key_findings.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
                    Key Findings
                  </h4>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-on-surface-variant">
                    {activeReport.report.key_findings.map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ul>
                </div>
              )}

              {activeReport.report.detailed_analysis && (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
                    Detailed Analysis
                  </h4>
                  <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-on-surface-variant">
                    {activeReport.report.detailed_analysis}
                  </p>
                </div>
              )}

              <div className="grid gap-3 md:grid-cols-2">
                {activeReport.report.opportunities.length > 0 && (
                  <div className="rounded-xl border border-outline-variant/60 bg-surface-container p-3">
                    <h5 className="text-[11px] font-bold text-primary">Opportunities</h5>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] text-on-surface-variant">
                      {activeReport.report.opportunities.map((o, i) => (
                        <li key={i}>{o}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {activeReport.report.risks.length > 0 && (
                  <div className="rounded-xl border border-outline-variant/60 bg-surface-container p-3">
                    <h5 className="text-[11px] font-bold text-warning">Risks</h5>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] text-on-surface-variant">
                      {activeReport.report.risks.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {activeReport.report.recommendations.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
                    Recommendations
                  </h4>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-on-surface-variant">
                    {activeReport.report.recommendations.map((rec, i) => (
                      <li key={i}>{rec}</li>
                    ))}
                  </ul>
                </div>
              )}

              {(activeReport.report.contradictions.length > 0 ||
                activeReport.report.information_gaps.length > 0) && (
                <div className="rounded-xl border border-outline-variant/60 bg-surface-container p-3 text-[11px] text-on-surface-variant">
                  {activeReport.report.contradictions.length > 0 && (
                    <p>
                      <strong className="text-warning">Source Disagreements: </strong>
                      {activeReport.report.contradictions.join(' · ')}
                    </p>
                  )}
                  {activeReport.report.information_gaps.length > 0 && (
                    <p className="mt-1">
                      <strong className="text-on-surface">Information Gaps: </strong>
                      {activeReport.report.information_gaps.join(' · ')}
                    </p>
                  )}
                </div>
              )}

              {activeReport.report.citations.length > 0 && (
                <div>
                  <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-primary">
                    References &amp; Citations
                  </h4>
                  <div className="space-y-1.5">
                    {activeReport.report.citations.map((c) => (
                      <a
                        key={c.id}
                        href={c.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 rounded-lg border border-outline-variant/60 bg-surface-container px-3 py-2 text-[11px] text-on-surface-variant hover:border-primary-container/40 hover:text-on-surface"
                      >
                        <span className="truncate">
                          <strong className="text-primary">[{c.id}]</strong> {c.title} ({c.domain})
                        </span>
                        <span className="shrink-0 text-[10px] text-outline">
                          {c.published_date || 'Date n/a'}
                        </span>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex h-64 flex-col items-center justify-center text-center text-xs text-outline">
              <BookOpen size={24} className="mb-2 opacity-50" />
              <p>
                Enter a research topic above and click <strong>Generate &amp; Save Report</strong>,
                or select a saved report from History.
              </p>
            </div>
          )}
        </div>

        {/* Research History */}
        <div className="rounded-2xl border border-outline-variant bg-surface-container-low p-4 lg:col-span-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-bold text-on-surface">
              <History size={14} className="text-primary-container" />
              <span>Saved Research History</span>
            </div>
            {loadingHistory && <Loader2 size={12} className="animate-spin text-outline" />}
          </div>
          {history.length === 0 ? (
            <p className="py-6 text-center text-xs text-outline">No saved research reports yet.</p>
          ) : (
            <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
              {history.map((item) => (
                <button
                  key={item.id ?? item.research_query}
                  type="button"
                  onClick={() => item.id && void handleSelectHistory(item.id)}
                  className={`w-full rounded-xl border p-3 text-left transition ${
                    activeReport?.id === item.id
                      ? 'border-primary-container/50 bg-primary-container/10'
                      : 'border-outline-variant/60 bg-surface-container hover:border-outline-variant'
                  }`}
                >
                  <p className="line-clamp-2 text-xs font-semibold text-on-surface">
                    {item.research_query}
                  </p>
                  <div className="mt-1 flex items-center justify-between text-[10px] text-outline">
                    <span>{item.research_type.replace('_', ' ')}</span>
                    <span>{item.report.citations.length} citations</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
