import { useEffect, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarDays, Plus, Syringe } from 'lucide-react'
import { toast } from 'sonner'

import { api } from '@/api/client'
import type { Child } from '@/api/schema'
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

const localDateTime = () => { const date = new Date(); date.setMinutes(date.getMinutes() - date.getTimezoneOffset()); return date.toISOString().slice(0, 16) }

export function VaccinesPage() {
  const { activeFamily } = useFamily()
  const [children, setChildren] = useState<Child[]>([])
  const [childId, setChildId] = useState('')
  const [vaccine, setVaccine] = useState('')
  const [dose, setDose] = useState('')
  const [status, setStatus] = useState<'planned' | 'applied'>('planned')
  const [date, setDate] = useState(localDateTime)
  const [country, setCountry] = useState('MX')
  const [appointmentTitle, setAppointmentTitle] = useState('')
  const [appointmentAt, setAppointmentAt] = useState(localDateTime)
  const [loading, setLoading] = useState(true)
  const [vaccineOpen, setVaccineOpen] = useState(false)
  const [appointmentOpen, setAppointmentOpen] = useState(false)
  const records = useLiveQuery(async () => !activeFamily || !childId ? [] : db.records.where('[familyId+childId]').equals([activeFamily.id, childId]).filter((record) => (record.entityType === 'vaccine_record' || record.entityType === 'pediatric_appointment') && !record.deletedAt).toArray(), [activeFamily?.id, childId], [])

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

  if (!activeFamily) return <p className="text-muted-foreground">Selecciona una familia primero.</p>

  const vaccines = records.filter((record) => record.entityType === 'vaccine_record').sort((a, b) => Date.parse(String(a.payload.date)) - Date.parse(String(b.payload.date)))
  const appointments = records.filter((record) => record.entityType === 'pediatric_appointment').sort((a, b) => Date.parse(String(a.payload.at)) - Date.parse(String(b.payload.at)))

  const saveVaccine = async (event: FormEvent) => {
    event.preventDefault()
    if (!childId || !vaccine.trim()) return
    await saveLocally({ id: uuidv7(), familyId: activeFamily.id, childId, entityType: 'vaccine_record', payload: { vaccine: vaccine.trim(), dose: dose.trim() || null, status, date: new Date(date).toISOString(), country, calendarVersion: 'manual' } })
    setVaccine(''); setDose(''); setVaccineOpen(false)
    toast.success(status === 'applied' ? 'Vacuna aplicada registrada' : 'Vacuna prevista registrada')
    void syncFamily(activeFamily.id)
  }

  const saveAppointment = async (event: FormEvent) => {
    event.preventDefault()
    if (!childId || !appointmentTitle.trim()) return
    await saveLocally({ id: uuidv7(), familyId: activeFamily.id, childId, entityType: 'pediatric_appointment', payload: { title: appointmentTitle.trim(), at: new Date(appointmentAt).toISOString(), status: 'planned' } })
    setAppointmentTitle(''); setAppointmentOpen(false)
    toast.success('Cita guardada')
    void syncFamily(activeFamily.id)
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-muted-foreground text-sm">Cartilla y agenda</p>
          <h1 className="text-3xl font-semibold">Vacunas y citas pediátricas</h1>
        </div>
        <label className="grid gap-1 text-sm font-medium">Niño
          <select value={childId} onChange={(event) => setChildId(event.target.value)} className="h-10 rounded-xl border bg-background px-3">
            {children.map((child) => <option key={child.id} value={child.id}>{child.name}</option>)}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setVaccineOpen(true)} disabled={!childId}><Syringe />Registrar vacuna</Button>
        <Button variant="outline" onClick={() => setAppointmentOpen(true)} disabled={!childId}><CalendarDays />Nueva cita</Button>
      </div>

      <FormDialog open={vaccineOpen} onOpenChange={setVaccineOpen} title="Registrar vacuna" description="Las dosis previstas y aplicadas se mantienen separadas.">
        <form className="grid gap-3" onSubmit={(event) => void saveVaccine(event)}>
          <label className="grid gap-1 text-sm">Niño
            <select value={childId} onChange={(event) => setChildId(event.target.value)} className="h-10 rounded-xl border bg-background px-3">
              {children.map((child) => <option key={child.id} value={child.id}>{child.name}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">Vacuna<Input value={vaccine} onChange={(event) => setVaccine(event.target.value)} required /></label>
          <label className="grid gap-1 text-sm">Dosis (opcional)<Input value={dose} onChange={(event) => setDose(event.target.value)} /></label>
          <label className="grid gap-1 text-sm">Estado
            <select value={status} onChange={(event) => setStatus(event.target.value as typeof status)} className="h-10 rounded-xl border bg-background px-3">
              <option value="planned">Prevista</option>
              <option value="applied">Aplicada</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm">Fecha y hora<Input type="datetime-local" value={date} onChange={(event) => setDate(event.target.value)} required /></label>
          <label className="grid gap-1 text-sm">País del calendario<Input value={country} maxLength={2} onChange={(event) => setCountry(event.target.value.toUpperCase())} /></label>
          <Button type="submit"><Plus />Guardar vacuna</Button>
        </form>
      </FormDialog>

      <FormDialog open={appointmentOpen} onOpenChange={setAppointmentOpen} title="Nueva cita" description="Las notificaciones pueden configurarse en Recordatorios.">
        <form className="grid gap-3" onSubmit={(event) => void saveAppointment(event)}>
          <label className="grid gap-1 text-sm">Niño
            <select value={childId} onChange={(event) => setChildId(event.target.value)} className="h-10 rounded-xl border bg-background px-3">
              {children.map((child) => <option key={child.id} value={child.id}>{child.name}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">Motivo<Input value={appointmentTitle} onChange={(event) => setAppointmentTitle(event.target.value)} placeholder="Ej. Consulta pediátrica" required /></label>
          <label className="grid gap-1 text-sm">Fecha y hora<Input type="datetime-local" value={appointmentAt} onChange={(event) => setAppointmentAt(event.target.value)} required /></label>
          <Button type="submit"><CalendarDays />Guardar cita</Button>
        </form>
      </FormDialog>

      {loading ? <LoadingState label="Cargando cartilla y citas…" /> : (
        <>
          <section>
            <h2 className="mb-3 font-semibold">Cartilla</h2>
            <div className="space-y-2">
              {vaccines.map((record) => (
                <Card key={record.id} className={record.payload.status === 'applied' ? 'border-primary/25' : 'border-dashed'}>
                  <CardContent className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="font-semibold">{String(record.payload.vaccine)}{record.payload.dose ? ` · ${String(record.payload.dose)}` : ''}</p>
                      <p className="text-muted-foreground text-xs">Calendario {String(record.payload.country)} · versión {String(record.payload.calendarVersion)}</p>
                    </div>
                    <Badge variant={record.payload.status === 'applied' ? 'default' : 'secondary'}>{record.payload.status === 'applied' ? 'Aplicada' : 'Prevista'}</Badge>
                  </CardContent>
                </Card>
              ))}
              {vaccines.length === 0 ? <p className="text-muted-foreground text-sm">Aún no hay vacunas registradas.</p> : null}
            </div>
          </section>
          <section>
            <h2 className="mb-3 font-semibold">Próximas citas</h2>
            <div className="space-y-2">
              {appointments.map((record) => (
                <Card key={record.id}>
                  <CardContent className="py-3">
                    <p className="font-semibold">{String(record.payload.title)}</p>
                    <p className="text-muted-foreground text-sm">{formatDateTime(String(record.payload.at))}</p>
                  </CardContent>
                </Card>
              ))}
              {appointments.length === 0 ? <p className="text-muted-foreground text-sm">No hay citas programadas.</p> : null}
            </div>
          </section>
        </>
      )}
    </div>
  )
}
