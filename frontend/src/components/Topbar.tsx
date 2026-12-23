import { Command, Menu, ShieldCheck } from 'lucide-react'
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
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between border-b border-outline-variant bg-surface/90 px-4 backdrop-blur-md sm:px-8">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileNav}
          className="rounded-lg border border-outline-variant bg-surface-container-low p-1.5 text-on-surface-variant transition-colors hover:text-on-surface lg:hidden"
          aria-label="Open navigation"
        >
          <Menu size={18} />
        </button>
        <div className="flex items-center gap-2 text-xs text-outline">
          <span className="hidden sm:inline">Workspace</span>
          <span className="hidden text-outline-variant sm:inline">/</span>
          <span className="font-semibold text-on-surface">{currentNav?.label ?? 'Overview'}</span>
        </div>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3">
        <div
          role="status"
          className="inline-flex items-center gap-2 rounded-md border border-outline-variant bg-surface-container-low px-2.5 py-1 text-[11px] font-medium text-primary"
          title={
            apiConnected
              ? `API: ${health.status} · MySQL: ${health.database.status}`
              : 'FastAPI backend unreachable'
          }
        >
          <span
            className={`h-2 w-2 rounded-full ${
              !apiConnected
                ? 'bg-error'
                : dbConnected
                  ? 'bg-primary-container shadow-[0_0_8px_rgba(242,184,128,0.6)]'
                  : 'bg-warning'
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

        <div className="hidden items-center gap-1.5 rounded-md border border-warning/30 bg-warning-container px-2.5 py-1 text-[11px] font-medium text-on-warning-container md:inline-flex">
          <ShieldCheck size={13} />
          <span>Approval Guard</span>
        </div>

        <button
          type="button"
          onClick={onQuickJumpAssistant}
          className="inline-flex items-center gap-1.5 rounded-md border border-outline-variant bg-surface-container-low px-2.5 py-1 text-[11px] font-medium text-on-surface-variant transition-colors hover:border-outline hover:text-on-surface"
          aria-label="Open AI Assistant"
        >
          <Command size={12} className="text-primary-container" />
          <span className="hidden sm:inline">Ask AI</span>
        </button>

        <div className="hidden items-center gap-2 border-l border-outline-variant pl-3 md:flex">
          <div className="grid h-7 w-7 place-items-center rounded-full border border-outline-variant bg-surface-container-high font-display text-[11px] font-bold text-primary">
            {initials || 'EX'}
          </div>
          <span className="text-xs font-medium text-on-surface">{userName}</span>
        </div>
      </div>
    </header>
  )
}
