import { useState } from 'react'
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  History,
  Loader2,
  MessageSquarePlus,
  Mic,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react'
import type { ChatMessage, ConversationSummary, OrchestratorStatus } from '../types/lifeos'

interface AssistantPanelProps {
  messages: ChatMessage[]
  suggestedPrompts: string[]
  sending: boolean
  activeProvider: string
  activeModel: string
  conversations: ConversationSummary[]
  activeConversationId: string | null
  onSendMessage: (text: string) => Promise<void> | void
  onNewConversation: () => void
  onSelectConversation: (conversationId: string) => Promise<void> | void
  onDeleteConversation: (conversationId: string) => Promise<void> | void
  fullHeight?: boolean
}

const STATUS_LABELS: Record<OrchestratorStatus, { label: string; style: string }> = {
  analyzing: {
    label: 'Analyzing',
    style: 'bg-surface-container-high text-primary border-outline-variant',
  },
  planning: {
    label: 'Planning',
    style: 'bg-surface-container-high text-primary border-outline-variant',
  },
  routing: {
    label: 'Routing',
    style: 'bg-surface-container-high text-primary border-outline-variant',
  },
  running: {
    label: 'Running',
    style: 'bg-surface-container-high text-primary border-outline-variant',
  },
  awaiting_approval: {
    label: 'Awaiting Approval',
    style: 'bg-warning-container text-on-warning-container border-warning/35',
  },
  partially_completed: {
    label: 'Partially Completed',
    style: 'bg-warning-container text-on-warning-container border-warning/35',
  },
  completed: {
    label: 'Completed',
    style: 'bg-surface-container-high text-primary border-primary-container/30',
  },
  failed: {
    label: 'Failed',
    style: 'bg-error-container text-on-error-container border-error/35',
  },
}

export function AssistantPanel({
  messages,
  suggestedPrompts,
  sending,
  activeProvider,
  activeModel,
  conversations,
  activeConversationId,
  onSendMessage,
  onNewConversation,
  onSelectConversation,
  onDeleteConversation,
  fullHeight = false,
}: AssistantPanelProps) {
  const [input, setInput] = useState('')
  const [showHistory, setShowHistory] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = input.trim()
    if (!trimmed || sending) return
    setInput('')
    await onSendMessage(trimmed)
  }

  return (
    <section
      className={`flex flex-col rounded-2xl border border-outline-variant bg-surface-container-low p-5 ${
        fullHeight ? 'min-h-[640px]' : 'min-h-[520px]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-4">
        <div className="flex items-center gap-3">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary-container text-on-primary-container">
            <Sparkles size={17} />
          </div>
          <div>
            <h3 className="font-display text-sm font-bold text-on-surface">Ask LifeOS</h3>
            <p className="text-[11px] text-outline">
              LangGraph Orchestrator · {activeProvider} ·{' '}
              <span className="font-mono">{activeModel}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
              showHistory
                ? 'border-primary-container/50 bg-surface-container-high text-primary'
                : 'border-outline-variant bg-surface-container text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <History size={13} />
            <span>History ({conversations.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onNewConversation()
              setShowHistory(false)
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-surface-container-high px-2.5 py-1.5 text-[11px] font-semibold text-primary hover:bg-surface-bright"
          >
            <MessageSquarePlus size={13} />
            <span>New</span>
          </button>
        </div>
      </div>

      {showHistory && (
        <div className="mt-3 max-h-48 space-y-1.5 overflow-y-auto rounded-xl border border-outline-variant bg-surface-container-lowest p-2.5">
          <div className="px-1 text-[10px] font-bold uppercase tracking-wider text-outline">
            Recent Conversations
          </div>
          {conversations.length === 0 ? (
            <p className="px-1 py-2 text-xs text-outline">No saved conversations yet.</p>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv.id}
                className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs ${
                  activeConversationId === conv.id
                    ? 'bg-surface-container-high text-primary'
                    : 'text-on-surface-variant hover:bg-surface-container'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    void onSelectConversation(conv.id)
                    setShowHistory(false)
                  }}
                  className="min-w-0 flex-1 truncate text-left font-medium"
                >
                  {conv.title}
                </button>
                <span className="shrink-0 font-mono text-[10px] text-outline">
                  {conv.message_count} msgs
                </span>
                <button
                  type="button"
                  onClick={() => void onDeleteConversation(conv.id)}
                  className="shrink-0 rounded p-1 text-outline hover:bg-surface-bright hover:text-error"
                  aria-label="Delete conversation"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))
          )}
        </div>
      )}

      <div className="flex-1 space-y-4 overflow-y-auto py-4">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-3 py-6 text-center">
            <div className="grid h-14 w-14 place-items-center rounded-2xl border border-primary-container/40 bg-surface-container-high text-primary shadow-[0_0_32px_rgba(242,184,128,0.14)]">
              <Sparkles size={24} />
            </div>
            <h4 className="mt-4 font-display text-base font-semibold text-on-surface">
              What can I take off your plate?
            </h4>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-on-surface-variant">
              LifeOS classifies your intent, builds an execution plan for complex tasks, dispatches
              specialized agents, and gates sensitive actions for your approval.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {suggestedPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onSendMessage(prompt)}
                  className="rounded-full border border-outline-variant bg-surface-container px-3 py-1.5 text-[11px] font-medium text-on-surface-variant transition-colors hover:border-primary-container/50 hover:bg-surface-container-high hover:text-primary"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3.5 pr-1">
            {messages.map((msg) => {
              const orch = msg.orchestrationMeta
              const statusBadge = orch
                ? STATUS_LABELS[orch.execution_status] ?? STATUS_LABELS.completed
                : null

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[94%] rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                      msg.isError
                        ? 'border border-error/35 bg-error-container text-on-error-container'
                        : msg.role === 'user'
                          ? 'border border-primary-container/35 bg-surface-container-high text-on-surface'
                          : 'border border-outline-variant bg-surface-container-lowest text-on-surface'
                    }`}
                  >
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider text-primary-container">
                      <div className="flex items-center gap-1.5">
                        {msg.isError ? (
                          <>
                            <AlertCircle size={12} className="text-error" />
                            <span className="text-error">Error</span>
                          </>
                        ) : msg.role === 'assistant' ? (
                          <>
                            <Bot size={12} />
                            <span>LifeOS Orchestrator</span>
                          </>
                        ) : (
                          <span>You</span>
                        )}
                        <span className="text-outline-variant">·</span>
                        <span className="font-mono font-normal text-outline">{msg.timestamp}</span>
                      </div>

                      {statusBadge && (
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${statusBadge.style}`}
                        >
                          {statusBadge.label}
                        </span>
                      )}
                    </div>

                    <p className="whitespace-pre-wrap">{msg.content}</p>

                    {orch && (
                      <div className="mt-3 space-y-2.5 border-t border-outline-variant pt-2.5">
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span className="rounded-md border border-outline-variant bg-surface-container-high px-2 py-0.5 font-medium text-primary">
                            Intent: {orch.intent} ({Math.round(orch.intent_confidence * 100)}%)
                          </span>
                          {orch.selected_agents.map((agent) => (
                            <span
                              key={agent}
                              className="rounded-md bg-surface-container px-2 py-0.5 font-medium text-on-surface-variant"
                            >
                              {agent}
                            </span>
                          ))}
                          <span className="rounded-md bg-surface-container px-2 py-0.5 font-mono text-outline">
                            {orch.provider} · {orch.model}
                          </span>
                        </div>

                        {orch.intent_explanation && (
                          <p className="text-[11px] text-on-surface-variant">
                            <strong className="font-semibold text-on-surface">Understood:</strong>{' '}
                            {orch.intent_explanation}
                          </p>
                        )}

                        {orch.agent_results && orch.agent_results.length > 0 && (
                          <div className="space-y-2 rounded-xl border border-outline-variant bg-surface-container-low p-3">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-outline">
                                Agent Execution ({orch.agent_results.length} step
                                {orch.agent_results.length === 1 ? '' : 's'})
                              </span>
                              <span className="font-mono text-[10px] text-outline">
                                {orch.complexity}
                              </span>
                            </div>
                            <ol className="space-y-2 border-l border-outline-variant pl-3">
                              {orch.agent_results.map((agentRes) => (
                                <li
                                  key={`${agentRes.agent_id}-${agentRes.step_number}`}
                                  className="relative text-[11px]"
                                >
                                  <span
                                    className={`absolute -left-[17px] top-1 h-2 w-2 rounded-full ${
                                      agentRes.status === 'failed' || agentRes.status === 'unavailable'
                                        ? 'bg-error'
                                        : agentRes.status === 'awaiting_approval'
                                          ? 'bg-warning'
                                          : 'bg-primary-container'
                                    }`}
                                  />
                                  <div className="flex flex-wrap items-center justify-between gap-1">
                                    <span className="font-semibold text-on-surface">
                                      {agentRes.step_number}. {agentRes.agent_name}
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-mono text-[10px] text-outline">
                                        {agentRes.duration_ms}ms
                                      </span>
                                      <span
                                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                          agentRes.status === 'failed' ||
                                          agentRes.status === 'unavailable'
                                            ? 'bg-error-container text-on-error-container'
                                            : agentRes.status === 'awaiting_approval'
                                              ? 'bg-warning-container text-on-warning-container'
                                              : 'bg-surface-container-high text-primary'
                                        }`}
                                      >
                                        {agentRes.status.replace('_', ' ')}
                                      </span>
                                    </div>
                                  </div>
                                  {agentRes.error_message && (
                                    <p className="mt-0.5 text-error">{agentRes.error_message}</p>
                                  )}
                                </li>
                              ))}
                            </ol>
                          </div>
                        )}

                        {orch.approval_required ? (
                          <div className="flex items-start gap-2 rounded-xl border border-warning/35 bg-warning-container p-2.5 text-[11px] text-on-warning-container">
                            <ShieldAlert size={15} className="mt-0.5 shrink-0 text-warning" />
                            <div>
                              <span className="font-semibold">
                                Approval Required ({orch.action_proposals.length} proposed action
                                {orch.action_proposals.length === 1 ? '' : 's'}):
                              </span>{' '}
                              <span>
                                Saved as pending approval proposals. No external action was
                                executed.
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 text-[10px] text-outline">
                            <CheckCircle2 size={12} className="text-primary-container" />
                            <span>Advisory response only · No external actions executed</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
            {sending && (
              <div className="flex items-center gap-2 text-xs text-primary">
                <Loader2 size={14} className="animate-spin" />
                <span>Analyzing, planning, and running agents with {activeProvider}…</span>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="border-t border-outline-variant pt-3">
        {messages.length > 0 && (
          <div className="mb-2.5 flex flex-wrap gap-1.5">
            {suggestedPrompts.slice(0, 3).map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => onSendMessage(prompt)}
                className="rounded-full border border-outline-variant bg-surface-container px-2.5 py-1 text-[10px] text-on-surface-variant hover:border-primary-container/50 hover:text-primary"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest p-1.5 focus-within:border-primary-container"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Tell LifeOS what you need…"
            className="min-w-0 flex-1 bg-transparent px-2.5 py-1.5 text-xs text-on-surface placeholder-outline outline-none"
          />
          <button
            type="button"
            title="Voice input (scheduled for Phase 8)"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface-container text-on-surface-variant hover:text-on-surface"
            aria-label="Voice input"
          >
            <Mic size={15} />
          </button>
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary-container text-on-primary-container transition-opacity hover:bg-primary disabled:opacity-45"
            aria-label="Send message"
          >
            <Send size={15} />
          </button>
        </form>
        <p className="mt-2 text-center text-[10px] text-outline">
          LangGraph orchestrator executes safe reads and proposes external actions behind approval
          gates.
        </p>
      </div>
    </section>
  )
}
