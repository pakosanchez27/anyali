type MetricPoint = { label: string; value: number; missing?: boolean }

export function MetricsBarChart({ title, unit, points, valueFormatter = (value) => String(value) }: { title: string; unit: string; points: MetricPoint[]; valueFormatter?: (value: number) => string }) {
  const max = Math.max(1, ...points.map((point) => point.value))
  return <section aria-label={title}><div className="mb-3 flex items-baseline justify-between"><h3 className="font-semibold">{title}</h3><span className="text-muted-foreground text-xs">{unit}</span></div><div className="grid h-36 grid-cols-7 items-end gap-2 border-b border-border px-1">{points.map((point) => <div key={point.label} className="flex h-full min-w-0 flex-col justify-end gap-1"><span className="text-center text-[10px] font-medium">{point.missing ? '—' : valueFormatter(point.value)}</span><div className="min-h-1 rounded-t-md bg-primary/85 transition-all" style={{ height: point.missing ? '3px' : `${Math.max(8, point.value / max * 100)}%` }} title={point.missing ? 'Sin datos' : `${valueFormatter(point.value)} ${unit}`} /><span className="text-muted-foreground truncate text-center text-[10px]">{point.label}</span></div>)}</div></section>
}
