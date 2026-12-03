import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { BarChart3, Info } from 'lucide-react'

import { api } from '@/api/client'
import type { Child, TimelineEvent } from '@/api/schema'
import { LoadingState } from '@/components/feedback-states'
import { MetricsBarChart } from '@/components/metrics-bar-chart'
import { MetricsStackedBarChart } from '@/components/metrics-stacked-bar-chart'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useFamily } from '@/family/family-provider'
import { db } from '@/offline/db'

type MetricEvent = Pick<TimelineEvent, 'id' | 'childId' | 'type' | 'occurredAt' | 'payload'>

const dateKey = (date: Date | string) => {
  const value = new Date(date)
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
}
const dateLabel = (date: Date) => new Intl.DateTimeFormat('es-MX', { weekday: 'short' }).format(date).replace('.', '')
const occurredAt = (type: string, payload: Record<string, unknown>) => type === 'growth_measurement' ? String(payload.measuredAt) : type === 'bottle_feeding' || type === 'diaper_change' || type === 'complementary_feeding' || type === 'health_entry' ? String(payload.occurredAt) : String(payload.startedAt)
const duration = (seconds: number) => `${Math.floor(seconds / 3600)} h ${String(Math.floor(seconds % 3600 / 60)).padStart(2, '0')} min`
const sleepDuration = (event: MetricEvent) => Math.max(0, (Date.parse(String(event.payload.endedAt)) - Date.parse(String(event.payload.startedAt))) / 1000)
const periodKey = (value: string, period: 'day' | 'week' | 'month') => {
  const date = new Date(value)
  if (period === 'day') return dateKey(date)
  if (period === 'month') return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
  const monday = new Date(date)
  monday.setHours(0, 0, 0, 0)
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
  return dateKey(monday)
}

function periodBuckets(period: 'day' | 'week' | 'month') {
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  if (period === 'day') return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today)
    date.setDate(date.getDate() - (6 - index))
    return { key: dateKey(date), label: dateLabel(date) }
  })
  if (period === 'week') return Array.from({ length: 8 }, (_, index) => {
    const date = new Date(today)
    date.setDate(date.getDate() - ((date.getDay() + 6) % 7) - (7 * (7 - index)))
    return { key: dateKey(date), label: `Sem. ${date.getDate()}/${date.getMonth() + 1}` }
  })
  return Array.from({ length: 6 }, (_, index) => {
    const date = new Date(today.getFullYear(), today.getMonth() - (5 - index), 1)
    return { key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`, label: new Intl.DateTimeFormat('es-MX', { month: 'short' }).format(date).replace('.', '') }
  })
}

export function MetricsPage() {
  const { activeFamily } = useFamily()
  const [children, setChildren] = useState<Child[]>([])
  const [childId, setChildId] = useState('all')
  const [sleepAveragePeriod, setSleepAveragePeriod] = useState<'day' | 'week' | 'month'>('day')
  const [diaperPeriod, setDiaperPeriod] = useState<'day' | 'week' | 'month'>('day')
  const [growthPeriod, setGrowthPeriod] = useState<'day' | 'week' | 'month'>('week')
  const [serverEvents, setServerEvents] = useState<TimelineEvent[]>([])
  const [loading, setLoading] = useState(true)
  const localRecords = useLiveQuery(async () => !activeFamily ? [] : db.records.where('familyId').equals(activeFamily.id).filter((record) => !record.deletedAt).toArray(), [activeFamily?.id], [])

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!activeFamily) { setLoading(false); return }

      setLoading(true)
      const [childrenResponse, timelineResponse] = await Promise.all([api.listChildren(activeFamily.id), api.listTimeline(activeFamily.id)])
      if (cancelled) return
      setChildren(childrenResponse.data.filter((child) => !child.archivedAt))
      setServerEvents(timelineResponse.data)
      setLoading(false)
    }
    void load()

    return () => { cancelled = true }
  }, [activeFamily])

  const events = useMemo(() => {
    const local: MetricEvent[] = localRecords.flatMap((record) => record.childId ? [{ id: record.id, childId: record.childId, type: record.entityType as TimelineEvent['type'], occurredAt: occurredAt(record.entityType, record.payload), payload: record.payload }] : [])
    const all = new Map<string, MetricEvent>(serverEvents.map((event) => [event.id, event]))
    local.forEach((event) => all.set(event.id, event))
    return [...all.values()].filter((event) => childId === 'all' || event.childId === childId)
  }, [childId, localRecords, serverEvents])

  const days = useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const date = new Date()
    date.setHours(0, 0, 0, 0)
    date.setDate(date.getDate() - (6 - index))
    return date
  }), [])
  const points = (types: string[]) => days.map((day) => {
    const count = events.filter((event) => types.includes(event.type) && dateKey(event.occurredAt) === dateKey(day)).length
    return { label: dateLabel(day), value: count, missing: count === 0 }
  })
  const sleepEvents = events.filter((event) => event.type === 'sleep_session')
  const sleepDurationPoints = days.map((day) => {
    const seconds = sleepEvents.filter((event) => dateKey(event.occurredAt) === dateKey(day)).reduce((total, event) => total + sleepDuration(event), 0)
    return { label: dateLabel(day), value: seconds, missing: seconds === 0 }
  })
  const averageSleepSeconds = useMemo(() => {
    const totals = new Map<string, number>()
    for (const event of sleepEvents) {
      const key = periodKey(event.occurredAt, sleepAveragePeriod)
      totals.set(key, (totals.get(key) ?? 0) + sleepDuration(event))
    }
    return totals.size === 0 ? 0 : [...totals.values()].reduce((total, seconds) => total + seconds, 0) / totals.size
  }, [sleepAveragePeriod, sleepEvents])
  const diaperEvents = events.filter((event) => event.type === 'diaper_change')
  const diaperBuckets = useMemo(() => periodBuckets(diaperPeriod), [diaperPeriod])
  const diaperPoints = (types: ('wet' | 'soiled' | 'mixed')[]) => diaperBuckets.map((bucket) => {
    const value = diaperEvents.filter((event) => periodKey(event.occurredAt, diaperPeriod) === bucket.key && types.includes(event.payload.type as 'wet' | 'soiled' | 'mixed')).length
    return { label: bucket.label, value, missing: value === 0 }
  })
  const diaperSummary = {
    changes: diaperEvents.filter((event) => diaperBuckets.some((bucket) => periodKey(event.occurredAt, diaperPeriod) === bucket.key)).length,
    pee: diaperEvents.filter((event) => (event.payload.type === 'wet' || event.payload.type === 'mixed') && diaperBuckets.some((bucket) => periodKey(event.occurredAt, diaperPeriod) === bucket.key)).length,
    poop: diaperEvents.filter((event) => (event.payload.type === 'soiled' || event.payload.type === 'mixed') && diaperBuckets.some((bucket) => periodKey(event.occurredAt, diaperPeriod) === bucket.key)).length,
  }
  const growthEvents = events.filter((event) => event.type === 'growth_measurement').sort((left, right) => Date.parse(left.occurredAt) - Date.parse(right.occurredAt))
  const growthBuckets = useMemo(() => periodBuckets(growthPeriod), [growthPeriod])
  const growthPoints = (field: 'weightGrams' | 'lengthMm', divisor: number) => growthBuckets.map((bucket) => {
    const measurements = growthEvents.filter((event) => periodKey(event.occurredAt, growthPeriod) === bucket.key && Number.isFinite(Number(event.payload[field])))
    const latest = measurements.at(-1)
    if (!latest) return { label: bucket.label, value: 0, missing: true }
    const previous = growthEvents.filter((event) => Date.parse(event.occurredAt) < Date.parse(latest.occurredAt) && Number.isFinite(Number(event.payload[field]))).at(-1)
    if (!previous) return { label: bucket.label, value: 0, missing: true }
    return { label: bucket.label, value: Math.max(0, (Number(latest.payload[field]) - Number(previous.payload[field])) / divisor), missing: false }
  })

  const sleepStatistics = <Card className="md:col-span-2"><CardHeader><CardTitle className="text-base">Sueño</CardTitle><CardDescription>Sesiones y duración total de sueño por día.</CardDescription></CardHeader><CardContent className="grid gap-6 lg:grid-cols-3"><MetricsBarChart title="Veces que durmió" unit="sesiones" points={points(['sleep_session'])} /><MetricsBarChart title="Tiempo dormido" unit="duración" points={sleepDurationPoints} valueFormatter={duration} /><div className="rounded-xl bg-muted/60 p-4"><label className="grid gap-1 text-sm font-medium">Promedio por<select value={sleepAveragePeriod} onChange={(event) => setSleepAveragePeriod(event.target.value as 'day' | 'week' | 'month')} className="h-9 rounded-lg border bg-background px-2 text-sm"><option value="day">Día</option><option value="week">Semana</option><option value="month">Mes</option></select></label><p className="mt-5 text-2xl font-bold tabular-nums">{averageSleepSeconds ? duration(averageSleepSeconds) : 'Sin datos'}</p><p className="text-muted-foreground mt-1 text-xs">Promedio de tiempo dormido por {sleepAveragePeriod === 'day' ? 'día' : sleepAveragePeriod === 'week' ? 'semana' : 'mes'}.</p></div></CardContent></Card>

  const diaperStatistics = <Card className="md:col-span-2"><CardHeader><div className="flex flex-wrap items-start justify-between gap-3"><div><CardTitle className="text-base">Pañales</CardTitle><CardDescription>Cambios y tipo de pañal registrados en el periodo.</CardDescription></div><label className="grid gap-1 text-sm font-medium">Agrupar por<select value={diaperPeriod} onChange={(event) => setDiaperPeriod(event.target.value as 'day' | 'week' | 'month')} className="h-9 rounded-lg border bg-background px-2 text-sm"><option value="day">Día</option><option value="week">Semana</option><option value="month">Mes</option></select></label></div></CardHeader><CardContent className="space-y-5"><div className="grid grid-cols-3 gap-3"><div className="rounded-xl bg-muted/60 p-3"><p className="text-muted-foreground text-xs">Cambios</p><p className="text-xl font-bold">{diaperSummary.changes}</p></div><div className="rounded-xl bg-muted/60 p-3"><p className="text-muted-foreground text-xs">Con pipí</p><p className="text-xl font-bold">{diaperSummary.pee}</p></div><div className="rounded-xl bg-muted/60 p-3"><p className="text-muted-foreground text-xs">Con popó</p><p className="text-xl font-bold">{diaperSummary.poop}</p></div></div><MetricsStackedBarChart title="Cambios de pañal" series={[{ label: 'Solo pipí', colorClass: 'bg-yellow-400', points: diaperPoints(['wet']) }, { label: 'Solo popó', colorClass: 'bg-[#8B5E3C]', points: diaperPoints(['soiled']) }, { label: 'Mixto', colorClass: 'bg-violet-500', points: diaperPoints(['mixed']) }]} /></CardContent></Card>

  const growthStatistics = <Card className="md:col-span-2"><CardHeader><div className="flex flex-wrap items-start justify-between gap-3"><div><CardTitle className="text-base">Crecimiento</CardTitle><CardDescription>Cambio respecto a la medición anterior del periodo.</CardDescription></div><label className="grid gap-1 text-sm font-medium">Agrupar por<select value={growthPeriod} onChange={(event) => setGrowthPeriod(event.target.value as 'day' | 'week' | 'month')} className="h-9 rounded-lg border bg-background px-2 text-sm"><option value="day">Día</option><option value="week">Semana</option><option value="month">Mes</option></select></label></div></CardHeader><CardContent className="grid gap-6 lg:grid-cols-2"><MetricsBarChart title="Cambio de peso" unit="gramos" points={growthPoints('weightGrams', 1)} valueFormatter={(value) => `${Math.round(value)} g`} /><MetricsBarChart title="Cambio de estatura" unit="centímetros" points={growthPoints('lengthMm', 10)} valueFormatter={(value) => `${value.toFixed(1)} cm`} /></CardContent></Card>

  if (!activeFamily) return <p className="text-muted-foreground">Selecciona una familia primero.</p>
  if (loading) return <div className="mx-auto max-w-4xl space-y-6"><div><p className="text-muted-foreground text-sm">Últimos siete días</p><h1 className="text-3xl font-semibold tracking-tight">Métricas y gráficas</h1></div><LoadingState label="Cargando estadísticas…" /></div>

  return <div className="mx-auto max-w-4xl space-y-6"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-muted-foreground text-sm">Últimos siete días</p><h1 className="text-3xl font-semibold tracking-tight">Métricas y gráficas</h1></div><label className="grid gap-1 text-sm font-medium">Niño<select value={childId} onChange={(event) => setChildId(event.target.value)} className="h-10 rounded-xl border bg-background px-3"><option value="all">Todos los niños</option>{children.map((child) => <option key={child.id} value={child.id}>{child.name}</option>)}</select></label></div><Card className="border-primary/20 bg-primary/5"><CardContent className="flex gap-3 p-4 text-sm"><Info className="text-primary mt-0.5 size-4 shrink-0" /><p>Un día sin registros se muestra como <strong>sin datos</strong>; no se interpreta como cero ni como una recomendación de cuidado.</p></CardContent></Card><div className="grid gap-4 md:grid-cols-2"><Card className="md:col-span-2"><CardHeader><CardTitle className="flex items-center gap-2 text-base"><BarChart3 className="size-4" />Alimentaciones</CardTitle><CardDescription>Cada barra muestra el total diario dividido por tipo de alimentación.</CardDescription></CardHeader><CardContent><MetricsStackedBarChart title="Tomas y comidas por día" series={[{ label: 'Lactancia materna', colorClass: 'bg-rose-500', points: points(['breastfeeding_session']) }, { label: 'Biberones', colorClass: 'bg-sky-500', points: points(['bottle_feeding']) }, { label: 'Comidas complementarias', colorClass: 'bg-amber-500', points: points(['complementary_feeding']) }]} /></CardContent></Card>{diaperStatistics}{sleepStatistics}{growthStatistics}</div></div>
}
