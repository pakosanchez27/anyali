type MetricPoint = { label: string; value: number; missing?: boolean }
type MetricSeries = { label: string; colorClass: string; points: MetricPoint[] }

export function MetricsStackedBarChart({ title, series }: { title: string; series: MetricSeries[] }) {
  const labels = series[0]?.points.map((point) => point.label) ?? []
  const totals = labels.map((_, index) => series.reduce((total, item) => total + (item.points[index]?.value ?? 0), 0))
  const max = Math.max(1, ...totals)

  return <section aria-label={title}><div className="mb-3 flex flex-wrap items-baseline justify-between gap-2"><h3 className="font-semibold">{title}</h3><div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">{series.map((item) => <span key={item.label} className="flex items-center gap-1.5"><span className={`size-2 rounded-full ${item.colorClass}`} />{item.label}</span>)}</div></div><div className="grid h-44 grid-cols-7 items-end gap-2 border-b border-border px-1">{labels.map((label, index) => { const total = totals[index]; return <div key={label} className="flex h-full min-w-0 flex-col justify-end gap-1"><span className="text-center text-[10px] font-medium">{total === 0 ? '—' : total}</span><div className="flex h-full flex-col-reverse justify-start overflow-hidden rounded-t-md">{total === 0 ? <div className="mt-auto h-0.75 bg-muted" /> : series.map((item) => { const value = item.points[index]?.value ?? 0; return value > 0 ? <div key={item.label} className={item.colorClass} style={{ height: `${value / max * 100}%` }} title={`${item.label}: ${value}`} /> : null })}</div><span className="text-muted-foreground truncate text-center text-[10px]">{label}</span></div>})}</div></section>
}
