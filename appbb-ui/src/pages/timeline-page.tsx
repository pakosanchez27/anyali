import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Apple, Droplets, Filter, HeartPulse, Milk, Moon, Pill, Scale, Syringe, Timer, Trash2 } from 'lucide-react'
import { toast } from 'sonner'

import { api } from '@/api/client'
import type { Child, TimelineEvent } from '@/api/schema'
import { LoadingState } from '@/components/feedback-states'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { RecordEditForm } from '@/components/record-edit-form'
import { Input } from '@/components/ui/input'
import { useFamily } from '@/family/family-provider'
import { formatDateTime } from '@/lib/dates'
import { db } from '@/offline/db'
import { syncFamily, voidLocally } from '@/offline/sync'

type TimelineType = 'breastfeeding_session' | 'bottle_feeding' | 'diaper_change' | 'complementary_feeding' | 'health_entry' | 'medication_treatment' | 'medication_administration' | 'vaccine_record' | 'pediatric_appointment' | 'sleep_session' | 'growth_measurement'
type DisplayEvent = { id: string; childId: string; type: TimelineType; occurredAt: string; payload: Record<string, unknown>; syncState: 'local' | 'pending' | 'synced' | 'conflict' }
type EditableTimelineType = Extract<TimelineType, 'breastfeeding_session' | 'bottle_feeding' | 'diaper_change' | 'complementary_feeding' | 'health_entry' | 'sleep_session' | 'growth_measurement'>

const editableTypes: EditableTimelineType[] = ['breastfeeding_session', 'bottle_feeding', 'diaper_change', 'complementary_feeding', 'health_entry', 'sleep_session', 'growth_measurement']

const types: { value: TimelineType; label: string }[] = [
  { value: 'breastfeeding_session', label: 'Lactancia' },
  { value: 'bottle_feeding', label: 'Biberones' },
  { value: 'diaper_change', label: 'Pañales' },
  { value: 'complementary_feeding', label: 'Alimentación' },
  { value: 'health_entry', label: 'Salud' },
  { value: 'medication_treatment', label: 'Tratamientos' },
  { value: 'medication_administration', label: 'Medicamentos' },
  { value: 'vaccine_record', label: 'Vacunas' },
  { value: 'pediatric_appointment', label: 'Citas pediátricas' },
  { value: 'sleep_session', label: 'Sueño' },
  { value: 'growth_measurement', label: 'Crecimiento' },
]

const dateKey = (value: string) => {
  const date = new Date(value)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
const duration = (seconds: unknown) => {
  const total = Number(seconds)
  return `${Math.floor(total / 3600)} h ${String(Math.floor(total % 3600 / 60)).padStart(2, '0')} min`
}

function breastfeedingDetail(payload: Record<string, unknown>): string {
  const segments = Array.isArray(payload.segments) ? payload.segments : []
  const sides = [...new Set(segments.flatMap((segment) => {
    const side = typeof segment === 'object' && segment !== null ? (segment as { side?: unknown }).side : null
    return side === 'left' || side === 'right' ? [side] : []
  }))]
  const side = sides.length === 2 ? 'pechos izquierdo y derecho' : sides[0] === 'left' ? 'pecho izquierdo' : sides[0] === 'right' ? 'pecho derecho' : 'pecho no especificado'
  return `Lactancia materna · ${side} · ${duration(payload.durationSeconds)}`
}

function eventDetail(event: DisplayEvent) {
  if (event.type === 'breastfeeding_session') return breastfeedingDetail(event.payload)
  if (event.type === 'bottle_feeding') return `${event.payload.type === 'formula' ? 'Fórmula' : 'Leche extraída'} · ${event.payload.consumedMl}/${event.payload.offeredMl} ml`
  if (event.type === 'diaper_change') return `Pañal ${event.payload.type === 'wet' ? 'mojado' : event.payload.type === 'soiled' ? 'sucio' : 'mixto'}${event.payload.stoolColor ? ` · ${String(event.payload.stoolColor)}` : ''}`
  if (event.type === 'complementary_feeding') return `${String(event.payload.foodName)} · ${event.payload.quantityKind === 'measured' ? `${String(event.payload.quantity)} ${String(event.payload.unit)}` : 'Cantidad estimada'}`
  if (event.type === 'health_entry') return `${String(event.payload.episodeTitle)}${event.payload.temperatureCelsius !== null && event.payload.temperatureCelsius !== undefined ? ` · ${String(event.payload.temperatureCelsius)} °C` : ''}`
  if (event.type === 'medication_treatment') return `${String(event.payload.name)} · ${String(event.payload.dose)}`
  if (event.type === 'medication_administration') return event.payload.status === 'given' ? 'Administración registrada' : 'Administración omitida'
  if (event.type === 'vaccine_record') return `${String(event.payload.vaccine)} · ${event.payload.status === 'applied' ? 'Aplicada' : 'Prevista'}`
  if (event.type === 'pediatric_appointment') return String(event.payload.title)
  if (event.type === 'sleep_session') return `${duration(event.payload.durationSeconds)} · ${String(event.payload.location ?? '—')}`
  const weight = Number(event.payload.weightGrams)
  const length = event.payload.lengthMm === null ? null : Number(event.payload.lengthMm)
  return `${(weight / 1000).toFixed(2)} kg${length ? ` · ${(length / 10).toFixed(1)} cm` : ''}`
}

function EventIcon({ type }: { type: TimelineType }) {
  const Icon = type === 'breastfeeding_session' ? Milk : type === 'bottle_feeding' ? Timer : type === 'diaper_change' ? Droplets : type === 'complementary_feeding' ? Apple : type === 'health_entry' ? HeartPulse : type === 'medication_treatment' || type === 'medication_administration' ? Pill : type === 'vaccine_record' ? Syringe : type === 'pediatric_appointment' ? Timer : type === 'sleep_session' ? Moon : Scale
  return <span className="bg-muted flex size-10 shrink-0 items-center justify-center rounded-full"><Icon className="size-5" aria-hidden="true" /></span>
}

export function TimelinePage() {
  const { activeFamily } = useFamily()
  const [children, setChildren] = useState<Child[]>([])
  const [serverEvents, setServerEvents] = useState<TimelineEvent[]>([])
  const [childId, setChildId] = useState('all')
  const [type, setType] = useState<'all' | TimelineType>('all')
  const [date, setDate] = useState('')
  const [editing, setEditing] = useState<DisplayEvent | null>(null)
  const [pendingDeletion, setPendingDeletion] = useState<DisplayEvent | null>(null)
  const [loading, setLoading] = useState(true)

  const localRecords = useLiveQuery(async () => {
    if (!activeFamily) return []
    return db.records.where('familyId').equals(activeFamily.id).toArray()
  }, [activeFamily?.id], [])

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!activeFamily) { setLoading(false); return }
      setLoading(true)
      const [childrenResponse, timelineResponse] = await Promise.all([api.listChildren(activeFamily.id), api.listTimeline(activeFamily.id)])
      if (!cancelled) { setChildren(childrenResponse.data.filter((child) => !child.archivedAt)); setServerEvents(timelineResponse.data); setLoading(false) }
    }
    void load()
    return () => { cancelled = true }
  }, [activeFamily])

  const events = useMemo(() => {
    const localEvents: DisplayEvent[] = localRecords.flatMap((record) => {
      if (record.deletedAt) return []
      if (record.entityType !== 'breastfeeding_session' && record.entityType !== 'bottle_feeding' && record.entityType !== 'diaper_change' && record.entityType !== 'complementary_feeding' && record.entityType !== 'health_entry' && record.entityType !== 'medication_treatment' && record.entityType !== 'medication_administration' && record.entityType !== 'vaccine_record' && record.entityType !== 'pediatric_appointment' && record.entityType !== 'sleep_session' && record.entityType !== 'growth_measurement') return []
      const occurredAt = record.entityType === 'bottle_feeding' || record.entityType === 'diaper_change' || record.entityType === 'complementary_feeding' || record.entityType === 'health_entry' || record.entityType === 'medication_administration' ? String(record.payload.occurredAt) : record.entityType === 'vaccine_record' ? String(record.payload.date) : record.entityType === 'pediatric_appointment' ? String(record.payload.at) : record.entityType === 'growth_measurement' ? String(record.payload.measuredAt) : String(record.payload.startedAt ?? record.payload.createdAt)
      return [{ id: record.id, childId: record.childId ?? '', type: record.entityType, occurredAt, payload: record.payload, syncState: record.syncState }]
    })
    const byId = new Map<string, DisplayEvent>(serverEvents.map((event) => [event.id, event]))
    for (const event of localEvents) byId.set(event.id, event)
    for (const record of localRecords) {
      if (record.deletedAt) byId.delete(record.id)
    }
    return [...byId.values()].sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
  }, [localRecords, serverEvents])
  const filteredEvents = events.filter((event) => (childId === 'all' || event.childId === childId) && (type === 'all' || event.type === type) && (!date || dateKey(event.occurredAt) === date))

  if (!activeFamily) return <p className="text-muted-foreground">Selecciona una familia primero.</p>

  const remove = async (event: DisplayEvent) => {
    await voidLocally({ id: event.id, familyId: activeFamily.id, childId: event.childId, entityType: event.type, payload: event.payload })
    setPendingDeletion(null)
    toast.success('Registro eliminado')
    void syncFamily(activeFamily.id)
  }
  const isEditable = (event: DisplayEvent): event is DisplayEvent & { type: EditableTimelineType } => editableTypes.includes(event.type as EditableTimelineType)

  return <div className="mx-auto max-w-3xl space-y-6"><div><p className="text-muted-foreground text-sm">Vista consolidada</p><h1 className="text-3xl font-semibold tracking-tight">Cronología</h1></div><Card><CardContent className="grid gap-3 p-4 sm:grid-cols-3"><label className="grid gap-1 text-sm">Niño<select value={childId} onChange={(event) => setChildId(event.target.value)} className="h-10 rounded-md border bg-background px-2"><option value="all">Todos los niños</option>{children.map((child) => <option key={child.id} value={child.id}>{child.name}</option>)}</select></label><label className="grid gap-1 text-sm">Tipo<select value={type} onChange={(event) => setType(event.target.value as 'all' | TimelineType)} className="h-10 rounded-md border bg-background px-2"><option value="all">Todos los registros</option>{types.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label><label className="grid gap-1 text-sm">Fecha<Input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label></CardContent></Card>{editing && isEditable(editing) ? <RecordEditForm record={editing} familyId={activeFamily.id} onCancel={() => setEditing(null)} onSaved={() => setEditing(null)} /> : null}<Dialog open={pendingDeletion !== null} onOpenChange={(open) => { if (!open) setPendingDeletion(null) }}><DialogContent showCloseButton={false}><DialogHeader><DialogTitle>Eliminar registro</DialogTitle><DialogDescription>{'\u00bfSeguro que deseas eliminar este registro? Esta acci\u00f3n se sincronizar\u00e1 con los dem\u00e1s dispositivos.'}</DialogDescription></DialogHeader><DialogFooter><DialogClose asChild><Button variant="outline">Cancelar</Button></DialogClose><Button variant="destructive" onClick={() => pendingDeletion && void remove(pendingDeletion)}>Eliminar</Button></DialogFooter></DialogContent></Dialog>{loading ? <LoadingState label="Cargando historial…" /> : <section><div className="mb-3 flex items-center gap-2"><Filter className="size-4" /><h2 className="text-base font-semibold">{filteredEvents.length} registros</h2></div><div className="space-y-2">{filteredEvents.map((event) => <Card key={event.id}><CardContent className="flex items-center gap-3 py-3"><EventIcon type={event.type} /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="font-medium">{types.find((item) => item.value === event.type)?.label}</p><Badge variant={event.syncState === 'synced' ? 'secondary' : 'outline'}>{event.syncState === 'synced' ? 'Sincronizado' : event.syncState === 'conflict' ? 'Conflicto' : 'Pendiente'}</Badge></div><p className="text-muted-foreground truncate text-sm">{eventDetail(event)}</p><p className="text-muted-foreground text-xs">{formatDateTime(event.occurredAt)}</p></div>{isEditable(event) ? <Button variant="outline" size="sm" onClick={() => setEditing(event)}>Editar</Button> : null}<Button variant="ghost" size="icon" className="text-destructive hover:text-destructive" aria-label="Eliminar registro" onClick={() => setPendingDeletion(event)}><Trash2 className="size-4" /></Button></CardContent></Card>)}{filteredEvents.length === 0 ? <p className="text-muted-foreground text-sm">No hay registros con estos filtros.</p> : null}</div></section>}</div>
}
