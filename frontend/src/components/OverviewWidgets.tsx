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
} from '../types/lifeos'

export function MeetingsPanel({ meetings }: { meetings: MeetingItem[] }) {
  return (
    <section className="rounded-2xl border border-outline-variant bg-surface-container-low p-5">
      <div className="flex items-center justify-between border-b border-outline-variant pb-3.5">
        <div>
          <h3 className="font-display text-sm font-bold text-on-surface">Today&apos;s agenda</h3>
          <p className="text-[11px] text-outline">Executive schedule &amp; conflicts</p>
        </div>
        <CalendarDays size={16} className="text-primary-container" />
      </div>

      {meetings.length === 0 ? (
        <p className="mt-6 text-center text-xs text-outline">No meetings scheduled today.</p>
      ) : (
        <ol className="mt-4 space-y-3 border-l border-outline-variant pl-3.5">
          {meetings.map((mtg) => (
            <li key={mtg.id} className="group relative">
              <span
                className={`absolute -left-[19px] top-1.5 h-2 w-2 rounded-full ${
                  mtg.status === 'conflict' ? 'bg-warning' : 'bg-primary-container'
                }`}
              />
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-on-surface">{mtg.title}</div>
                  <div className="mt-0.5 font-mono text-[10px] text-outline">
                    {mtg.time_range} · {mtg.location}
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                    mtg.status === 'conflict'
                      ? 'border border-warning/35 bg-warning-container text-on-warning-container'
                      : 'border border-outline-variant bg-surface-container-high text-primary'
                  }`}
                >
                  {mtg.status === 'conflict' ? 'Conflict' : 'Confirmed'}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-on-surface-variant">{mtg.brief}</p>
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
  onCreateTask: (title: string, priority: 'high' | 'medium' | 'low') => Promise<void>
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
    <section className="rounded-2xl border border-outline-variant bg-surface-container-low p-5">
      <div className="flex items-center justify-between border-b border-outline-variant pb-3.5">
        <div>
          <h3 className="font-display text-sm font-bold text-on-surface">Priority tasks</h3>
          <p className="text-[11px] text-outline">Persisted in MySQL 8</p>
        </div>
        <CheckSquare size={16} className="text-primary-container" />
      </div>

      <form onSubmit={handleAdd} className="mt-3.5 flex gap-2">
        <input
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="Add priority task…"
          className="min-w-0 flex-1 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-1.5 text-xs text-on-surface placeholder-outline outline-none transition-colors focus:border-primary-container"
        />
        <button
          type="submit"
          disabled={adding || !newTitle.trim()}
          className="inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-surface-container-high px-3 py-1.5 text-[11px] font-semibold text-primary transition-colors hover:bg-surface-bright disabled:opacity-45"
        >
          <Plus size={13} />
          Add
        </button>
      </form>

      <div className="mt-3 divide-y divide-outline-variant">
        {tasks.map((task) => (
          <button
            key={task.id}
            type="button"
            onClick={() => onToggleTask(task.id, !task.completed)}
            className="-mx-1.5 flex w-full items-start gap-2.5 rounded-lg px-1.5 py-2.5 text-left transition-colors hover:bg-surface-container"
          >
            <span
              className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded border transition-colors ${
                task.completed
                  ? 'border-primary-container bg-primary-container text-on-primary-container'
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
              <div className="mt-0.5 flex items-center gap-2 text-[10px] text-outline">
                <span>{task.due_label}</span>
                <span>·</span>
                <span
                  className={
                    task.priority === 'high'
                      ? 'font-semibold text-warning'
                      : task.priority === 'medium'
                        ? 'text-primary'
                        : 'text-outline'
                  }
                >
                  {task.priority}
                </span>
              </div>
            </div>
          </button>
        ))}
      </div>
    </section>
  )
}

export function EmailsPanel({ emails }: { emails: EmailItem[] }) {
  return (
    <section className="rounded-2xl border border-outline-variant bg-surface-container-low p-5">
      <div className="flex items-center justify-between border-b border-outline-variant pb-3.5">
        <div>
          <h3 className="font-display text-sm font-bold text-on-surface">Inbox triage</h3>
          <p className="text-[11px] text-outline">High-signal executive messages</p>
        </div>
        <Mail size={16} className="text-primary-container" />
      </div>

      <div className="mt-3 divide-y divide-outline-variant">
        {emails.map((email) => (
          <div key={email.id} className="py-3 first:pt-1 last:pb-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-on-surface">{email.sender}</span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                  email.urgency === 'urgent'
                    ? 'bg-error-container text-on-error-container'
                    : email.urgency === 'important'
                      ? 'bg-warning-container text-on-warning-container'
                      : 'bg-surface-container-high text-on-surface-variant'
                }`}
              >
                {email.urgency}
              </span>
            </div>
            <div className="mt-0.5 text-[11px] font-medium text-on-surface-variant">
              {email.subject}
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-outline">{email.summary}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

export function FollowUpsPanel({ followups }: { followups: FollowUpItem[] }) {
  return (
    <section className="rounded-2xl border border-outline-variant bg-surface-container-low p-5">
      <div className="flex items-center justify-between border-b border-outline-variant pb-3.5">
        <div>
          <h3 className="font-display text-sm font-bold text-on-surface">Customer follow-ups</h3>
          <p className="text-[11px] text-outline">CRM pipeline actions</p>
        </div>
        <Users size={16} className="text-primary-container" />
      </div>

      <div className="mt-3 divide-y divide-outline-variant">
        {followups.map((item) => (
          <div key={item.id} className="py-3 first:pt-1 last:pb-0">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-on-surface">{item.customer_name}</div>
                <div className="text-[10px] text-outline">
                  {item.company} · {item.stage}
                </div>
              </div>
              <span className="rounded-md bg-surface-container-high px-2 py-0.5 text-[10px] font-medium text-primary">
                {item.owner_agent}
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-on-surface-variant">{item.next_step}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

export function BusinessPulsePanel({ activity }: { activity: BusinessActivitySummary }) {
  return (
    <section className="rounded-2xl border border-outline-variant bg-surface-container-low p-5">
      <div className="flex items-center justify-between border-b border-outline-variant pb-3.5">
        <div>
          <h3 className="font-display text-sm font-bold text-on-surface">Business activity</h3>
          <p className="text-[11px] text-outline">{activity.team_focus}</p>
        </div>
        <Activity size={16} className="text-primary-container" />
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2.5">
        <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-3">
          <div className="text-[10px] text-outline">Revenue MTD</div>
          <div className="mt-1 font-display tabular-nums text-sm font-bold text-on-surface">
            {activity.revenue_mtd}
          </div>
        </div>
        <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-3">
          <div className="text-[10px] text-outline">Expenses MTD</div>
          <div className="mt-1 font-display tabular-nums text-sm font-bold text-on-surface">
            {activity.expenses_mtd}
          </div>
        </div>
        <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-3">
          <div className="text-[10px] text-outline">Net Margin</div>
          <div className="mt-1 font-display tabular-nums text-sm font-bold text-primary">
            {activity.net_margin}
          </div>
        </div>
      </div>

      <ul className="mt-3.5 space-y-1.5">
        {activity.highlights.map((item) => (
          <li key={item} className="flex items-start gap-2 text-[11px] text-on-surface-variant">
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary-container" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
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
    <section className="rounded-2xl border border-outline-variant bg-surface-container-low p-5">
      <div className="flex items-center justify-between border-b border-outline-variant pb-3.5">
        <div>
          <h3 className="font-display text-sm font-bold text-on-surface">
            AI-generated recommendations
          </h3>
          <p className="text-[11px] text-outline">Proactive executive next steps</p>
        </div>
        <Sparkles size={16} className="text-primary-container" />
      </div>

      <div className="mt-3 divide-y divide-outline-variant">
        {recommendations.map((rec) => (
          <div key={rec.id} className="py-3 first:pt-1 last:pb-0">
            <div className="flex items-start justify-between gap-2">
              <div className="text-xs font-semibold text-on-surface">{rec.title}</div>
              <span className="shrink-0 rounded bg-surface-container-high px-1.5 py-0.5 text-[10px] text-primary">
                {rec.suggested_agent}
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-on-surface-variant">
              {rec.rationale}
            </p>
            <button
              type="button"
              onClick={() => onRunPrompt(rec.action_prompt)}
              className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-primary-container transition-colors hover:text-primary"
            >
              <span>Run in Orchestrator</span>
              <ArrowUpRight size={13} />
            </button>
          </div>
        ))}
      </div>
    </section>
  )
}
