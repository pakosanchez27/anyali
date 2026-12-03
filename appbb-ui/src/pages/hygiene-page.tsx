import { useEffect, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Bath, Plus, Toilet } from 'lucide-react'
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

export function HygienePage() {
  const { activeFamily } = useFamily()
  const [children, setChildren] = useState<Child[]>([])
  const [childId, setChildId] = useState('')
  const [kind, setKind] = useState('Baño')
  const [routine, setRoutine] = useState('')
  const [toilet, setToilet] = useState<'success' | 'accident' | 'attempt'>('attempt')
  const [loading, setLoading] = useState(true)
  const [hygieneOpen, setHygieneOpen] = useState(false)
  const [toiletOpen, setToiletOpen] = useState(false)
  const records = useLiveQuery(async () => !activeFamily || !childId ? [] : db.records.where('[familyId+childId]').equals([activeFamily.id, childId]).filter((record) => (record.entityType === 'hygiene_record' || record.entityType === 'toilet_attempt') && !record.deletedAt).toArray(), [activeFamily?.id, childId], [])

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!activeFamily) { setLoading(false); return }
      setLoading(true)
      const { data } = await api.listChildren(activeFamily.id)
      if (cancelled) return
      const items = data.filter((child) => !child.archivedAt)
      setChildren(items)
      setChildId((current) => items.some((child) => child.id === current) ? current : items[0]?.id ?? '')
      setLoading(false)
    }
    void load()
    return () => { cancelled = true }
  }, [activeFamily])

  if (!activeFamily) return <p className="text-muted-foreground">Selecciona una familia primero.</p>

  const save = async (event: FormEvent, type: 'hygiene_record' | 'toilet_attempt') => {
    event.preventDefault()
    if (!childId) return
    await saveLocally({ id: uuidv7(), familyId: activeFamily.id, childId, entityType: type, payload: type === 'hygiene_record' ? { kind, routine: routine.trim() || null, occurredAt: new Date().toISOString() } : { result: toilet, occurredAt: new Date().toISOString() } })
    if (type === 'hygiene_record') { setRoutine(''); setHygieneOpen(false) } else { setToiletOpen(false) }
    toast.success('Registro guardado')
    void syncFamily(activeFamily.id)
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="text-muted-foreground text-sm">Cuidados cotidianos</p>
        <h1 className="text-3xl font-semibold">Higiene y rutinas</h1>
      </div>
      <Card className="border-primary/20 bg-primary/5"><CardContent className="p-4 text-sm">Cada familia decide sus rutinas. No se proponen edades objetivo para el control de esfínteres.</CardContent></Card>

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setHygieneOpen(true)} disabled={!childId}><Bath />Registrar higiene</Button>
        <Button variant="outline" onClick={() => setToiletOpen(true)} disabled={!childId}><Toilet />Registrar sanitario</Button>
      </div>

      <FormDialog open={hygieneOpen} onOpenChange={setHygieneOpen} title="Registrar higiene" description="Baño, higiene bucal u otra rutina cotidiana.">
        <form className="grid gap-3" onSubmit={(event) => void save(event, 'hygiene_record')}>
          <label className="grid gap-1 text-sm">Niño
            <select value={childId} onChange={(event) => setChildId(event.target.value)} className="h-10 rounded-xl border bg-background px-3">
              {children.map((child) => <option key={child.id} value={child.id}>{child.name}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">Rutina
            <select value={kind} onChange={(event) => setKind(event.target.value)} className="h-10 rounded-xl border bg-background px-3">
              <option>Baño</option>
              <option>Higiene bucal</option>
              <option>Cuidado de recién nacido</option>
              <option>Otra rutina</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm">Nota (opcional)<Input value={routine} onChange={(event) => setRoutine(event.target.value)} /></label>
          <Button type="submit"><Plus />Guardar</Button>
        </form>
      </FormDialog>

      <FormDialog open={toiletOpen} onOpenChange={setToiletOpen} title="Uso del sanitario" description="Registra el intento sin presionar ni cambiar el proceso del niño.">
        <form className="grid gap-3" onSubmit={(event) => void save(event, 'toilet_attempt')}>
          <label className="grid gap-1 text-sm">Niño
            <select value={childId} onChange={(event) => setChildId(event.target.value)} className="h-10 rounded-xl border bg-background px-3">
              {children.map((child) => <option key={child.id} value={child.id}>{child.name}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">Resultado
            <select value={toilet} onChange={(event) => setToilet(event.target.value as typeof toilet)} className="h-10 rounded-xl border bg-background px-3">
              <option value="attempt">Intento</option>
              <option value="success">Uso logrado</option>
              <option value="accident">Accidente</option>
            </select>
          </label>
          <Button type="submit" variant="outline"><Toilet />Registrar sin cambiar el proceso</Button>
        </form>
      </FormDialog>

      {loading ? <LoadingState label="Cargando registros de higiene…" /> : (
        <section>
          <h2 className="mb-3 font-semibold">Historial</h2>
          <div className="space-y-2">
            {records.sort((a, b) => Date.parse(String(b.payload.occurredAt)) - Date.parse(String(a.payload.occurredAt))).map((record) => (
              <Card key={record.id}>
                <CardContent className="py-3">
                  <p className="font-medium">{record.entityType === 'hygiene_record' ? String(record.payload.kind) : record.payload.result === 'accident' ? 'Accidente' : record.payload.result === 'success' ? 'Uso logrado' : 'Intento de sanitario'}</p>
                  <p className="text-muted-foreground text-xs">{formatDateTime(String(record.payload.occurredAt))}</p>
                </CardContent>
              </Card>
            ))}
            {records.length === 0 ? <p className="text-muted-foreground text-sm">Aún no hay registros de higiene.</p> : null}
          </div>
        </section>
      )}
    </div>
  )
}
