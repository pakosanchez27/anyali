import { useEffect, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Gamepad2, Plus } from 'lucide-react'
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

export function ActivitiesPage() {
  const { activeFamily } = useFamily()
  const [children, setChildren] = useState<Child[]>([])
  const [childId, setChildId] = useState('')
  const [title, setTitle] = useState('')
  const [minutes, setMinutes] = useState('')
  const [note, setNote] = useState('')
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const records = useLiveQuery(async () => !activeFamily || !childId ? [] : db.records.where('[familyId+childId]').equals([activeFamily.id, childId]).filter((record) => record.entityType === 'activity_log' && !record.deletedAt).toArray(), [activeFamily?.id, childId], [])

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

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!childId || !title.trim()) return
    await saveLocally({ id: uuidv7(), familyId: activeFamily.id, childId, entityType: 'activity_log', payload: { title: title.trim(), minutes: minutes ? Number(minutes) : null, note: note.trim() || null, occurredAt: new Date().toISOString() } })
    setTitle(''); setMinutes(''); setNote(''); setFormOpen(false)
    toast.success('Actividad guardada')
    void syncFamily(activeFamily.id)
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <p className="text-muted-foreground text-sm">Juego sin metas</p>
        <h1 className="text-3xl font-semibold">Actividades y estimulación</h1>
      </div>
      <Card className="border-primary/20 bg-primary/5"><CardContent className="p-4 text-sm">Las sugerencias son opcionales: no hay rachas, objetivos ni comparaciones.</CardContent></Card>

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setFormOpen(true)} disabled={!childId}><Plus />Registrar actividad</Button>
      </div>

      <FormDialog open={formOpen} onOpenChange={setFormOpen} title="Registrar actividad" description="Sin metas ni comparaciones: solo el momento compartido.">
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => void save(event)}>
          <label className="grid gap-1 text-sm sm:col-span-2">Niño
            <select value={childId} onChange={(event) => setChildId(event.target.value)} className="h-10 rounded-xl border bg-background px-3">
              {children.map((child) => <option key={child.id} value={child.id}>{child.name}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">Actividad<Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ej. lectura juntos" required /></label>
          <label className="grid gap-1 text-sm">Duración (min, opcional)<Input type="number" min="1" value={minutes} onChange={(event) => setMinutes(event.target.value)} /></label>
          <label className="grid gap-1 text-sm sm:col-span-2">Nota (opcional)<Input value={note} onChange={(event) => setNote(event.target.value)} /></label>
          <Button className="sm:w-fit" type="submit"><Gamepad2 />Guardar actividad</Button>
        </form>
      </FormDialog>

      {loading ? <LoadingState label="Cargando actividades…" /> : (
        <section>
          <h2 className="mb-3 font-semibold">Historial semanal</h2>
          <div className="space-y-2">
            {records.sort((a, b) => Date.parse(String(b.payload.occurredAt)) - Date.parse(String(a.payload.occurredAt))).map((record) => (
              <Card key={record.id}>
                <CardContent className="py-3">
                  <p className="font-semibold">{String(record.payload.title)}</p>
                  <p className="text-muted-foreground text-sm">{record.payload.minutes ? `${String(record.payload.minutes)} min · ` : ''}{formatDateTime(String(record.payload.occurredAt))}</p>
                </CardContent>
              </Card>
            ))}
            {records.length === 0 ? <p className="text-muted-foreground text-sm">Aún no hay actividades registradas.</p> : null}
          </div>
        </section>
      )}
    </div>
  )
}
