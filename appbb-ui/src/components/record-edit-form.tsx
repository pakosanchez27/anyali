import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'

import type { SyncOperation } from '@/api/schema'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { syncFamily, updateLocally } from '@/offline/sync'

type EditableType = Extract<SyncOperation['entityType'], 'breastfeeding_session' | 'bottle_feeding' | 'diaper_change' | 'complementary_feeding' | 'health_entry' | 'sleep_session' | 'growth_measurement'>
type EditableRecord = { id: string; childId: string; type: EditableType; payload: Record<string, unknown> }

const toLocalDateTime = (value: unknown) => {
  const date = new Date(String(value))
  if (Number.isNaN(date.getTime())) return ''
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 16)
}

function rescaleSegments(payload: Record<string, unknown>, startedAt: string, endedAt: string) {
  const oldSegments = Array.isArray(payload.segments) ? payload.segments.filter((segment): segment is { id?: string; side: 'left' | 'right'; startedAt: string; endedAt: string } => typeof segment === 'object' && segment !== null && ((segment as { side?: unknown }).side === 'left' || (segment as { side?: unknown }).side === 'right')) : []
  const started = Date.parse(startedAt)
  const ended = Date.parse(endedAt)
  const total = Math.max(1, ended - started)
  const oldTotal = oldSegments.reduce((sum, segment) => sum + Math.max(1, Date.parse(segment.endedAt) - Date.parse(segment.startedAt)), 0)
  let cursor = started

  return (oldSegments.length ? oldSegments : [{ side: 'left' as const }]).map((segment, index, segments) => {
    const oldDuration = 'startedAt' in segment ? Math.max(1, Date.parse(segment.endedAt) - Date.parse(segment.startedAt)) : oldTotal
    const next = index === segments.length - 1 ? ended : cursor + Math.round(total * oldDuration / oldTotal)
    const result = { id: 'id' in segment && segment.id ? segment.id : crypto.randomUUID(), side: segment.side, startedAt: new Date(cursor).toISOString(), endedAt: new Date(next).toISOString() }
    cursor = next
    return result
  })
}

export function RecordEditForm({ record, familyId, onCancel, onSaved }: { record: EditableRecord; familyId: string; onCancel: () => void; onSaved: () => void }) {
  const [payload, setPayload] = useState<Record<string, unknown>>(record.payload)
  const [saving, setSaving] = useState(false)
  const set = (key: string, value: unknown) => setPayload((current) => ({ ...current, [key]: value }))
  const timeKey = record.type === 'growth_measurement' ? 'measuredAt' : record.type === 'bottle_feeding' || record.type === 'diaper_change' || record.type === 'complementary_feeding' || record.type === 'health_entry' ? 'occurredAt' : 'startedAt'

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const nextPayload = { ...payload }
    if (record.type === 'breastfeeding_session' || record.type === 'sleep_session') {
      const startedAt = new Date(String(nextPayload.startedAt)).toISOString()
      const endedAt = new Date(String(nextPayload.endedAt)).toISOString()
      if (Date.parse(endedAt) <= Date.parse(startedAt)) { toast.error('La hora de fin debe ser posterior al inicio.'); return }
      nextPayload.startedAt = startedAt
      nextPayload.endedAt = endedAt
      if (record.type === 'breastfeeding_session') nextPayload.segments = rescaleSegments(payload, startedAt, endedAt)
    } else {
      nextPayload[timeKey] = new Date(String(nextPayload[timeKey])).toISOString()
    }
    setSaving(true)
    try {
      await updateLocally({ id: record.id, familyId, childId: record.childId, entityType: record.type, payload: nextPayload })
      void syncFamily(familyId)
      toast.success('Registro actualizado')
      onSaved()
    } finally {
      setSaving(false)
    }
  }

  const dateInput = <label className="grid gap-1 text-sm">Fecha y hora<Input type="datetime-local" value={toLocalDateTime(payload[timeKey])} onChange={(event) => set(timeKey, event.target.value)} required /></label>

  return <Card className="border-primary/30"><CardHeader><CardTitle className="text-base">Editar registro</CardTitle><CardDescription>Los cambios se sincronizarán con los demás dispositivos.</CardDescription></CardHeader><CardContent><form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => void save(event)}>{record.type === 'breastfeeding_session' || record.type === 'sleep_session' ? <><label className="grid gap-1 text-sm">Inicio<Input type="datetime-local" value={toLocalDateTime(payload.startedAt)} onChange={(event) => set('startedAt', event.target.value)} required /></label><label className="grid gap-1 text-sm">Fin<Input type="datetime-local" value={toLocalDateTime(payload.endedAt)} onChange={(event) => set('endedAt', event.target.value)} required /></label>{record.type === 'sleep_session' ? <label className="grid gap-1 text-sm">Lugar<select value={String(payload.location ?? 'crib')} onChange={(event) => set('location', event.target.value)} className="h-10 rounded-xl border bg-background px-3"><option value="crib">Cuna</option><option value="bed">Cama</option><option value="stroller">Carriola</option><option value="arms">Brazos</option><option value="other">Otro</option></select></label> : <p className="text-muted-foreground self-end text-xs">Se conservan los pechos y segmentos de la toma.</p>}</> : <>{dateInput}{record.type === 'bottle_feeding' ? <><label className="grid gap-1 text-sm">Tipo<select value={String(payload.type)} onChange={(event) => set('type', event.target.value)} className="h-10 rounded-xl border bg-background px-3"><option value="formula">Fórmula</option><option value="expressed">Leche extraída</option></select></label><label className="grid gap-1 text-sm">Ofrecido (ml)<Input type="number" min="1" value={String(payload.offeredMl ?? '')} onChange={(event) => set('offeredMl', Number(event.target.value))} required /></label><label className="grid gap-1 text-sm">Consumido (ml)<Input type="number" min="0" value={String(payload.consumedMl ?? '')} onChange={(event) => set('consumedMl', Number(event.target.value))} required /></label></> : record.type === 'diaper_change' ? <label className="grid gap-1 text-sm">Tipo<select value={String(payload.type)} onChange={(event) => set('type', event.target.value)} className="h-10 rounded-xl border bg-background px-3"><option value="wet">Pipí</option><option value="soiled">Popó</option><option value="mixed">Mixto</option></select></label> : record.type === 'complementary_feeding' ? <><label className="grid gap-1 text-sm">Momento<select value={String(payload.mealType)} onChange={(event) => set('mealType', event.target.value)} className="h-10 rounded-xl border bg-background px-3"><option value="meal">Comida</option><option value="snack">Colación</option><option value="drink">Bebida</option></select></label><label className="grid gap-1 text-sm">Alimento<Input value={String(payload.foodName ?? '')} onChange={(event) => set('foodName', event.target.value)} required /></label></> : record.type === 'growth_measurement' ? <><label className="grid gap-1 text-sm">Peso (g)<Input type="number" min="1" value={String(payload.weightGrams ?? '')} onChange={(event) => set('weightGrams', Number(event.target.value))} required /></label><label className="grid gap-1 text-sm">Estatura (mm)<Input type="number" min="1" value={String(payload.lengthMm ?? '')} onChange={(event) => set('lengthMm', Number(event.target.value))} /></label></> : <><label className="grid gap-1 text-sm sm:col-span-2">Episodio<Input value={String(payload.episodeTitle ?? '')} onChange={(event) => set('episodeTitle', event.target.value)} required /></label><label className="grid gap-1 text-sm">Temperatura (°C)<Input type="number" step="0.1" value={payload.temperatureCelsius === null ? '' : String(payload.temperatureCelsius ?? '')} onChange={(event) => set('temperatureCelsius', event.target.value === '' ? null : Number(event.target.value))} /></label></>}</>}<div className="flex gap-2 sm:col-span-2"><Button type="submit" disabled={saving}>{saving ? 'Guardando…' : 'Guardar cambios'}</Button><Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button></div></form></CardContent></Card>
}
