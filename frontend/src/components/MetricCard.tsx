import type { ReactNode } from 'react'
import type { MetricItem } from '../types/lifeos'

interface MetricCardProps {
  metric: MetricItem
  icon: ReactNode
}

export function MetricCard({ metric, icon }: MetricCardProps) {
  return (
    <div className="group relative overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest p-5 transition-all duration-150 hover:border-primary/35 hover:shadow-sm">
      <div className="flex items-center justify-between text-xs font-medium text-on-surface-variant">
        <span>{metric.label}</span>
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-secondary-container text-primary transition-colors">
          {icon}
        </span>
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-2">
        <strong className="font-display text-[26px] font-semibold tracking-tight tabular-nums text-on-surface">
          {metric.value}
        </strong>
        <span
          className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-medium ${
            metric.trend === 'up'
              ? 'bg-success-container text-on-success-container'
              : 'bg-surface-container-low text-on-surface-variant'
          }`}
        >
          {metric.delta}
        </span>
      </div>
      <p className="mt-2 text-xs text-on-surface-variant">{metric.note}</p>
    </div>
  )
}
