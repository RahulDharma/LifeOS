import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  History,
  Loader2,
  Play,
  ShieldAlert,
  Workflow,
} from 'lucide-react'
import {
  approveAutomationAction,
  listAutomationApprovals,
  listAutomationExecutions,
  listWorkflowTemplates,
  rejectAutomationAction,
  runAutomationWorkflow,
} from '../api/client'
import type {
  AutomationApprovalRecord,
  AutomationExecutionRecord,
  OrchestratorRunResponse,
  WorkflowTemplateInfo,
} from '../types/lifeos'

interface AutomationWorkspaceProps {
  businessId: string | null
  activeProvider: string
  activeModel: string
}

export function AutomationWorkspace({
  businessId,
  activeProvider,
  activeModel,
}: AutomationWorkspaceProps) {
  const [templates, setTemplates] = useState<WorkflowTemplateInfo[]>([])
  const [approvals, setApprovals] = useState<AutomationApprovalRecord[]>([])
  const [executions, setExecutions] = useState<AutomationExecutionRecord[]>([])
  const [runningTplId, setRunningTplId] = useState<string | null>(null)
  const [latestRun, setLatestRun] = useState<OrchestratorRunResponse | null>(null)
  const [decidingId, setDecidingId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const refreshData = useCallback(async () => {
    try {
      const [tpls, apps, execs] = await Promise.all([
        listWorkflowTemplates().catch(() => []),
        listAutomationApprovals(businessId, 12).catch(() => []),
        listAutomationExecutions(businessId, 10).catch(() => []),
      ])
      setTemplates(tpls)
      setApprovals(apps)
      setExecutions(execs)
    } catch {
      // Keep UI responsive
    }
  }, [businessId])

  useEffect(() => {
    void refreshData()
  }, [refreshData])

  const handleRunTemplate = async (tpl: WorkflowTemplateInfo) => {
    setRunningTplId(tpl.id)
    setError(null)
    setNotice(null)
    try {
      const res = await runAutomationWorkflow(
        {
          instruction: tpl.default_prompt,
          template_id: tpl.id,
          execution_mode: tpl.execution_mode,
          provider: activeProvider,
          model: activeModel,
        },
        businessId,
      )
      setLatestRun(res)
      await refreshData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Workflow execution failed')
    } finally {
      setRunningTplId(null)
    }
  }

  const handleApprove = async (id: string) => {
    setDecidingId(id)
    setError(null)
    try {
      const res = await approveAutomationAction(id, businessId)
      setNotice(res.detail)
      await refreshData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval execution failed')
    } finally {
      setDecidingId(null)
    }
  }

  const handleReject = async (id: string) => {
    setDecidingId(id)
    setError(null)
    try {
      const res = await rejectAutomationAction(id, businessId)
      setNotice(res.detail)
      await refreshData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rejection failed')
    } finally {
      setDecidingId(null)
    }
  }

  const pendingApprovals = approvals.filter((a) => a.status === 'pending')

  return (
    <div className="space-y-4">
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

      {/* Ready-to-Use Workflow Templates */}
      {templates.length > 0 && (
        <div className="rounded-2xl border border-outline-variant bg-surface-container-low p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-on-surface">
              <Workflow size={15} className="text-primary-container" />
              <span>Business Automation Workflows</span>
            </div>
            <span className="text-[11px] text-outline">Multi-agent · Approval-gated</span>
          </div>
          <div className="grid gap-3 md:grid-cols-3 lg:grid-cols-5">
            {templates.map((tpl) => (
              <div
                key={tpl.id}
                className="flex flex-col justify-between rounded-xl border border-outline-variant/60 bg-surface-container p-3.5 text-xs"
              >
                <div>
                  <p className="font-semibold text-on-surface">{tpl.name}</p>
                  <p className="mt-1 line-clamp-2 text-[11px] text-outline">{tpl.description}</p>
                  <p className="mt-1.5 text-[10px] text-primary">
                    {tpl.agents.length} agents · {tpl.execution_mode}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={runningTplId === tpl.id}
                  onClick={() => void handleRunTemplate(tpl)}
                  className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary-container px-3 py-1.5 text-[11px] font-semibold text-on-primary disabled:opacity-50"
                >
                  {runningTplId === tpl.id ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <Play size={12} />
                  )}
                  <span>{runningTplId === tpl.id ? 'Running...' : 'Run Workflow'}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Latest Consolidated Workflow Report */}
      {latestRun && (
        <div className="rounded-2xl border border-primary-container/35 bg-surface-container-low p-5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-2">
            <h4 className="font-display text-sm font-bold text-primary">
              Workflow Report: {latestRun.intent.replace(/_/g, ' ')}
            </h4>
            <span className="rounded bg-surface-container-high px-2 py-0.5 text-[10px] font-semibold text-primary">
              {latestRun.execution_status}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {latestRun.agent_results.map((ar) => (
              <span
                key={`${ar.agent_id}-${ar.step_number}`}
                className="rounded-lg border border-outline-variant bg-surface-container px-2.5 py-1 text-[11px] text-on-surface-variant"
              >
                {ar.step_number}. {ar.agent_name} ({ar.status})
              </span>
            ))}
          </div>
          <pre className="max-h-60 overflow-y-auto whitespace-pre-wrap rounded-xl border border-outline-variant bg-surface-container p-3 font-sans text-xs text-on-surface">
            {latestRun.final_response}
          </pre>
        </div>
      )}

      {/* Pending Approvals + Execution History */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-outline-variant bg-surface-container-low p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-bold text-on-surface">
              <ShieldAlert size={14} className="text-warning" />
              <span>Pending Approvals ({pendingApprovals.length})</span>
            </div>
          </div>
          {pendingApprovals.length === 0 ? (
            <p className="py-4 text-center text-xs text-outline">No pending external approvals.</p>
          ) : (
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {pendingApprovals.map((app) => (
                <div
                  key={app.id}
                  className="rounded-xl border border-warning-container/40 bg-warning-container/10 p-3 text-xs space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-warning">{app.action_type}</span>
                    <span className="text-[10px] text-outline">{app.agent_name}</span>
                  </div>
                  <p className="text-on-surface">{app.summary}</p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={decidingId === app.id}
                      onClick={() => void handleApprove(app.id)}
                      className="rounded-lg bg-primary-container px-3 py-1 text-[11px] font-semibold text-on-primary disabled:opacity-50"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={decidingId === app.id}
                      onClick={() => void handleReject(app.id)}
                      className="rounded-lg border border-error/40 px-3 py-1 text-[11px] font-semibold text-error"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-outline-variant bg-surface-container-low p-4 space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-on-surface">
            <History size={14} className="text-primary-container" />
            <span>Automation Execution History</span>
          </div>
          {executions.length === 0 ? (
            <p className="py-4 text-center text-xs text-outline">No workflow runs recorded yet.</p>
          ) : (
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {executions.map((ex) => (
                <div
                  key={ex.id}
                  className="rounded-xl border border-outline-variant/60 bg-surface-container p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-on-surface">
                      {ex.intent.replace(/_/g, ' ')}
                    </span>
                    <span className="rounded bg-surface-container-high px-1.5 py-0.5 text-[10px] text-primary">
                      {ex.status}
                    </span>
                  </div>
                  {ex.input_summary && (
                    <p className="mt-1 line-clamp-1 text-[11px] text-on-surface-variant">
                      {ex.input_summary}
                    </p>
                  )}
                  <p className="mt-0.5 text-[10px] text-outline">
                    Agents: {(ex.selected_agents || [ex.agent_name]).join(', ')}
                    {ex.duration_ms != null ? ` · ${ex.duration_ms}ms` : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
