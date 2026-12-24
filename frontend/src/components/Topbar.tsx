import { ChevronRight, Menu, ShieldCheck, Sparkles } from 'lucide-react'
import type { HealthResponse, NavSectionId } from '../types/lifeos'
import { NAV_ITEMS } from './Sidebar'

interface TopbarProps {
  activeSection: NavSectionId
  health: HealthResponse | null
  healthError: boolean
  userName: string
  onOpenMobileNav: () => void
  onQuickJumpAssistant: () => void
}

export function Topbar({
  activeSection,
  health,
  healthError,
  userName,
  onOpenMobileNav,
  onQuickJumpAssistant,
}: TopbarProps) {
  const currentNav = NAV_ITEMS.find((n) => n.id === activeSection)
  const apiConnected = !healthError && health !== null
  const dbConnected = health?.database.status === 'connected'

  const initials = userName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-outline-variant bg-surface-container-lowest px-4 sm:px-7">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileNav}
          className="rounded-md border border-outline-variant bg-surface-container-low p-1.5 text-on-surface-variant transition-colors hover:text-on-surface lg:hidden"
          aria-label="Open navigation"
        >
          <Menu size={18} strokeWidth={1.5} />
        </button>
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs font-medium">
          <span className="hidden text-on-surface-variant sm:inline">LifeOS</span>
          <ChevronRight
            size={14}
            strokeWidth={1.5}
            className="hidden text-on-surface-variant sm:inline"
            aria-hidden="true"
          />
          <span className="font-semibold text-on-surface">{currentNav?.label ?? 'Overview'}</span>
        </nav>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3">
        <div
          role="status"
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
            !apiConnected
              ? 'bg-error-container text-on-error-container'
              : dbConnected
                ? 'bg-success-container text-on-success-container'
                : 'bg-warning-container text-on-warning-container'
          }`}
          title={
            apiConnected
              ? `API: ${health.status} · MySQL: ${health.database.status}`
              : 'FastAPI backend unreachable'
          }
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              !apiConnected ? 'bg-error' : dbConnected ? 'bg-success' : 'bg-warning'
            }`}
          />
          <span className="hidden sm:inline">
            {!apiConnected
              ? 'API offline'
              : dbConnected
                ? 'API & MySQL Connected'
                : 'API Online · DB Pending'}
          </span>
          <span className="sm:hidden">{apiConnected ? 'Online' : 'Offline'}</span>
        </div>

        <div className="hidden items-center gap-1.5 rounded-full bg-secondary-container px-2.5 py-1 text-xs font-medium text-on-secondary-container md:inline-flex">
          <ShieldCheck size={14} strokeWidth={1.5} />
          <span>Approval Guard: Active</span>
        </div>

        <button
          type="button"
          onClick={onQuickJumpAssistant}
          className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-on-primary transition-colors hover:bg-primary-container"
          aria-label="Open AI Assistant"
        >
          <Sparkles size={14} strokeWidth={1.5} />
          <span className="hidden sm:inline">Ask AI</span>
          <span className="hidden font-mono text-xs opacity-80 sm:inline">⌘K</span>
        </button>

        <div className="hidden items-center gap-2 border-l border-outline-variant pl-3 md:flex">
          <div className="grid h-7 w-7 place-items-center rounded-full bg-secondary-container font-sans text-xs font-semibold text-on-secondary-container">
            {initials || 'EX'}
          </div>
          <span className="text-xs font-medium text-on-surface">{userName}</span>
        </div>
      </div>
    </header>
  )
}
