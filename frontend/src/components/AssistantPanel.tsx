import { useState } from 'react'
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  History,
  Loader2,
  MessageSquarePlus,
  Mic,
  MicOff,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { useSpeechRecognition } from '../hooks/useSpeechRecognition'
import type { ChatMessage, ConversationSummary, OrchestratorStatus } from '../types/lifeos'
import { FormattedMessage } from './FormattedMessage'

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
  const voice = useSpeechRecognition((transcript) => {
    setInput(transcript)
  })

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = input.trim()
    if (!trimmed || sending) return
    if (voice.isListening || voice.isInitializing) {
      voice.stop()
    }
    setInput('')
    await onSendMessage(trimmed)
  }

  return (
    <section
      className={`flex flex-col rounded-xl border border-outline-variant bg-surface-container-lowest p-5 ${
        fullHeight ? 'min-h-[640px]' : 'min-h-[520px]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-4">
        <div className="flex items-center gap-3">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-on-primary">
            <Sparkles size={17} />
          </div>
          <div>
            <h3 className="font-display text-base font-semibold text-on-surface">Ask LifeOS</h3>
            <p className="text-xs text-on-surface-variant">
              LangGraph Orchestrator · {activeProvider} ·{' '}
              <span className="font-mono">{activeModel}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              showHistory
                ? 'border-primary/40 bg-secondary-container text-on-secondary-container'
                : 'border-outline-variant bg-surface-container-low text-on-surface-variant hover:text-on-surface'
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
            className="inline-flex items-center gap-1 rounded-lg bg-secondary-container px-2.5 py-1.5 text-xs font-medium text-on-secondary-container hover:bg-surface-container-high"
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
            <div className="ai-orb-stage relative flex h-14 w-14 items-center justify-center">
              <div className="ai-orb-float relative flex h-11 w-11 items-center justify-center">
                <div className="ai-orb-ring ai-orb-ring--secondary" aria-hidden="true" />
                <div className="ai-orb-ring ai-orb-ring--primary" aria-hidden="true">
                  <span className="ai-orb-satellite" />
                </div>
                <div className="ai-orb-sphere flex h-11 w-11 items-center justify-center">
                  <div className="ai-orb-core" aria-hidden="true" />
                </div>
              </div>
            </div>
            <h4 className="mt-4 font-display text-base font-semibold text-on-surface">
              Executive AI Command Center
            </h4>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-on-surface-variant">
              Request a daily briefing, email triage, meeting preparation, or multi-agent workflow.
              External actions are always held for your explicit approval.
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
                    className={`max-w-[94%] rounded-xl px-4 py-3.5 text-[13px] leading-relaxed ${
                      msg.isError
                        ? 'border border-error/35 bg-error-container text-on-error-container'
                        : msg.role === 'user'
                          ? 'border border-primary/20 bg-secondary-container/60 text-on-surface'
                          : 'border border-outline-variant bg-surface-container-lowest text-on-surface shadow-xs'
                    }`}
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
                      <div className="flex items-center gap-1.5">
                        {msg.isError ? (
                          <>
                            <AlertCircle size={13} className="text-error" />
                            <span className="text-error">Error</span>
                          </>
                        ) : msg.role === 'assistant' ? (
                          <>
                            <Bot size={13} />
                            <span>LifeOS Orchestrator</span>
                          </>
                        ) : (
                          <span>You</span>
                        )}
                        <span className="text-outline-variant">·</span>
                        <span className="font-mono font-normal text-on-surface-variant">
                          {msg.timestamp}
                        </span>
                      </div>

                      {statusBadge && (
                        <span
                          className={`rounded border px-2 py-0.5 text-xs font-semibold uppercase ${statusBadge.style}`}
                        >
                          {statusBadge.label}
                        </span>
                      )}
                    </div>

                    {msg.role === 'assistant' && !msg.isError ? (
                      <FormattedMessage content={msg.content} />
                    ) : (
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    )}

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

        {voice.isListening && (
          <div
            role="status"
            className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-primary/25 bg-secondary-container/60 px-3 py-1.5 text-xs text-on-secondary-container"
          >
            <span className="flex items-center gap-2 font-medium">
              <span className="h-2 w-2 animate-pulse rounded-full bg-error" aria-hidden="true" />
              Listening… speak now (edit before sending, or click mic to stop)
            </span>
            <button
              type="button"
              onClick={voice.stop}
              className="font-semibold text-primary hover:underline"
            >
              Stop
            </button>
          </div>
        )}

        {voice.error && (
          <div
            role="alert"
            className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-error/30 bg-error-container px-3 py-1.5 text-xs text-on-error-container"
          >
            <span>{voice.error}</span>
            <button
              type="button"
              onClick={voice.clearError}
              aria-label="Dismiss voice error"
              className="shrink-0"
            >
              <X size={13} />
            </button>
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
            disabled={voice.isInitializing || sending}
            onClick={() => {
              if (voice.isListening) {
                voice.stop()
              } else {
                voice.start(input)
              }
            }}
            aria-pressed={voice.isListening}
            title={
              !voice.isSupported
                ? 'Speech recognition is not supported in this browser'
                : voice.isListening
                  ? 'Stop voice input'
                  : 'Start voice input'
            }
            className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-colors disabled:opacity-45 ${
              voice.isListening
                ? 'bg-error-container text-error'
                : 'bg-surface-container-low text-on-surface-variant hover:text-primary'
            }`}
            aria-label={voice.isListening ? 'Stop voice input' : 'Start voice input'}
          >
            {voice.isInitializing ? (
              <Loader2 size={15} className="animate-spin" />
            ) : voice.isListening ? (
              <MicOff size={15} />
            ) : (
              <Mic size={15} />
            )}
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
