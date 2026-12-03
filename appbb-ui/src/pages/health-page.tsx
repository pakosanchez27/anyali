import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, Thermometer } from 'lucide-react'
import { toast } from 'sonner'

import { api } from '@/api/client'
import type { Child, HealthEntry } from '@/api/schema'
import { LoadingState } from '@/components/feedback-states'
import { FormDialog } from '@/components/form-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useFamily } from '@/family/family-provider'
import { formatDateTime } from '@/lib/dates'
import { db } from '@/offline/db'
import { saveLocally, syncFamily } from '@/offline/sync'
import { uuidv7 } from '@/offline/uuid'

type Method = 'axillary' | 'rectal' | 'ear' | 'forehead'
type Symptom = 'cough' | 'congestion' | 'rash' | 'vomiting' | 'diarrhea' | 'discomfort' | 'other'
const methods: Record<Method, string> = { axillary: 'Axilar', rectal: 'Rectal', ear: 'Ótico', forehead: 'Frontal' }
const symptoms: Record<Symptom, string> = { cough: 'Tos', congestion: 'Congestión', rash: 'Sarpullido', vomiting: 'Vómito', diarrhea: 'Diarrea', discomfort: 'Malestar', other: 'Otro' }
const localDateTime = () => { const date = new Date(); date.setMinutes(date.getMinutes() - date.getTimezoneOffset()); return date.toISOString().slice(0, 16) }
type HealthItem = Pick<HealthEntry, 'id' | 'childId' | 'episodeTitle' | 'temperatureCelsius' | 'temperatureMethod' | 'symptoms' | 'note' | 'occurredAt' | 'syncState'>

export function HealthPage() {
  const { activeFamily } = useFamily()
  const [children, setChildren] = useState<Child[]>([]); const [childId, setChildId] = useState('')
  const [episodeTitle, setEpisodeTitle] = useState('Observación de salud'); const [temperature, setTemperature] = useState(''); const [method, setMethod] = useState<Method>('axillary'); const [selectedSymptoms, setSelectedSymptoms] = useState<Symptom[]>([]); const [note, setNote] = useState(''); const [occurredAt, setOccurredAt] = useState(localDateTime); const [serverEntries, setServerEntries] = useState<HealthEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const localEntries = useLiveQuery(async () => !activeFamily || !childId ? [] : db.records.where('[familyId+childId]').equals([activeFamily.id, childId]).filter((record) => record.entityType === 'health_entry' && !record.deletedAt).toArray(), [activeFamily?.id, childId], [])

  useEffect(() => {
    let cancelled = false
    async function loadChildren() {
      if (!activeFamily) { setLoading(false); return }
      setLoading(true)
      const { data } = await api.listChildren(activeFamily.id)
      if (cancelled) return
      const available = data.filter((child) => !child.archivedAt)
      setChildren(available)
      setChildId((current) => available.some((child) => child.id === current) ? current : available[0]?.id ?? '')
      if (available.length === 0) setLoading(false)
    }
    void loadChildren()
    return () => { cancelled = true }
  }, [activeFamily])

  useEffect(() => {
    let cancelled = false
    async function loadEntries() {
      if (!childId) return
      setLoading(true)
      const { data } = await api.listHealthEntries(childId)
      if (!cancelled) {
        setServerEntries(data)
        setLoading(false)
      }
    }
    void loadEntries()
    return () => { cancelled = true }
  }, [childId])

  const entries = useMemo(() => { const local: HealthItem[] = localEntries.map((record) => ({ id: record.id, childId: record.childId ?? '', episodeTitle: String(record.payload.episodeTitle), temperatureCelsius: record.payload.temperatureCelsius as number | null, temperatureMethod: record.payload.temperatureMethod as Method | null, symptoms: (record.payload.symptoms as Symptom[]) ?? [], note: record.payload.note as string | null, occurredAt: String(record.payload.occurredAt), syncState: record.syncState })); const all = new Map<string, HealthItem>(serverEntries.map((entry) => [entry.id, entry])); local.forEach((entry) => all.set(entry.id, entry)); return [...all.values()].sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt)) }, [localEntries, serverEntries])
  if (!activeFamily) return <p className="text-muted-foreground">Selecciona una familia primero.</p>
  const toggleSymptom = (symptom: Symptom) => setSelectedSymptoms((current) => current.includes(symptom) ? current.filter((item) => item !== symptom) : [...current, symptom])
  const save = async (event: FormEvent) => { event.preventDefault(); if (!childId || !episodeTitle.trim()) return; const value = temperature === '' ? null : Number(temperature); if (value !== null && (!Number.isFinite(value) || value < 30 || value > 45)) { toast.error('Registra una temperatura entre 30 y 45 °C.'); return } await saveLocally({ id: uuidv7(), familyId: activeFamily.id, childId, entityType: 'health_entry', payload: { episodeTitle: episodeTitle.trim(), temperatureCelsius: value, temperatureMethod: value === null ? null : method, symptoms: selectedSymptoms, note: note.trim() || null, occurredAt: new Date(occurredAt).toISOString() } }); setTemperature(''); setSelectedSymptoms([]); setNote(''); setFormOpen(false); toast.success('Observación guardada localmente'); void syncFamily(activeFamily.id) }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-muted-foreground text-sm">Registro de observaciones</p>
          <h1 className="text-3xl font-semibold tracking-tight">Salud y síntomas</h1>
        </div>
        <label className="grid gap-1 text-sm font-medium">
          Niño
          <select value={childId} onChange={(event) => setChildId(event.target.value)} className="h-10 rounded-xl border bg-background px-3">
            {children.map((child) => <option key={child.id} value={child.id}>{child.name}</option>)}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setFormOpen(true)} disabled={!childId}><Plus />Nueva observación</Button>
      </div>

      <FormDialog open={formOpen} onOpenChange={setFormOpen} title="Nueva observación" description="Registra hechos observables. Esta pantalla no ofrece diagnósticos ni recomendaciones médicas.">
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => void save(event)}>
          <label className="grid gap-1 text-sm sm:col-span-2">Episodio<Input value={episodeTitle} onChange={(event) => setEpisodeTitle(event.target.value)} maxLength={160} required /></label>
          <label className="grid gap-1 text-sm">Fecha y hora<Input type="datetime-local" value={occurredAt} onChange={(event) => setOccurredAt(event.target.value)} required /></label>
          <label className="grid gap-1 text-sm">Temperatura (°C, opcional)<Input type="number" min="30" max="45" step="0.1" value={temperature} onChange={(event) => setTemperature(event.target.value)} /></label>
          {temperature !== '' ? (
            <label className="grid gap-1 text-sm">Método
              <select value={method} onChange={(event) => setMethod(event.target.value as Method)} className="h-10 rounded-xl border bg-background px-3">
                {Object.entries(methods).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
          ) : <div />}
          <fieldset className="grid gap-2 sm:col-span-2">
            <legend className="text-sm">Síntomas observados</legend>
            <div className="flex flex-wrap gap-2">
              {Object.entries(symptoms).map(([value, label]) => <Button key={value} type="button" size="sm" variant={selectedSymptoms.includes(value as Symptom) ? 'default' : 'outline'} onClick={() => toggleSymptom(value as Symptom)}>{label}</Button>)}
            </div>
          </fieldset>
          <label className="grid gap-1 text-sm sm:col-span-2">Observaciones<Input value={note} onChange={(event) => setNote(event.target.value)} maxLength={2000} /></label>
          <Button className="sm:w-fit" type="submit"><Thermometer />Guardar observación</Button>
        </form>
      </FormDialog>

      {loading ? <LoadingState label="Cargando observaciones…" /> : (
        <section>
          <h2 className="mb-3 text-base font-semibold">Historial por episodio</h2>
          <div className="space-y-2">
            {entries.map((entry) => (
              <Card key={entry.id}>
                <CardContent className="py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">{entry.episodeTitle}</p>
                    {entry.temperatureCelsius !== null && entry.temperatureCelsius !== undefined ? <Badge variant="secondary">{Number(entry.temperatureCelsius).toFixed(1)} °C · {entry.temperatureMethod ? methods[entry.temperatureMethod] : 'Sin método'}</Badge> : null}
                  </div>
                  {entry.symptoms.length ? <p className="text-muted-foreground mt-1 text-sm">{entry.symptoms.map((item) => symptoms[item]).join(' · ')}</p> : null}
                  {entry.note ? <p className="mt-1 text-sm">{entry.note}</p> : null}
                  <p className="text-muted-foreground mt-1 text-xs">{formatDateTime(entry.occurredAt)}</p>
                </CardContent>
              </Card>
            ))}
            {entries.length === 0 ? <p className="text-muted-foreground text-sm">Aún no hay observaciones de salud.</p> : null}
          </div>
        </section>
      )}
    </div>
  )
}
