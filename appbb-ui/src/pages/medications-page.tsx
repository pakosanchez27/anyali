import { useEffect, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ClipboardCheck, Plus } from 'lucide-react'
import { toast } from 'sonner'

import { api } from '@/api/client'
import type { Child } from '@/api/schema'
import { LoadingState } from '@/components/feedback-states'
import { FormDialog } from '@/components/form-dialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useFamily } from '@/family/family-provider'
import { formatDateTime } from '@/lib/dates'
import { db } from '@/offline/db'
import { saveLocally, syncFamily } from '@/offline/sync'
import { uuidv7 } from '@/offline/uuid'

export function MedicationsPage() {
  const { activeFamily } = useFamily(); const [children, setChildren] = useState<Child[]>([]); const [childId, setChildId] = useState(''); const [name, setName] = useState(''); const [concentration, setConcentration] = useState(''); const [dose, setDose] = useState(''); const [route, setRoute] = useState('Oral'); const [frequency, setFrequency] = useState('Cada 8 horas'); const [endsOn, setEndsOn] = useState('')
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const records = useLiveQuery(async () => !activeFamily || !childId ? [] : db.records.where('[familyId+childId]').equals([activeFamily.id, childId]).filter((record) => (record.entityType === 'medication_treatment' || record.entityType === 'medication_administration') && !record.deletedAt).toArray(), [activeFamily?.id, childId], [])

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!activeFamily) { setLoading(false); return }
      setLoading(true)
      const { data } = await api.listChildren(activeFamily.id)
      if (cancelled) return
      const available = data.filter((child) => !child.archivedAt)
      setChildren(available)
      setChildId((value) => available.some((child) => child.id === value) ? value : available[0]?.id ?? '')
      setLoading(false)
    }
    void load()
    return () => { cancelled = true }
  }, [activeFamily])

  if (!activeFamily) return <p className="text-muted-foreground">Selecciona una familia primero.</p>
  const treatments = records.filter((record) => record.entityType === 'medication_treatment'); const administrations = records.filter((record) => record.entityType === 'medication_administration').sort((a, b) => Date.parse(String(b.payload.occurredAt)) - Date.parse(String(a.payload.occurredAt)))
  const create = async (event: FormEvent) => { event.preventDefault(); if (!childId || !name.trim() || !dose.trim()) return; await saveLocally({ id: uuidv7(), familyId: activeFamily.id, childId, entityType: 'medication_treatment', payload: { name: name.trim(), concentration: concentration.trim() || null, dose: dose.trim(), route, frequency, endsOn: endsOn || null, status: 'active', createdAt: new Date().toISOString() } }); setName(''); setConcentration(''); setDose(''); setEndsOn(''); setFormOpen(false); toast.success('Tratamiento guardado'); void syncFamily(activeFamily.id) }
  const register = async (treatmentId: string, status: 'given' | 'missed') => { await saveLocally({ id: uuidv7(), familyId: activeFamily.id, childId, entityType: 'medication_administration', payload: { treatmentId, status, occurredAt: new Date().toISOString() } }); toast.success(status === 'given' ? 'Administración registrada' : 'Omisión registrada'); void syncFamily(activeFamily.id) }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-muted-foreground text-sm">Registro trazable</p>
          <h1 className="text-3xl font-semibold">Medicamentos y tratamientos</h1>
        </div>
        <label className="grid gap-1 text-sm font-medium">
          Niño
          <select value={childId} onChange={(event) => setChildId(event.target.value)} className="h-10 rounded-xl border bg-background px-3">
            {children.map((child) => <option key={child.id} value={child.id}>{child.name}</option>)}
          </select>
        </label>
      </div>

      <Card className="border-primary/20 bg-primary/5"><CardContent className="p-4 text-sm">Registra únicamente la pauta indicada por un profesional. La app no calcula dosis ni recomienda tratamientos.</CardContent></Card>

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setFormOpen(true)} disabled={!childId}><Plus />Nueva pauta</Button>
      </div>

      <FormDialog open={formOpen} onOpenChange={setFormOpen} title="Nueva pauta" description="La dosis se conserva tal como fue indicada.">
        <form onSubmit={(event) => void create(event)} className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">Medicamento<Input value={name} onChange={(event) => setName(event.target.value)} required /></label>
          <label className="grid gap-1 text-sm">Concentración<Input value={concentration} onChange={(event) => setConcentration(event.target.value)} placeholder="Ej. 100 mg/5 ml" /></label>
          <label className="grid gap-1 text-sm">Dosis indicada<Input value={dose} onChange={(event) => setDose(event.target.value)} required /></label>
          <label className="grid gap-1 text-sm">Vía<Input value={route} onChange={(event) => setRoute(event.target.value)} required /></label>
          <label className="grid gap-1 text-sm">Frecuencia<Input value={frequency} onChange={(event) => setFrequency(event.target.value)} required /></label>
          <label className="grid gap-1 text-sm">Fin opcional<Input type="date" value={endsOn} onChange={(event) => setEndsOn(event.target.value)} /></label>
          <Button className="sm:w-fit" type="submit">Guardar pauta</Button>
        </form>
      </FormDialog>

      {loading ? <LoadingState label="Cargando tratamientos…" /> : (
        <>
          <section>
            <h2 className="mb-3 font-semibold">Tratamientos activos</h2>
            <div className="space-y-2">
              {treatments.map((treatment) => (
                <Card key={treatment.id}>
                  <CardContent className="py-3">
                    <p className="font-semibold">{String(treatment.payload.name)} · {String(treatment.payload.dose)}</p>
                    <p className="text-muted-foreground text-sm">{String(treatment.payload.route)} · {String(treatment.payload.frequency)}</p>
                    <div className="mt-3 flex gap-2">
                      <Button size="sm" onClick={() => void register(treatment.id, 'given')}><ClipboardCheck />Administrado ahora</Button>
                      <Button size="sm" variant="outline" onClick={() => void register(treatment.id, 'missed')}>Registrar omisión</Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
              {treatments.length === 0 ? <p className="text-muted-foreground text-sm">No hay tratamientos activos.</p> : null}
            </div>
          </section>
          <section>
            <h2 className="mb-3 font-semibold">Historial inmutable</h2>
            {administrations.map((entry) => <p key={entry.id} className="border-b py-2 text-sm">{entry.payload.status === 'given' ? 'Administrado' : 'Omitido'} · {formatDateTime(String(entry.payload.occurredAt))}</p>)}
          </section>
        </>
      )}
    </div>
  )
}
