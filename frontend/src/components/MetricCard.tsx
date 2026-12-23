import type { ReactNode } from 'react'
import type { MetricItem } from '../types/lifeos'

interface MetricCardProps {
  metric: MetricItem
  icon: ReactNode
}

export function MetricCard({ metric, icon }: MetricCardProps) {
  return (
    <div className="group relative overflow-hidden rounded-xl border border-outline-variant bg-surface-container-low p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-outline hover:bg-surface-container hover:shadow-[0_12px_30px_rgba(0,0,0,0.35)]">
      <div className="flex items-center justify-between text-xs font-medium text-on-surface-variant">
        <span>{metric.label}</span>
        <span className="grid h-7 w-7 place-items-center rounded-lg bg-surface-container-high text-primary-container transition-colors">
          {icon}
        </span>
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-2">
        <strong className="font-display tabular-nums text-[26px] font-bold tracking-tight text-on-surface">
          {metric.value}
        </strong>
        <span
          className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold ${
            metric.trend === 'up'
              ? 'bg-surface-container-high text-primary'
              : 'bg-surface-container-high text-on-surface-variant'
          }`}
        >
          {metric.delta}
        </span>
      </div>
      <p className="mt-1.5 text-[11px] text-outline">{metric.note}</p>
    </div>
  )
}
