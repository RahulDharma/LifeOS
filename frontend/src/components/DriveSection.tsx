import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Folder,
  HardDrive,
  Loader2,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Unlink,
} from 'lucide-react'
import {
  analyzeGoogleDriveFile,
  connectGoogleDrive,
  disconnectGoogleDrive,
  getGoogleDriveFileContent,
  getGoogleDriveFileDetail,
  getGoogleDriveStatus,
  listGoogleDriveFiles,
} from '../api/client'
import type {
  DriveAnalyzeResponse,
  DriveFileContentResponse,
  DriveFileDetailResponse,
  DriveFileSummary,
  GoogleConnectionStatusResponse,
} from '../types/lifeos'

interface DriveSectionProps {
  businessId: string | null
  showFiles?: boolean
  oauthNotice?: string | null
}

function getFileTypeLabel(mime: string): string {
  if (mime === 'application/vnd.google-apps.folder') return 'Folder'
  if (mime === 'application/vnd.google-apps.document') return 'Google Doc'
  if (mime === 'application/vnd.google-apps.spreadsheet') return 'Google Sheet'
  if (mime === 'application/vnd.google-apps.presentation') return 'Google Slides'
  if (mime === 'application/pdf') return 'PDF'
  if (mime.includes('wordprocessingml')) return 'DOCX'
  if (mime.includes('spreadsheetml')) return 'XLSX'
  if (mime.startsWith('text/')) return 'Text'
  return 'File'
}

export function DriveSection({
  businessId,
  showFiles = true,
  oauthNotice,
}: DriveSectionProps) {
  const [status, setStatus] = useState<GoogleConnectionStatusResponse | null>(null)
  const [loadingStatus, setLoadingStatus] = useState(true)
  const [connecting, setConnecting] = useState(false)
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [files, setFiles] = useState<DriveFileSummary[]>([])
  const [nextPageToken, setNextPageToken] = useState<string | null>(null)
  const [loadingFiles, setLoadingFiles] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [folderId, setFolderId] = useState<string | null>(null)

  const [selectedFile, setSelectedFile] = useState<DriveFileDetailResponse | null>(null)
  const [fileContent, setFileContent] = useState<DriveFileContentResponse | null>(null)
  const [loadingPreview, setLoadingPreview] = useState(false)

  const [analysis, setAnalysis] = useState<DriveAnalyzeResponse | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [question, setQuestion] = useState('')

  const loadFiles = useCallback(
    async (opts: { pageToken?: string | null; append?: boolean; targetFolder?: string | null } = {}) => {
      setLoadingFiles(true)
      setError(null)
      try {
        const res = await listGoogleDriveFiles(
          {
            q: searchQuery.trim() || undefined,
            folder_id: opts.targetFolder !== undefined ? opts.targetFolder : folderId,
            page_size: 15,
            page_token: opts.pageToken ?? null,
          },
          businessId,
        )
        setFiles((prev) => (opts.append ? [...prev, ...res.files] : res.files))
        setNextPageToken(res.next_page_token ?? null)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load Google Drive files')
      } finally {
        setLoadingFiles(false)
      }
    },
    [businessId, searchQuery, folderId],
  )

  const refreshStatus = useCallback(async () => {
    setLoadingStatus(true)
    setError(null)
    try {
      const res = await getGoogleDriveStatus(businessId)
      setStatus(res)
      if (res.connected && showFiles) {
        await loadFiles()
      } else if (!res.connected) {
        setFiles([])
        setSelectedFile(null)
        setFileContent(null)
        setAnalysis(null)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to check Google Drive status')
    } finally {
      setLoadingStatus(false)
    }
  }, [businessId, showFiles, loadFiles])

  useEffect(() => {
    void refreshStatus()
  }, [refreshStatus])

  const handleConnect = async () => {
    setConnecting(true)
    setError(null)
    try {
      const res = await connectGoogleDrive(businessId)
      window.location.href = res.authorization_url
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not initiate Google Drive OAuth')
      setConnecting(false)
    }
  }

  const handleDisconnect = async () => {
    setDisconnecting(true)
    setError(null)
    try {
      const res = await disconnectGoogleDrive(businessId)
      setStatus(res)
      setConfirmDisconnect(false)
      setFiles([])
      setSelectedFile(null)
      setFileContent(null)
      setAnalysis(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to disconnect Google Drive')
    } finally {
      setDisconnecting(false)
    }
  }

  const handleSelectItem = async (item: DriveFileSummary) => {
    if (item.is_folder) {
      setFolderId(item.id)
      await loadFiles({ targetFolder: item.id })
      return
    }
    setLoadingPreview(true)
    setAnalysis(null)
    setError(null)
    try {
      const [detail, content] = await Promise.all([
        getGoogleDriveFileDetail(item.id, businessId),
        getGoogleDriveFileContent(item.id, businessId),
      ])
      setSelectedFile(detail)
      setFileContent(content)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load file preview')
    } finally {
      setLoadingPreview(false)
    }
  }

  const handleAnalyze = async (mode: 'summary' | 'insights' | 'tasks' | 'qa') => {
    if (!selectedFile) return
    if (mode === 'qa' && !question.trim()) return
    setAnalyzing(true)
    setError(null)
    try {
      const res = await analyzeGoogleDriveFile(
        selectedFile.id,
        { mode, question: mode === 'qa' ? question.trim() : undefined },
        businessId,
      )
      setAnalysis(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI document analysis failed')
    } finally {
      setAnalyzing(false)
    }
  }

  const isConnected = Boolean(status?.connected)

  return (
    <div className="space-y-4">
      {oauthNotice && oauthNotice.toLowerCase().includes('drive') && (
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
              <HardDrive size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display text-sm font-bold text-on-surface">
                  Google Drive (Read-Only)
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
                  : 'Connect Google Drive to browse Docs, Sheets, Slides, PDFs, DOCX, and XLSX for AI analysis.'}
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
                <span>{connecting ? 'Redirecting...' : 'Connect Google Drive'}</span>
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

      {showFiles && isConnected && (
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
                    if (e.key === 'Enter') void loadFiles()
                  }}
                  placeholder="Search Drive files..."
                  className="w-full rounded-xl border border-outline-variant bg-surface-container py-2 pl-8 pr-3 text-xs text-on-surface placeholder:text-outline focus:border-primary-container focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => void loadFiles()}
                disabled={loadingFiles}
                className="inline-flex items-center gap-1 rounded-xl border border-outline-variant bg-surface-container px-3 py-2 text-xs text-on-surface-variant hover:text-on-surface"
              >
                <RefreshCw size={12} className={loadingFiles ? 'animate-spin' : ''} />
              </button>
            </div>

            {folderId && (
              <button
                type="button"
                onClick={() => {
                  setFolderId(null)
                  void loadFiles({ targetFolder: null })
                }}
                className="text-[11px] font-medium text-primary hover:underline"
              >
                ← Back to root files
              </button>
            )}

            {loadingFiles && files.length === 0 ? (
              <div className="flex items-center justify-center py-10 text-xs text-outline">
                <Loader2 size={16} className="mr-2 animate-spin" />
                Loading Drive files...
              </div>
            ) : files.length === 0 ? (
              <div className="py-10 text-center text-xs text-outline">
                No matching files found in Google Drive.
              </div>
            ) : (
              <div className="max-h-[460px] space-y-2 overflow-y-auto pr-1">
                {files.map((item) => {
                  const active = selectedFile?.id === item.id
                  const label = getFileTypeLabel(item.mime_type)
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void handleSelectItem(item)}
                      className={`w-full rounded-xl border p-3 text-left transition ${
                        active
                          ? 'border-primary-container/50 bg-primary-container/10'
                          : 'border-outline-variant/60 bg-surface-container hover:border-outline-variant'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 truncate text-xs font-semibold text-on-surface">
                          {item.is_folder ? (
                            <Folder size={13} className="shrink-0 text-warning" />
                          ) : item.mime_type.includes('spreadsheet') || item.mime_type.includes('sheet') ? (
                            <FileSpreadsheet size={13} className="shrink-0 text-primary" />
                          ) : (
                            <FileText size={13} className="shrink-0 text-primary-container" />
                          )}
                          <span className="truncate">{item.name}</span>
                        </span>
                        <span className="shrink-0 rounded bg-surface-container-high px-1.5 py-0.5 text-[10px] text-outline">
                          {label}
                        </span>
                      </div>
                    </button>
                  )
                })}
                {nextPageToken && (
                  <button
                    type="button"
                    onClick={() => void loadFiles({ pageToken: nextPageToken, append: true })}
                    disabled={loadingFiles}
                    className="w-full rounded-xl border border-outline-variant bg-surface-container py-2 text-xs font-medium text-on-surface-variant hover:text-on-surface"
                  >
                    {loadingFiles ? 'Loading...' : 'Load more files'}
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-outline-variant bg-surface-container-low p-5 lg:col-span-7">
            {loadingPreview ? (
              <div className="flex h-64 items-center justify-center text-xs text-outline">
                <Loader2 size={16} className="mr-2 animate-spin" />
                Extracting document content...
              </div>
            ) : selectedFile ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-outline-variant pb-3">
                  <div>
                    <h3 className="font-display text-base font-bold text-on-surface">
                      {selectedFile.name}
                    </h3>
                    <p className="mt-1 text-[11px] text-outline">
                      {getFileTypeLabel(selectedFile.mime_type)} ·{' '}
                      {fileContent?.supported
                        ? `${fileContent.char_count} chars extracted${fileContent.truncated ? ' (truncated)' : ''}`
                        : 'Preview unavailable'}
                    </p>
                  </div>
                  {selectedFile.web_view_link && (
                    <a
                      href={selectedFile.web_view_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant bg-surface-container px-3 py-1.5 text-xs font-medium text-on-surface-variant hover:text-on-surface"
                    >
                      <ExternalLink size={12} />
                      <span>Open in Drive</span>
                    </a>
                  )}
                </div>

                {fileContent?.supported && (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleAnalyze('summary')}
                        disabled={analyzing}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-primary-container px-3 py-1.5 text-xs font-semibold text-on-primary transition hover:opacity-90 disabled:opacity-50"
                      >
                        {analyzing ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                        <span>Summarize Document</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleAnalyze('tasks')}
                        disabled={analyzing}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-primary-container/30 bg-primary-container/10 px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary-container/20 disabled:opacity-50"
                      >
                        <span>Extract Tasks &amp; Deadlines</span>
                      </button>
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={question}
                        onChange={(e) => setQuestion(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void handleAnalyze('qa')
                        }}
                        placeholder="Ask a question about this document..."
                        className="flex-1 rounded-xl border border-outline-variant bg-surface-container px-3 py-2 text-xs text-on-surface placeholder:text-outline focus:border-primary-container focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void handleAnalyze('qa')}
                        disabled={analyzing || !question.trim()}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant bg-surface-container px-3 py-2 text-xs font-medium text-on-surface hover:border-primary-container/50 disabled:opacity-50"
                      >
                        <Send size={12} />
                        <span>Ask</span>
                      </button>
                    </div>
                  </>
                )}

                {analysis && (
                  <div className="space-y-2 rounded-xl border border-primary-container/30 bg-primary-container/10 p-4 text-xs">
                    <div className="flex items-center justify-between text-[11px] font-bold text-primary">
                      <span>AI Document Analysis ({analysis.mode.toUpperCase()})</span>
                      <span>{analysis.source_reference}</span>
                    </div>
                    <p className="leading-relaxed text-on-surface">{analysis.answer}</p>
                    {analysis.key_points.length > 0 && (
                      <ul className="list-disc space-y-1 pl-4 text-on-surface-variant">
                        {analysis.key_points.map((pt, i) => (
                          <li key={i}>{pt}</li>
                        ))}
                      </ul>
                    )}
                    {analysis.action_items.length > 0 && (
                      <div>
                        <p className="font-semibold text-primary">Tasks &amp; Action Items:</p>
                        <ul className="mt-1 list-disc space-y-1 pl-4 text-on-surface-variant">
                          {analysis.action_items.map((act, i) => (
                            <li key={i}>{act}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                <div className="max-h-60 overflow-y-auto whitespace-pre-wrap rounded-xl border border-outline-variant/60 bg-surface-container p-4 text-xs leading-relaxed text-on-surface-variant">
                  {fileContent?.supported
                    ? fileContent.extracted_text || 'Document has no extractable text.'
                    : fileContent?.unsupported_reason || 'Unsupported file format.'}
                </div>
              </div>
            ) : (
              <div className="flex h-64 flex-col items-center justify-center text-center text-xs text-outline">
                <HardDrive size={24} className="mb-2 opacity-50" />
                <p>Select a file from Google Drive to preview its content and run AI analysis.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
