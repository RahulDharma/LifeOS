import {
  BarChart3,
  Bot,
  Brain,
  CalendarDays,
  CheckSquare,
  Globe,
  Inbox,
  LayoutDashboard,
  Leaf,
  LogOut,
  Megaphone,
  Plug,
  Settings2,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import type { AuthUser, Business, NavSectionId } from '../types/lifeos'

export interface NavItemConfig {
  id: NavSectionId
  label: string
  icon: LucideIcon
  badge?: string
  dot?: boolean
}

export const NAV_ITEMS: NavItemConfig[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'assistant', label: 'AI Assistant', icon: Bot, dot: true },
  { id: 'inbox', label: 'Inbox', icon: Inbox, badge: '2' },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'bi', label: 'Business Intelligence', icon: BarChart3 },
  { id: 'research', label: 'Research', icon: Globe },
  { id: 'marketing', label: 'Marketing', icon: Megaphone },
  { id: 'memory', label: 'Memory', icon: Brain },
  { id: 'integrations', label: 'Integrations', icon: Plug },
  { id: 'settings', label: 'Settings', icon: Settings2 },
]

interface SidebarProps {
  activeSection: NavSectionId
  onSelect: (section: NavSectionId) => void
  mobileOpen: boolean
  onCloseMobile: () => void
  user: AuthUser
  businesses: Business[]
  activeBusinessId: string | null
  onSelectBusiness: (businessId: string) => void
  onLogout: () => void
}

export function Sidebar({
  activeSection,
  onSelect,
  mobileOpen,
  onCloseMobile,
  user,
  businesses,
  activeBusinessId,
  onSelectBusiness,
  onLogout,
}: SidebarProps) {
  const initials = user.full_name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  const activeBiz = businesses.find((b) => b.id === activeBusinessId) ?? businesses[0]
  const bizInitials = activeBiz
    ? activeBiz.name
        .split(' ')
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'OS'

  const navContent = (
    <div className="flex h-full flex-col justify-between border-r border-sidebar-hover bg-sidebar p-4 text-on-sidebar">
      <div className="flex flex-col gap-4 overflow-y-auto pr-0.5">
        {/* Brand */}
        <div className="flex items-center justify-between px-2">
          <div className="flex items-center gap-2.5">
            <div className="grid h-7 w-7 shrink-0 place-items-center rounded border border-sidebar-muted/30 bg-sidebar-active text-on-sidebar">
              <Leaf size={15} strokeWidth={1.6} aria-hidden="true" />
            </div>
            <span className="font-display text-[15px] font-semibold tracking-tight text-on-sidebar">
              LifeOS
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-sidebar-muted">v2.4</span>
            <button
              type="button"
              onClick={onCloseMobile}
              className="rounded-lg p-1.5 text-sidebar-muted hover:bg-sidebar-hover hover:text-on-sidebar lg:hidden"
              aria-label="Close navigation"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Business Switcher */}
        {businesses.length > 0 && (
          <div className="flex items-center gap-2.5 rounded-md bg-sidebar-hover px-3 py-2 transition-colors hover:bg-sidebar-active">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm bg-secondary-container font-sans text-xs font-semibold text-on-secondary-container">
              {bizInitials}
            </span>
            <div className="min-w-0 flex-1">
              <select
                aria-label="Active business"
                value={activeBusinessId ?? businesses[0].id}
                onChange={(e) => onSelectBusiness(e.target.value)}
                className="w-full cursor-pointer bg-transparent text-xs font-medium text-on-sidebar outline-none"
              >
                {businesses.map((biz) => (
                  <option key={biz.id} value={biz.id} className="bg-sidebar text-on-sidebar">
                    {biz.name}
                  </option>
                ))}
              </select>
              <span className="block text-xs text-sidebar-muted">Workspace</span>
            </div>
          </div>
        )}

        {/* 12-Item Navigation */}
        <nav aria-label="Main navigation" className="flex flex-col gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const isActive = activeSection === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelect(item.id)
                  onCloseMobile()
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`group flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-[13px] font-medium transition-colors duration-150 ${
                  isActive
                    ? 'bg-sidebar-active text-on-sidebar-active'
                    : 'text-sidebar-muted hover:bg-sidebar-hover hover:text-on-sidebar'
                }`}
              >
                <span className="flex items-center gap-3 truncate">
                  <Icon
                    size={16}
                    strokeWidth={1.5}
                    className={
                      isActive
                        ? 'shrink-0 text-on-sidebar-active'
                        : 'shrink-0 text-sidebar-muted group-hover:text-on-sidebar'
                    }
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.dot && !item.badge && (
                  <span className="h-2 w-2 shrink-0 rounded-full bg-secondary-container" aria-hidden="true" />
                )}
                {item.badge && (
                  <span className="ml-2 rounded-full bg-sidebar-active px-2 py-0.5 font-mono text-xs font-medium tabular-nums text-on-sidebar">
                    {item.badge}
                  </span>
                )}
              </button>
            )
          })}
        </nav>
      </div>

      {/* Footer: Tagline + User Profile */}
      <div className="mt-4 space-y-3 border-t border-sidebar-hover pt-3">
        <p className="px-1 text-xs leading-relaxed text-sidebar-muted">
          One AI Assistant to Manage Your Business Day.
        </p>
        <div className="flex items-center justify-between gap-2 rounded-md bg-sidebar-hover/60 px-2.5 py-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sidebar-active font-sans text-xs font-semibold text-on-sidebar">
              {initials || 'EX'}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-on-sidebar">{user.full_name}</p>
              <p className="truncate text-xs text-sidebar-muted">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            className="rounded-md p-1.5 text-sidebar-muted transition-colors hover:bg-sidebar-active hover:text-on-sidebar"
            aria-label="Sign out"
          >
            <LogOut size={15} strokeWidth={1.5} />
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <>
      <aside className="hidden w-64 shrink-0 lg:block">{navContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-on-surface/50 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[85vw]">{navContent}</aside>
        </div>
      )}
    </>
  )
}
