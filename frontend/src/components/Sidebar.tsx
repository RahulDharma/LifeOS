import {
  BarChart3,
  Bot,
  Brain,
  CalendarDays,
  CheckSquare,
  Globe,
  Inbox,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Plug,
  Settings2,
  Sparkles,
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

  const navContent = (
    <div className="flex h-full flex-col justify-between border-r border-outline-variant bg-surface-container-lowest p-4">
      <div className="flex flex-col gap-4 overflow-y-auto pr-0.5">
        {/* Brand */}
        <div className="flex items-center justify-between px-1.5">
          <div className="flex items-center gap-2.5">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary-container text-on-primary-container shadow-[0_0_20px_rgba(242,184,128,0.2)]">
              <Sparkles size={17} />
            </div>
            <div className="min-w-0">
              <span className="block font-display text-base font-bold leading-none tracking-tight text-on-surface">
                LifeOS
              </span>
              <span className="mt-0.5 block text-[11px] text-on-surface-variant">Executive AI</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-on-surface-variant hover:bg-surface-container hover:text-on-surface lg:hidden"
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        {/* Business Switcher */}
        {businesses.length > 0 && (
          <div className="rounded-lg border border-outline-variant bg-surface-container-low px-2.5 py-2">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 shrink-0 rounded-full bg-primary-container" aria-hidden="true" />
              <select
                aria-label="Active business"
                value={activeBusinessId ?? businesses[0].id}
                onChange={(e) => onSelectBusiness(e.target.value)}
                className="w-full bg-transparent text-xs font-semibold text-on-surface outline-none"
              >
                {businesses.map((biz) => (
                  <option
                    key={biz.id}
                    value={biz.id}
                    className="bg-surface-container-low text-on-surface"
                  >
                    {biz.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* 12-Item Navigation */}
        <nav aria-label="Main navigation" className="space-y-0.5">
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
                className={`group flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition-colors ${
                  isActive
                    ? 'bg-surface-container text-primary shadow-[inset_0_0_0_1px_rgba(242,184,128,0.22)]'
                    : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon
                    size={16}
                    className={
                      isActive
                        ? 'shrink-0 text-primary-container'
                        : 'shrink-0 text-outline group-hover:text-primary'
                    }
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.dot && (
                  <span className="h-2 w-2 shrink-0 rounded-full bg-primary-container" aria-hidden="true" />
                )}
                {item.badge && (
                  <span className="ml-2 rounded-full bg-surface-container-high px-2 py-0.5 font-mono text-[10px] font-medium tabular-nums text-on-surface">
                    {item.badge}
                  </span>
                )}
              </button>
            )
          })}
        </nav>
      </div>

      {/* Footer: Tagline + User Profile */}
      <div className="mt-4 space-y-3 border-t border-outline-variant pt-3">
        <p className="px-1 text-[11px] leading-relaxed text-outline">
          One AI Assistant to Manage Your Business Day.
        </p>
        <div className="flex items-center justify-between gap-2 rounded-lg border border-outline-variant bg-surface-container-low px-2.5 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-surface-container-high font-display text-[11px] font-bold text-primary">
              {initials || 'EX'}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-on-surface">{user.full_name}</p>
              <p className="truncate text-[10px] text-outline">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            className="rounded-md p-1.5 text-outline transition-colors hover:bg-surface-container-high hover:text-error"
            aria-label="Sign out"
          >
            <LogOut size={14} />
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <>
      <aside className="hidden w-60 shrink-0 lg:block">{navContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[85vw]">{navContent}</aside>
        </div>
      )}
    </>
  )
}
