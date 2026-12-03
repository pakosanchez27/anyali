import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Activity, Plus, Ruler } from 'lucide-react'
import { toast } from 'sonner'

import { api } from '@/api/client'
import type { Child, GrowthMeasurement } from '@/api/schema'
import { LoadingState } from '@/components/feedback-states'
import { FormDialog } from '@/components/form-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useFamily } from '@/family/family-provider'
import { formatDateTime } from '@/lib/dates'
import { db } from '@/offline/db'
import { mergeById } from '@/offline/merge'
import { saveLocally, syncFamily } from '@/offline/sync'
import { uuidv7 } from '@/offline/uuid'

const localDateTime = () => {
  const date = new Date()
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 16)
}
const kilograms = (grams: number, unit: 'kg' | 'lb') => unit === 'kg' ? `${(grams / 1000).toFixed(2)} kg` : `${(grams / 453.59237).toFixed(2)} lb`
const centimeters = (millimeters: number | null, unit: 'cm' | 'in') => millimeters === null ? '—' : unit === 'cm' ? `${(millimeters / 10).toFixed(1)} cm` : `${(millimeters / 25.4).toFixed(1)} in`

export function GrowthPage() {
  const { activeFamily } = useFamily()
  const [children, setChildren] = useState<Child[]>([])
  const [childId, setChildId] = useState('')
  const [weight, setWeight] = useState('')
  const [length, setLength] = useState('')
  const [head, setHead] = useState('')
  const [measuredAt, setMeasuredAt] = useState(localDateTime)
  const [note, setNote] = useState('')
  const [serverMeasurements, setServerMeasurements] = useState<GrowthMeasurement[]>([])
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)

  const localMeasurements = useLiveQuery(async () => {
    if (!activeFamily || !childId) return []
    return db.records.where('[familyId+childId]').equals([activeFamily.id, childId]).filter((record) => record.entityType === 'growth_measurement' && !record.deletedAt).toArray()
  }, [activeFamily?.id, childId], [])

  useEffect(() => {
    let cancelled = false
    async function loadChildren() {
      if (!activeFamily) { setLoading(false); return }
      setLoading(true)
      const { data } = await api.listChildren(activeFamily.id)
      const available = data.filter((child) => !child.archivedAt && child.activeModules.includes('growth'))
      if (!cancelled) {
        setChildren(available)
        setChildId((current) => available.some((child) => child.id === current) ? current : available[0]?.id ?? '')
        if (available.length === 0) setLoading(false)
      }
    }
    void loadChildren()
    return () => { cancelled = true }
  }, [activeFamily])

  useEffect(() => {
    let cancelled = false
    async function loadMeasurements() {
      if (!childId) return
      setLoading(true)
      const { data } = await api.listGrowthMeasurements(childId)
      if (!cancelled) {
        setServerMeasurements(data)
        setLoading(false)
      }
    }
    void loadMeasurements()
    return () => { cancelled = true }
  }, [childId])

  const measurements = useMemo(() => mergeById(
    serverMeasurements,
    localMeasurements.map((record) => ({ id: record.id, weightGrams: Number(record.payload.weightGrams), lengthMm: record.payload.lengthMm === null ? null : Number(record.payload.lengthMm), headCircumferenceMm: record.payload.headCircumferenceMm === null ? null : Number(record.payload.headCircumferenceMm), measuredAt: String(record.payload.measuredAt), syncState: record.syncState })),
  ).sort((a, b) => Date.parse(b.measuredAt) - Date.parse(a.measuredAt)).slice(0, 30), [localMeasurements, serverMeasurements])

  if (!activeFamily) return <p className="text-muted-foreground">Selecciona una familia primero.</p>

  const selectedChild = children.find((child) => child.id === childId)
  const weightUnit = selectedChild?.preferences.weightUnit ?? 'kg'
  const lengthUnit = selectedChild?.preferences.lengthUnit ?? 'cm'
  const latest = measurements[0]
  const previous = measurements[1]
  const weightDelta = latest && previous ? latest.weightGrams - previous.weightGrams : null

  const saveMeasurement = async (event: FormEvent) => {
    event.preventDefault()
    if (!childId) return
    const enteredWeight = Number(weight)
    const enteredLength = length === '' ? null : Number(length)
    const enteredHead = head === '' ? null : Number(head)
    if (!Number.isFinite(enteredWeight) || enteredWeight <= 0 || (enteredLength !== null && (!Number.isFinite(enteredLength) || enteredLength <= 0)) || (enteredHead !== null && (!Number.isFinite(enteredHead) || enteredHead <= 0))) { toast.error('Introduce medidas válidas mayores que cero.'); return }
    const weightGrams = Math.round(enteredWeight * (weightUnit === 'kg' ? 1000 : 453.59237))
    const lengthMm = enteredLength === null ? null : Math.round(enteredLength * (lengthUnit === 'cm' ? 10 : 25.4))
    const headCircumferenceMm = enteredHead === null ? null : Math.round(enteredHead * (lengthUnit === 'cm' ? 10 : 25.4))
    await saveLocally({ id: uuidv7(), familyId: activeFamily.id, childId, entityType: 'growth_measurement', payload: { weightGrams, lengthMm, headCircumferenceMm, measuredAt: new Date(measuredAt).toISOString(), note: note.trim() || null } })
    setWeight(''); setLength(''); setHead(''); setNote(''); setFormOpen(false); toast.success('Medición guardada localmente')
    void syncFamily(activeFamily.id)
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-muted-foreground text-sm">Registro diario</p>
          <h1 className="text-3xl font-semibold tracking-tight">Crecimiento infantil</h1>
        </div>
        <label className="grid gap-1 text-sm font-medium">
          Niño
          <select value={childId} onChange={(event) => setChildId(event.target.value)} className="h-10 rounded-md border bg-background px-3">
            {children.map((child) => <option key={child.id} value={child.id}>{child.name}</option>)}
          </select>
        </label>
      </div>

      {loading ? <LoadingState label="Cargando medidas…" /> : !selectedChild ? (
        <Card><CardContent className="text-muted-foreground p-6 text-sm">Activa el módulo de crecimiento en un perfil infantil para registrar medidas.</CardContent></Card>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setFormOpen(true)}><Plus />Registrar medición</Button>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <Card><CardContent className="p-4"><p className="text-muted-foreground text-sm">Último peso</p><p className="mt-1 text-2xl font-semibold">{latest ? kilograms(latest.weightGrams, weightUnit) : '—'}</p>{weightDelta !== null ? <p className="text-muted-foreground mt-1 text-xs">{weightDelta >= 0 ? '+' : ''}{kilograms(Math.abs(weightDelta), weightUnit)} desde la anterior</p> : null}</CardContent></Card>
            <Card><CardContent className="p-4"><p className="text-muted-foreground text-sm">Última longitud</p><p className="mt-1 text-2xl font-semibold">{latest ? centimeters(latest.lengthMm, lengthUnit) : '—'}</p></CardContent></Card>
            <Card><CardContent className="p-4"><p className="text-muted-foreground text-sm">Perímetro cefálico</p><p className="mt-1 text-2xl font-semibold">{latest ? centimeters(latest.headCircumferenceMm, lengthUnit) : '—'}</p></CardContent></Card>
          </div>

          <FormDialog open={formOpen} onOpenChange={setFormOpen} title="Registrar medición" description={`Las unidades siguen las preferencias del perfil de ${selectedChild.name}.`}>
            <form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => void saveMeasurement(event)}>
              <label className="grid gap-1 text-sm">Peso ({weightUnit})<Input type="number" min="0.01" step="0.01" value={weight} onChange={(event) => setWeight(event.target.value)} required /></label>
              <label className="grid gap-1 text-sm">Longitud ({lengthUnit}, opcional)<Input type="number" min="0.1" step="0.1" value={length} onChange={(event) => setLength(event.target.value)} /></label>
              <label className="grid gap-1 text-sm">Perímetro cefálico ({lengthUnit}, opcional)<Input type="number" min="0.1" step="0.1" value={head} onChange={(event) => setHead(event.target.value)} /></label>
              <label className="grid gap-1 text-sm">Fecha y hora<Input type="datetime-local" value={measuredAt} onChange={(event) => setMeasuredAt(event.target.value)} required /></label>
              <label className="grid gap-1 text-sm sm:col-span-2">Nota (opcional)<Input maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} /></label>
              <Button className="sm:w-fit" type="submit"><Activity />Guardar medición</Button>
            </form>
          </FormDialog>

          <section>
            <h2 className="mb-3 flex items-center gap-2 text-base font-semibold"><Ruler className="size-4" />Historial de mediciones</h2>
            <div className="space-y-2">
              {measurements.map((measurement) => (
                <Card key={measurement.id}>
                  <CardContent className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="font-medium">{kilograms(measurement.weightGrams, weightUnit)} · {centimeters(measurement.lengthMm, lengthUnit)} · PC {centimeters(measurement.headCircumferenceMm, lengthUnit)}</p>
                      <p className="text-muted-foreground text-xs">{formatDateTime(measurement.measuredAt)}</p>
                    </div>
                    <Badge variant={measurement.syncState === 'synced' ? 'secondary' : measurement.syncState === 'conflict' ? 'destructive' : 'outline'}>{measurement.syncState === 'synced' ? 'Sincronizado' : measurement.syncState === 'conflict' ? 'Conflicto' : 'Pendiente'}</Badge>
                  </CardContent>
                </Card>
              ))}
              {measurements.length === 0 ? <p className="text-muted-foreground text-sm">Todavía no hay mediciones registradas.</p> : null}
            </div>
          </section>
        </>
      )}
    </div>
  )
}
