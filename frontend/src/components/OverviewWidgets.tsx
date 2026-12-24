import { useState } from 'react'
import {
  Activity,
  ArrowUpRight,
  CalendarDays,
  Check,
  CheckSquare,
  Mail,
  Plus,
  Sparkles,
  Users,
} from 'lucide-react'
import type {
  BusinessActivitySummary,
  EmailItem,
  FollowUpItem,
  MeetingItem,
  RecommendationItem,
  TaskItem,
  TaskPriority,
} from '../types/lifeos'

export function MeetingsPanel({ meetings }: { meetings: MeetingItem[] }) {
  return (
    <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5">
      <div className="flex items-center justify-between border-b border-outline-variant pb-3.5">
        <div>
          <h3 className="font-display text-base font-semibold text-on-surface">
            Today&apos;s agenda
          </h3>
          <p className="text-xs text-on-surface-variant">Executive schedule &amp; conflicts</p>
        </div>
        <CalendarDays size={16} strokeWidth={1.5} className="text-primary" />
      </div>

      {meetings.length === 0 ? (
        <p className="mt-6 text-center text-xs text-on-surface-variant">
          No meetings scheduled today.
        </p>
      ) : (
        <ol className="mt-4 space-y-3.5 border-l border-outline-variant pl-3.5">
          {meetings.map((mtg) => (
            <li key={mtg.id} className="group relative">
              <span
                className={`absolute -left-[19px] top-1.5 h-2 w-2 rounded-full ${
                  mtg.status === 'conflict' ? 'bg-warning' : 'bg-primary'
                }`}
              />
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-on-surface">{mtg.title}</div>
                  <div className="mt-0.5 font-mono text-xs text-on-surface-variant tabular-nums">
                    {mtg.time_range} · {mtg.location}
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-sm px-2 py-0.5 text-xs font-medium ${
                    mtg.status === 'conflict'
                      ? 'bg-warning-container text-on-warning-container'
                      : 'bg-secondary-container text-on-secondary-container'
                  }`}
                >
                  {mtg.status === 'conflict' ? 'Conflict' : 'Confirmed'}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">{mtg.brief}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

export function TasksPanel({
  tasks,
  onToggleTask,
  onCreateTask,
}: {
  tasks: TaskItem[]
  onToggleTask: (taskId: string, completed: boolean) => Promise<void>
  onCreateTask: (title: string, priority: TaskPriority) => Promise<void>
}) {
  const [newTitle, setNewTitle] = useState('')
  const [adding, setAdding] = useState(false)

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault()
    if (!newTitle.trim() || adding) return
    setAdding(true)
    try {
      await onCreateTask(newTitle.trim(), 'medium')
      setNewTitle('')
    } finally {
      setAdding(false)
    }
  }

  return (
    <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5">
      <div className="flex items-center justify-between border-b border-outline-variant pb-3.5">
        <div>
          <h3 className="font-display text-base font-semibold text-on-surface">Priority tasks</h3>
          <p className="text-xs text-on-surface-variant">Persisted in MySQL 8</p>
        </div>
        <CheckSquare size={16} strokeWidth={1.5} className="text-primary" />
      </div>

      <form onSubmit={handleAdd} className="mt-3.5 flex gap-2">
        <input
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="Add priority task…"
          className="min-w-0 flex-1 rounded-lg border border-outline-variant bg-surface px-3 py-1.5 text-xs text-on-surface placeholder-outline outline-none transition-colors focus:border-primary"
        />
        <button
          type="submit"
          disabled={adding || !newTitle.trim()}
          className="inline-flex items-center gap-1 rounded-lg bg-secondary-container px-3 py-1.5 text-xs font-medium text-on-secondary-container transition-colors hover:bg-surface-container-high disabled:opacity-45"
        >
          <Plus size={14} />
          Add
        </button>
      </form>

      <div className="mt-3 divide-y divide-outline-variant">
        {tasks.length === 0 ? (
          <p className="py-5 text-center text-xs text-on-surface-variant">
            No tasks yet. Add a priority task above or ask the AI Assistant to create one.
          </p>
        ) : (
          tasks.map((task) => (
          <button
            key={task.id}
            type="button"
            onClick={() => onToggleTask(task.id, !task.completed)}
            className="-mx-1.5 flex w-full items-start gap-2.5 rounded-lg px-1.5 py-2.5 text-left transition-colors hover:bg-surface-container-low"
          >
            <span
              className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded border transition-colors ${
                task.completed
                  ? 'border-primary bg-primary text-on-primary'
                  : 'border-outline bg-transparent'
              }`}
            >
              {task.completed && <Check size={11} strokeWidth={3} />}
            </span>
            <div className="min-w-0 flex-1">
              <div
                className={`text-xs font-medium ${
                  task.completed ? 'line-through text-outline' : 'text-on-surface'
                }`}
              >
                {task.title}
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-on-surface-variant">
                <span>{task.due_label}</span>
                <span>·</span>
                <span
                  className={
                    task.priority === 'critical'
                      ? 'font-semibold text-error'
                      : task.priority === 'high'
                        ? 'font-semibold text-warning'
                        : task.priority === 'normal' || task.priority === 'medium'
                          ? 'font-medium text-primary'
                          : 'text-on-surface-variant'
                  }
                >
                  {task.priority === 'medium' ? 'normal' : task.priority}
                </span>
              </div>
            </div>
          </button>
          ))
        )}
      </div>
    </section>
  )
}

export function EmailsPanel({ emails }: { emails: EmailItem[] }) {
  return (
    <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5">
      <div className="flex items-center justify-between border-b border-outline-variant pb-3.5">
        <div>
          <h3 className="font-display text-base font-semibold text-on-surface">Inbox triage</h3>
          <p className="text-xs text-on-surface-variant">High-signal executive messages</p>
        </div>
        <Mail size={16} strokeWidth={1.5} className="text-primary" />
      </div>

      <div className="mt-3 divide-y divide-outline-variant">
        {emails.length === 0 ? (
          <p className="py-5 text-center text-xs text-on-surface-variant">
            No priority emails to display. Connect Gmail in Integrations to triage your inbox.
          </p>
        ) : (
          emails.map((email) => (
          <div key={email.id} className="py-3 first:pt-1 last:pb-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-on-surface">{email.sender}</span>
              <span
                className={`rounded-sm px-2 py-0.5 text-xs font-medium capitalize ${
                  email.urgency === 'urgent'
                    ? 'bg-error-container text-on-error-container'
                    : email.urgency === 'important'
                      ? 'bg-warning-container text-on-warning-container'
                      : 'bg-surface-container-low text-on-surface-variant'
                }`}
              >
                {email.urgency}
              </span>
            </div>
            <div className="mt-0.5 text-xs font-medium text-on-surface">{email.subject}</div>
            <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">{email.summary}</p>
          </div>
          ))
        )}
      </div>
    </section>
  )
}

export function FollowUpsPanel({ followups }: { followups: FollowUpItem[] }) {
  return (
    <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5">
      <div className="flex items-center justify-between border-b border-outline-variant pb-3.5">
        <div>
          <h3 className="font-display text-base font-semibold text-on-surface">
            Customer follow-ups
          </h3>
          <p className="text-xs text-on-surface-variant">CRM pipeline actions</p>
        </div>
        <Users size={16} strokeWidth={1.5} className="text-primary" />
      </div>

      <div className="mt-3 divide-y divide-outline-variant">
        {followups.length === 0 ? (
          <p className="py-5 text-center text-xs text-on-surface-variant">
            No customer follow-ups queued. Connect Google Contacts or Gmail to track customer
            interactions.
          </p>
        ) : (
          followups.map((item) => (
          <div key={item.id} className="py-3 first:pt-1 last:pb-0">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-on-surface">{item.customer_name}</div>
                <div className="text-xs text-on-surface-variant">
                  {item.company} · {item.stage}
                </div>
              </div>
              <span className="rounded-sm bg-secondary-container px-2 py-0.5 text-xs font-medium text-on-secondary-container">
                {item.owner_agent}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-on-surface-variant">{item.next_step}</p>
          </div>
          ))
        )}
      </div>
    </section>
  )
}

export function BusinessPulsePanel({ activity }: { activity: BusinessActivitySummary }) {
  return (
    <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5">
      <div className="flex items-center justify-between border-b border-outline-variant pb-3.5">
        <div>
          <h3 className="font-display text-base font-semibold text-on-surface">
            Business activity
          </h3>
          <p className="text-xs text-on-surface-variant">{activity.team_focus}</p>
        </div>
        <Activity size={16} strokeWidth={1.5} className="text-primary" />
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2.5">
        <div className="rounded-lg border border-outline-variant bg-surface-container-low p-3">
          <div className="text-xs text-on-surface-variant">Revenue MTD</div>
          <div className="mt-1 font-display text-sm font-semibold tabular-nums text-on-surface">
            {activity.revenue_mtd}
          </div>
        </div>
        <div className="rounded-lg border border-outline-variant bg-surface-container-low p-3">
          <div className="text-xs text-on-surface-variant">Expenses MTD</div>
          <div className="mt-1 font-display text-sm font-semibold tabular-nums text-on-surface">
            {activity.expenses_mtd}
          </div>
        </div>
        <div className="rounded-lg border border-outline-variant bg-surface-container-low p-3">
          <div className="text-xs text-on-surface-variant">Net Margin</div>
          <div className="mt-1 font-display text-sm font-semibold tabular-nums text-success">
            {activity.net_margin}
          </div>
        </div>
      </div>

      {activity.highlights.length === 0 ? (
        <p className="mt-3.5 text-xs text-on-surface-variant">
          No business activity records logged yet for this workspace.
        </p>
      ) : (
        <ul className="mt-3.5 space-y-1.5">
          {activity.highlights.map((item) => (
            <li key={item} className="flex items-start gap-2 text-xs text-on-surface-variant">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function RecommendationsPanel({
  recommendations,
  onRunPrompt,
}: {
  recommendations: RecommendationItem[]
  onRunPrompt: (prompt: string) => void
}) {
  return (
    <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5">
      <div className="flex items-center justify-between border-b border-outline-variant pb-3.5">
        <div>
          <h3 className="font-display text-base font-semibold text-on-surface">
            AI-generated recommendations
          </h3>
          <p className="text-xs text-on-surface-variant">Proactive executive next steps</p>
        </div>
        <Sparkles size={16} strokeWidth={1.5} className="text-primary" />
      </div>

      <div className="mt-3 divide-y divide-outline-variant">
        {recommendations.length === 0 ? (
          <p className="py-5 text-center text-xs text-on-surface-variant">
            No recommendations generated yet. Run a Daily Briefing in the AI Assistant to surface
            prioritized next actions.
          </p>
        ) : (
          recommendations.map((rec) => (
          <div key={rec.id} className="py-3 first:pt-1 last:pb-0">
            <div className="flex items-start justify-between gap-2">
              <div className="text-xs font-semibold text-on-surface">{rec.title}</div>
              <span className="shrink-0 rounded-sm bg-secondary-container px-2 py-0.5 text-xs font-medium text-on-secondary-container">
                {rec.suggested_agent}
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
              {rec.rationale}
            </p>
            <button
              type="button"
              onClick={() => onRunPrompt(rec.action_prompt)}
              className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary transition-colors hover:text-primary-container"
            >
              <span>Run in Orchestrator</span>
              <ArrowUpRight size={14} />
            </button>
          </div>
          ))
        )}
      </div>
    </section>
  )
}
