import { useEffect, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, Sparkles } from 'lucide-react'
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

const catalog = [['motor', 'Se sostuvo de pie'], ['lenguaje', 'Dijo una palabra nueva'], ['social', 'Jugó con otra persona'], ['cognitivo', 'Resolvió un juego sencillo']] as const

export function DevelopmentPage() {
  const { activeFamily } = useFamily()
  const [children, setChildren] = useState<Child[]>([])
  const [childId, setChildId] = useState('')
  const [milestone, setMilestone] = useState('')
  const [area, setArea] = useState('motor')
  const [note, setNote] = useState('')
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const records = useLiveQuery(async () => !activeFamily || !childId ? [] : db.records.where('[familyId+childId]').equals([activeFamily.id, childId]).filter((record) => record.entityType === 'development_milestone' && !record.deletedAt).toArray(), [activeFamily?.id, childId], [])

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
    if (!childId || !milestone.trim()) return
    await saveLocally({ id: uuidv7(), familyId: activeFamily.id, childId, entityType: 'development_milestone', payload: { milestone: milestone.trim(), area, note: note.trim() || null, observedAt: new Date().toISOString(), catalogVersion: 'local-1' } })
    setMilestone(''); setNote(''); setFormOpen(false)
    toast.success('Hito guardado')
    void syncFamily(activeFamily.id)
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <p className="text-muted-foreground text-sm">Observaciones por etapa</p>
        <h1 className="text-3xl font-semibold">Desarrollo e hitos</h1>
      </div>
      <Card className="border-primary/20 bg-primary/5"><CardContent className="p-4 text-sm">La ausencia de un registro no implica retraso. Cada niño se desarrolla a su propio ritmo.</CardContent></Card>

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setFormOpen(true)} disabled={!childId}><Plus />Registrar hito</Button>
      </div>

      <FormDialog open={formOpen} onOpenChange={setFormOpen} title="Registrar hito observado" description="Contenido de referencia local, sin clasificar hitos como tardíos.">
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => void save(event)}>
          <label className="grid gap-1 text-sm">Niño
            <select value={childId} onChange={(event) => setChildId(event.target.value)} className="h-10 rounded-xl border bg-background px-3">
              {children.map((child) => <option key={child.id} value={child.id}>{child.name}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">Área
            <select value={area} onChange={(event) => setArea(event.target.value)} className="h-10 rounded-xl border bg-background px-3">
              {catalog.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm sm:col-span-2">Hito<Input list="milestones" value={milestone} onChange={(event) => setMilestone(event.target.value)} required /></label>
          <datalist id="milestones">{catalog.map(([, label]) => <option key={label} value={label} />)}</datalist>
          <label className="grid gap-1 text-sm sm:col-span-2">Observación<Input value={note} onChange={(event) => setNote(event.target.value)} /></label>
          <Button className="sm:w-fit" type="submit"><Sparkles />Guardar hito</Button>
        </form>
      </FormDialog>

      {loading ? <LoadingState label="Cargando hitos…" /> : (
        <section>
          <h2 className="mb-3 font-semibold">Línea de tiempo</h2>
          <div className="space-y-2">
            {records.sort((a, b) => Date.parse(String(b.payload.observedAt)) - Date.parse(String(a.payload.observedAt))).map((record) => (
              <Card key={record.id}>
                <CardContent className="py-3">
                  <p className="font-semibold">{String(record.payload.milestone)}</p>
                  <p className="text-muted-foreground text-sm capitalize">{String(record.payload.area)} · {formatDateTime(String(record.payload.observedAt))}</p>
                  {record.payload.note ? <p className="mt-1 text-sm">{String(record.payload.note)}</p> : null}
                </CardContent>
              </Card>
            ))}
            {records.length === 0 ? <p className="text-muted-foreground text-sm">Aún no hay hitos registrados.</p> : null}
          </div>
        </section>
      )}
    </div>
  )
}
