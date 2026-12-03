import { useEffect, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { BellRing, Clock3, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'

import { api } from '@/api/client'
import type { Child } from '@/api/schema'
import { LoadingState } from '@/components/feedback-states'
import { FormDialog } from '@/components/form-dialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useFamily } from '@/family/family-provider'
import { db } from '@/offline/db'
import { uuidv7 } from '@/offline/uuid'

const labels = { feeding: 'Alimentación', diaper: 'Pañal', sleep: 'Sueño', custom: 'Personalizado' }

export function RemindersPage() {
  const { activeFamily } = useFamily()
  const [children, setChildren] = useState<Child[]>([])
  const [childId, setChildId] = useState('')
  const [type, setType] = useState<keyof typeof labels>('feeding')
  const [time, setTime] = useState('08:00')
  const [title, setTitle] = useState('')
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() => typeof Notification === 'undefined' ? 'unsupported' : Notification.permission)
  const reminders = useLiveQuery(async () => activeFamily ? db.reminders.where('familyId').equals(activeFamily.id).toArray() : [], [activeFamily?.id], [])

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!activeFamily) { setLoading(false); return }
      setLoading(true)
      const { data } = await api.listChildren(activeFamily.id)
      if (cancelled) return
      const available = data.filter((child) => !child.archivedAt)
      setChildren(available)
      setChildId((current) => available.some((child) => child.id === current) ? current : available[0]?.id ?? '')
      setLoading(false)
    }
    void load()
    return () => { cancelled = true }
  }, [activeFamily])

  useEffect(() => {
    if (!activeFamily || permission !== 'granted') return
    const check = async () => {
      const now = new Date(); const current = now.toTimeString().slice(0, 5); const day = now.toISOString().slice(0, 10)
      const due = await db.reminders.where('familyId').equals(activeFamily.id).filter((item) => item.enabled && item.time === current && item.lastNotifiedOn !== day).toArray()
      for (const item of due) { new Notification(item.title); await db.reminders.update(item.id, { lastNotifiedOn: day }); toast.info(item.title) }
    }
    void check(); const interval = window.setInterval(() => void check(), 30_000); return () => window.clearInterval(interval)
  }, [activeFamily, permission])

  if (!activeFamily) return <p className="text-muted-foreground">Selecciona una familia primero.</p>

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!childId) return
    await db.reminders.add({ id: uuidv7(), familyId: activeFamily.id, childId, type, time, title: title.trim() || `Recordatorio: ${labels[type]}`, enabled: true, createdAt: new Date().toISOString() })
    setTitle(''); setFormOpen(false)
    toast.success('Recordatorio creado')
  }
  const requestPermission = async () => { if (typeof Notification === 'undefined') return; setPermission(await Notification.requestPermission()) }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-muted-foreground text-sm">Organiza el cuidado</p>
          <h1 className="text-3xl font-semibold tracking-tight">Recordatorios</h1>
        </div>
        {permission === 'granted' ? <span className="rounded-full bg-secondary px-3 py-2 text-xs font-semibold">Notificaciones activas</span> : <Button variant="outline" onClick={() => void requestPermission()}><BellRing />Activar avisos</Button>}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setFormOpen(true)} disabled={!childId}><Plus />Nuevo recordatorio</Button>
      </div>

      <FormDialog open={formOpen} onOpenChange={setFormOpen} title="Nuevo recordatorio" description="Los avisos aparecen mientras la app está abierta.">
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => void save(event)}>
          <label className="grid gap-1 text-sm">Niño
            <select value={childId} onChange={(event) => setChildId(event.target.value)} className="h-10 rounded-xl border bg-background px-3">
              {children.map((child) => <option key={child.id} value={child.id}>{child.name}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">Tipo
            <select value={type} onChange={(event) => setType(event.target.value as keyof typeof labels)} className="h-10 rounded-xl border bg-background px-3">
              {Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">Hora<Input type="time" value={time} onChange={(event) => setTime(event.target.value)} required /></label>
          <label className="grid gap-1 text-sm">Mensaje opcional<Input value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} /></label>
          <Button className="sm:w-fit" type="submit"><Clock3 />Crear recordatorio</Button>
        </form>
      </FormDialog>

      {loading ? <LoadingState label="Cargando recordatorios…" /> : (
        <section>
          <h2 className="mb-3 text-base font-semibold">Programados</h2>
          <div className="space-y-2">
            {reminders.map((item) => (
              <Card key={item.id}>
                <CardContent className="flex items-center justify-between gap-3 py-3">
                  <label className="flex min-w-0 items-center gap-3">
                    <input type="checkbox" checked={item.enabled} onChange={() => void db.reminders.update(item.id, { enabled: !item.enabled })} />
                    <span>
                      <span className="block font-semibold">{item.time} · {item.title}</span>
                      <span className="text-muted-foreground text-xs">{children.find((child) => child.id === item.childId)?.name ?? 'Niño'} · {labels[item.type]}</span>
                    </span>
                  </label>
                  <Button variant="ghost" size="icon" aria-label="Eliminar recordatorio" onClick={() => void db.reminders.delete(item.id)}><Trash2 /></Button>
                </CardContent>
              </Card>
            ))}
            {reminders.length === 0 ? <p className="text-muted-foreground text-sm">Aún no hay recordatorios programados.</p> : null}
          </div>
        </section>
      )}
    </div>
  )
}
