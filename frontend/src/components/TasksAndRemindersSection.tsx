import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  Bell,
  BellOff,
  CalendarClock,
  Check,
  CheckCircle2,
  CheckSquare,
  Edit3,
  Loader2,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import {
  createReminder,
  createTask,
  deleteReminder,
  deleteTask,
  listReminders,
  listTasks,
  toggleTask,
  updateReminder,
  updateTask,
} from '../api/client'
import type { ReminderItem, TaskItem, TaskPriority } from '../types/lifeos'

interface TasksAndRemindersSectionProps {
  businessId: string | null
  onRefreshOverview?: () => Promise<void> | void
}

const PRIORITY_BADGE: Record<TaskPriority, { label: string; style: string }> = {
  critical: {
    label: 'Critical',
    style: 'bg-error-container text-on-error-container',
  },
  high: {
    label: 'High',
    style: 'bg-warning-container text-on-warning-container',
  },
  normal: {
    label: 'Normal',
    style: 'bg-secondary-container text-on-secondary-container',
  },
  medium: {
    label: 'Normal',
    style: 'bg-secondary-container text-on-secondary-container',
  },
  low: {
    label: 'Low',
    style: 'bg-surface-container-low text-on-surface-variant',
  },
}

function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return 'No due date'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function TasksAndRemindersSection({
  businessId,
  onRefreshOverview,
}: TasksAndRemindersSectionProps) {
  // Task state
  const [tasks, setTasks] = useState<TaskItem[]>([])
  const [tasksLoading, setTasksLoading] = useState(true)
  const [taskStatus, setTaskStatus] = useState<'all' | 'pending' | 'completed' | 'overdue'>('all')
  const [taskQuery, setTaskQuery] = useState('')
  const [taskSort, setTaskSort] = useState<'priority' | 'due_date' | 'created'>('created')

  // Create task state
  const [newTitle, setNewTitle] = useState('')
  const [newDescription, setNewDescription] = useState('')
  const [newPriority, setNewPriority] = useState<TaskPriority>('normal')
  const [newDueAt, setNewDueAt] = useState('')
  const [newCategory, setNewCategory] = useState('Executive')
  const [creatingTask, setCreatingTask] = useState(false)

  // Edit / Delete task state
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editPriority, setEditPriority] = useState<TaskPriority>('normal')
  const [editDueAt, setEditDueAt] = useState('')
  const [editCategory, setEditCategory] = useState('Executive')
  const [savingTask, setSavingTask] = useState(false)
  const [confirmDeleteTaskId, setConfirmDeleteTaskId] = useState<string | null>(null)

  // Reminder state
  const [reminders, setReminders] = useState<ReminderItem[]>([])
  const [remindersLoading, setRemindersLoading] = useState(true)
  const [reminderFilter, setReminderFilter] = useState<
    'all' | 'upcoming' | 'due' | 'completed' | 'dismissed'
  >('all')
  const [remTitle, setRemTitle] = useState('')
  const [remAt, setRemAt] = useState('')
  const [remTaskId, setRemTaskId] = useState('')
  const [creatingReminder, setCreatingReminder] = useState(false)

  // Edit / Delete reminder state
  const [editingRemId, setEditingRemId] = useState<string | null>(null)
  const [editRemTitle, setEditRemTitle] = useState('')
  const [editRemAt, setEditRemAt] = useState('')
  const [savingRem, setSavingRem] = useState(false)
  const [confirmDeleteRemId, setConfirmDeleteRemId] = useState<string | null>(null)

  // Feedback
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadTasks = useCallback(async () => {
    setTasksLoading(true)
    try {
      const data = await listTasks(
        { status: taskStatus, q: taskQuery, sort_by: taskSort },
        businessId,
      )
      setTasks(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tasks')
    } finally {
      setTasksLoading(false)
    }
  }, [businessId, taskStatus, taskQuery, taskSort])

  const loadReminders = useCallback(async () => {
    setRemindersLoading(true)
    try {
      const data = await listReminders(reminderFilter, businessId)
      setReminders(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load reminders')
    } finally {
      setRemindersLoading(false)
    }
  }, [businessId, reminderFilter])

  useEffect(() => {
    void loadTasks()
  }, [loadTasks])

  useEffect(() => {
    void loadReminders()
  }, [loadReminders])

  async function handleCreateTask(e: React.FormEvent) {
    e.preventDefault()
    if (!newTitle.trim() || creatingTask) return
    setError(null)
    setNotice(null)
    setCreatingTask(true)
    try {
      await createTask(
        {
          title: newTitle.trim(),
          description: newDescription.trim() || null,
          priority: newPriority,
          due_at: newDueAt ? new Date(newDueAt).toISOString() : null,
          category: newCategory.trim() || 'Executive',
        },
        businessId,
      )
      setNewTitle('')
      setNewDescription('')
      setNewDueAt('')
      setNewPriority('normal')
      setNotice('Task created.')
      await loadTasks()
      await onRefreshOverview?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create task')
    } finally {
      setCreatingTask(false)
    }
  }

  async function handleToggleTask(task: TaskItem) {
    setError(null)
    try {
      await toggleTask(task.id, !task.completed, businessId)
      setNotice(task.completed ? 'Task reopened.' : 'Task marked completed.')
      await loadTasks()
      await onRefreshOverview?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update task')
    }
  }

  function startEditTask(task: TaskItem) {
    setEditingTaskId(task.id)
    setEditTitle(task.title)
    setEditDescription(task.description ?? '')
    setEditPriority(task.priority)
    setEditDueAt(toDatetimeLocalValue(task.due_at))
    setEditCategory(task.category)
  }

  async function handleSaveTask(e: React.FormEvent) {
    e.preventDefault()
    if (!editingTaskId || !editTitle.trim() || savingTask) return
    setError(null)
    setSavingTask(true)
    try {
      await updateTask(
        editingTaskId,
        {
          title: editTitle.trim(),
          description: editDescription.trim(),
          priority: editPriority,
          due_at: editDueAt ? new Date(editDueAt).toISOString() : null,
          clear_due_at: !editDueAt,
          category: editCategory.trim() || 'Executive',
        },
        businessId,
      )
      setEditingTaskId(null)
      setNotice('Task updated.')
      await loadTasks()
      await onRefreshOverview?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update task')
    } finally {
      setSavingTask(false)
    }
  }

  async function handleDeleteTask(taskId: string) {
    setError(null)
    try {
      await deleteTask(taskId, businessId)
      setConfirmDeleteTaskId(null)
      setNotice('Task deleted.')
      await loadTasks()
      await onRefreshOverview?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete task')
    }
  }

  async function handleCreateReminder(e: React.FormEvent) {
    e.preventDefault()
    if (!remTitle.trim() || !remAt || creatingReminder) return
    setError(null)
    setNotice(null)
    setCreatingReminder(true)
    try {
      await createReminder(
        {
          title: remTitle.trim(),
          remind_at: new Date(remAt).toISOString(),
          task_id: remTaskId || null,
        },
        businessId,
      )
      setRemTitle('')
      setRemAt('')
      setRemTaskId('')
      setNotice('Reminder scheduled.')
      await loadReminders()
      await onRefreshOverview?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create reminder')
    } finally {
      setCreatingReminder(false)
    }
  }

  async function handleReminderStatus(rem: ReminderItem, status: 'completed' | 'dismissed' | 'pending') {
    setError(null)
    try {
      await updateReminder(rem.id, { status }, businessId)
      setNotice(`Reminder marked ${status}.`)
      await loadReminders()
      await onRefreshOverview?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update reminder')
    }
  }

  function startEditReminder(rem: ReminderItem) {
    setEditingRemId(rem.id)
    setEditRemTitle(rem.title)
    setEditRemAt(toDatetimeLocalValue(rem.remind_at))
  }

  async function handleSaveReminder(e: React.FormEvent) {
    e.preventDefault()
    if (!editingRemId || !editRemTitle.trim() || !editRemAt || savingRem) return
    setError(null)
    setSavingRem(true)
    try {
      await updateReminder(
        editingRemId,
        {
          title: editRemTitle.trim(),
          remind_at: new Date(editRemAt).toISOString(),
        },
        businessId,
      )
      setEditingRemId(null)
      setNotice('Reminder updated.')
      await loadReminders()
      await onRefreshOverview?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update reminder')
    } finally {
      setSavingRem(false)
    }
  }

  async function handleDeleteReminder(reminderId: string) {
    setError(null)
    try {
      await deleteReminder(reminderId, businessId)
      setConfirmDeleteRemId(null)
      setNotice('Reminder deleted.')
      await loadReminders()
      await onRefreshOverview?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete reminder')
    }
  }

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

      <div className="grid gap-5 xl:grid-cols-12">
        {/* Tasks Workspace (7 cols) */}
        <section className="space-y-4 rounded-xl border border-outline-variant bg-surface-container-lowest p-5 xl:col-span-7">
          <div className="flex items-center justify-between border-b border-outline-variant pb-3.5">
            <div>
              <h2 className="font-display text-base font-semibold text-on-surface">
                Executive Tasks
              </h2>
              <p className="text-xs text-on-surface-variant">
                Create, prioritize, track due dates, and manage completion
              </p>
            </div>
            <CheckSquare size={18} className="text-primary" />
          </div>

          {/* Create Task Form */}
          <form
            onSubmit={handleCreateTask}
            className="space-y-2.5 rounded-xl border border-outline-variant bg-surface-container-low p-3.5"
          >
            <div className="grid gap-2.5 sm:grid-cols-12">
              <input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="New task title..."
                required
                minLength={2}
                className="rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface placeholder-outline outline-none focus:border-primary sm:col-span-6"
              />
              <select
                aria-label="New task priority"
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
                className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-2 text-xs text-on-surface outline-none focus:border-primary sm:col-span-3"
              >
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
              <input
                type="text"
                aria-label="Task category"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Category"
                className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-2 text-xs text-on-surface placeholder-outline outline-none focus:border-primary sm:col-span-3"
              />
            </div>

            <div className="grid gap-2.5 sm:grid-cols-12">
              <input
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Optional description or context..."
                className="rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface placeholder-outline outline-none focus:border-primary sm:col-span-6"
              />
              <input
                type="datetime-local"
                aria-label="Due date and time"
                value={newDueAt}
                onChange={(e) => setNewDueAt(e.target.value)}
                className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-2 text-xs text-on-surface outline-none focus:border-primary sm:col-span-4"
              />
              <button
                type="submit"
                disabled={creatingTask || newTitle.trim().length < 2}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-on-primary transition-colors hover:bg-primary-container disabled:opacity-50 sm:col-span-2"
              >
                {creatingTask ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                <span>Add</span>
              </button>
            </div>
          </form>

          {/* Filters, Search & Sort */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1">
              {(['all', 'pending', 'completed', 'overdue'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setTaskStatus(tab)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium capitalize transition-colors ${
                    taskStatus === tab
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
                  value={taskQuery}
                  onChange={(e) => setTaskQuery(e.target.value)}
                  placeholder="Search tasks..."
                  className="w-36 bg-transparent text-xs text-on-surface placeholder-outline outline-none"
                />
              </div>
              <select
                aria-label="Sort tasks"
                value={taskSort}
                onChange={(e) =>
                  setTaskSort(e.target.value as 'priority' | 'due_date' | 'created')
                }
                className="rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-xs text-on-surface outline-none"
              >
                <option value="created">Newest</option>
                <option value="priority">Priority</option>
                <option value="due_date">Due Date</option>
              </select>
            </div>
          </div>

          {/* Task List */}
          {tasksLoading ? (
            <div className="flex items-center justify-center py-8 text-xs text-on-surface-variant">
              <Loader2 size={16} className="mr-2 animate-spin text-primary" />
              Loading tasks…
            </div>
          ) : tasks.length === 0 ? (
            <p className="py-8 text-center text-xs text-on-surface-variant">
              No tasks match the current filter. Create a task above to get started.
            </p>
          ) : (
            <div className="divide-y divide-outline-variant">
              {tasks.map((task) => {
                const badge = PRIORITY_BADGE[task.priority] ?? PRIORITY_BADGE.normal
                const isEditing = editingTaskId === task.id
                const isConfirmDelete = confirmDeleteTaskId === task.id

                return (
                  <div key={task.id} className="py-3 first:pt-1 last:pb-0">
                    {isEditing ? (
                      <form
                        onSubmit={handleSaveTask}
                        className="space-y-2.5 rounded-lg border border-primary/30 bg-surface-container-low p-3"
                      >
                        <div className="grid gap-2 sm:grid-cols-12">
                          <input
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            required
                            minLength={2}
                            className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 text-xs text-on-surface outline-none focus:border-primary sm:col-span-6"
                          />
                          <select
                            value={editPriority}
                            onChange={(e) => setEditPriority(e.target.value as TaskPriority)}
                            className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-xs text-on-surface outline-none sm:col-span-3"
                          >
                            <option value="low">Low</option>
                            <option value="normal">Normal</option>
                            <option value="high">High</option>
                            <option value="critical">Critical</option>
                          </select>
                          <input
                            value={editCategory}
                            onChange={(e) => setEditCategory(e.target.value)}
                            className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 text-xs text-on-surface outline-none sm:col-span-3"
                          />
                        </div>
                        <div className="grid gap-2 sm:grid-cols-12">
                          <input
                            value={editDescription}
                            onChange={(e) => setEditDescription(e.target.value)}
                            placeholder="Description..."
                            className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 text-xs text-on-surface outline-none sm:col-span-7"
                          />
                          <input
                            type="datetime-local"
                            value={editDueAt}
                            onChange={(e) => setEditDueAt(e.target.value)}
                            className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2 py-1.5 text-xs text-on-surface outline-none sm:col-span-5"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingTaskId(null)}
                            className="rounded-lg border border-outline-variant px-3 py-1 text-xs font-medium text-on-surface-variant hover:text-on-surface"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={savingTask}
                            className="rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-on-primary hover:bg-primary-container disabled:opacity-50"
                          >
                            {savingTask ? 'Saving…' : 'Save'}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <button
                            type="button"
                            onClick={() => void handleToggleTask(task)}
                            aria-label={task.completed ? 'Reopen task' : 'Complete task'}
                            className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded border transition-colors ${
                              task.completed
                                ? 'border-primary bg-primary text-on-primary'
                                : 'border-outline bg-transparent hover:border-primary'
                            }`}
                          >
                            {task.completed && <Check size={11} strokeWidth={3} />}
                          </button>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`text-xs font-semibold ${
                                  task.completed
                                    ? 'line-through text-outline'
                                    : 'text-on-surface'
                                }`}
                              >
                                {task.title}
                              </span>
                              <span
                                className={`rounded-sm px-2 py-0.5 text-xs font-medium ${badge.style}`}
                              >
                                {badge.label}
                              </span>
                              {task.is_overdue && (
                                <span className="rounded-sm bg-error-container px-2 py-0.5 text-xs font-semibold text-on-error-container">
                                  Overdue
                                </span>
                              )}
                            </div>
                            {task.description && (
                              <p className="mt-1 text-xs text-on-surface-variant">
                                {task.description}
                              </p>
                            )}
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
                              <span className="font-mono">
                                {task.due_at ? formatDateTime(task.due_at) : task.due_label}
                              </span>
                              <span>·</span>
                              <span>{task.category}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEditTask(task)}
                            aria-label="Edit task"
                            className="rounded-md p-1.5 text-on-surface-variant hover:bg-surface-container-low hover:text-primary"
                          >
                            <Edit3 size={14} />
                          </button>
                          {isConfirmDelete ? (
                            <div className="flex items-center gap-1 rounded-md border border-error/30 bg-error-container px-2 py-1 text-xs">
                              <button
                                type="button"
                                onClick={() => void handleDeleteTask(task.id)}
                                className="font-semibold text-on-error-container hover:underline"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteTaskId(null)}
                                className="text-on-error-container/80"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTaskId(task.id)}
                              aria-label="Delete task"
                              className="rounded-md p-1.5 text-on-surface-variant hover:bg-error-container hover:text-error"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </section>

        {/* Reminders Workspace (5 cols) */}
        <section className="space-y-4 rounded-xl border border-outline-variant bg-surface-container-lowest p-5 xl:col-span-5">
          <div className="flex items-center justify-between border-b border-outline-variant pb-3.5">
            <div>
              <h2 className="font-display text-base font-semibold text-on-surface">Reminders</h2>
              <p className="text-xs text-on-surface-variant">
                Scheduled alerts &amp; follow-ups from Unified Inbox
              </p>
            </div>
            <Bell size={18} className="text-primary" />
          </div>

          <form
            onSubmit={handleCreateReminder}
            className="space-y-2.5 rounded-xl border border-outline-variant bg-surface-container-low p-3.5"
          >
            <input
              value={remTitle}
              onChange={(e) => setRemTitle(e.target.value)}
              placeholder="Reminder title..."
              required
              minLength={2}
              className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs text-on-surface placeholder-outline outline-none focus:border-primary"
            />
            <div className="grid gap-2 sm:grid-cols-12">
              <input
                type="datetime-local"
                aria-label="Reminder date and time"
                value={remAt}
                onChange={(e) => setRemAt(e.target.value)}
                required
                className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-2 text-xs text-on-surface outline-none focus:border-primary sm:col-span-7"
              />
              <button
                type="submit"
                disabled={creatingReminder || remTitle.trim().length < 2 || !remAt}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-on-primary transition-colors hover:bg-primary-container disabled:opacity-50 sm:col-span-5"
              >
                {creatingReminder ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <CalendarClock size={14} />
                )}
                <span>Set Reminder</span>
              </button>
            </div>
            {tasks.length > 0 && (
              <select
                aria-label="Link reminder to task"
                value={remTaskId}
                onChange={(e) => setRemTaskId(e.target.value)}
                className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 text-xs text-on-surface outline-none"
              >
                <option value="">Optional: Link to a task…</option>
                {tasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            )}
          </form>

          <div className="flex flex-wrap gap-1">
            {(['all', 'upcoming', 'due', 'completed', 'dismissed'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setReminderFilter(tab)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium capitalize transition-colors ${
                  reminderFilter === tab
                    ? 'bg-secondary-container text-on-secondary-container'
                    : 'bg-surface-container-low text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          {remindersLoading ? (
            <div className="flex items-center justify-center py-8 text-xs text-on-surface-variant">
              <Loader2 size={16} className="mr-2 animate-spin text-primary" />
              Loading reminders…
            </div>
          ) : reminders.length === 0 ? (
            <p className="py-8 text-center text-xs text-on-surface-variant">
              No reminders in this view. Create one above or from Unified Inbox.
            </p>
          ) : (
            <div className="divide-y divide-outline-variant">
              {reminders.map((rem) => {
                const isEditing = editingRemId === rem.id
                const isConfirmDelete = confirmDeleteRemId === rem.id
                return (
                  <div key={rem.id} className="py-3 first:pt-1 last:pb-0">
                    {isEditing ? (
                      <form
                        onSubmit={handleSaveReminder}
                        className="space-y-2 rounded-lg border border-primary/30 bg-surface-container-low p-3"
                      >
                        <input
                          value={editRemTitle}
                          onChange={(e) => setEditRemTitle(e.target.value)}
                          required
                          minLength={2}
                          className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 text-xs text-on-surface outline-none"
                        />
                        <input
                          type="datetime-local"
                          value={editRemAt}
                          onChange={(e) => setEditRemAt(e.target.value)}
                          required
                          className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 text-xs text-on-surface outline-none"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingRemId(null)}
                            className="rounded-lg border border-outline-variant px-2.5 py-1 text-xs text-on-surface-variant"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={savingRem}
                            className="rounded-lg bg-primary px-2.5 py-1 text-xs font-semibold text-on-primary"
                          >
                            {savingRem ? 'Saving…' : 'Save'}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`text-xs font-semibold ${
                                  rem.status !== 'pending'
                                    ? 'line-through text-outline'
                                    : 'text-on-surface'
                                }`}
                              >
                                {rem.title}
                              </span>
                              {rem.is_due && rem.status === 'pending' && (
                                <span className="rounded-sm bg-warning-container px-2 py-0.5 text-xs font-semibold text-on-warning-container">
                                  Due
                                </span>
                              )}
                              {rem.status !== 'pending' && (
                                <span className="rounded-sm bg-surface-container-low px-2 py-0.5 text-xs font-medium capitalize text-on-surface-variant">
                                  {rem.status}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 font-mono text-xs text-on-surface-variant">
                              {formatDateTime(rem.remind_at)}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEditReminder(rem)}
                              aria-label="Edit reminder"
                              className="rounded-md p-1.5 text-on-surface-variant hover:bg-surface-container-low hover:text-primary"
                            >
                              <Edit3 size={14} />
                            </button>
                            {isConfirmDelete ? (
                              <div className="flex items-center gap-1 rounded-md border border-error/30 bg-error-container px-2 py-1 text-xs">
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteReminder(rem.id)}
                                  className="font-semibold text-on-error-container hover:underline"
                                >
                                  Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteRemId(null)}
                                  className="text-on-error-container/80"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteRemId(rem.id)}
                                aria-label="Delete reminder"
                                className="rounded-md p-1.5 text-on-surface-variant hover:bg-error-container hover:text-error"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </div>

                        {rem.status === 'pending' && (
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => void handleReminderStatus(rem, 'completed')}
                              className="inline-flex items-center gap-1 rounded-md bg-success-container px-2.5 py-1 text-xs font-medium text-on-success-container hover:opacity-90"
                            >
                              <Check size={12} />
                              Complete
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleReminderStatus(rem, 'dismissed')}
                              className="inline-flex items-center gap-1 rounded-md border border-outline-variant bg-surface-container-low px-2.5 py-1 text-xs font-medium text-on-surface-variant hover:text-on-surface"
                            >
                              <BellOff size={12} />
                              Dismiss
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
