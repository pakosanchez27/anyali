import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { BedDouble, History, Moon, Pause, Play } from 'lucide-react'
import { toast } from 'sonner'

import { api } from '@/api/client'
import type { Child, SleepSession } from '@/api/schema'
import { LoadingState } from '@/components/feedback-states'
import { FormDialog } from '@/components/form-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useFamily } from '@/family/family-provider'
import { formatDateTime } from '@/lib/dates'
import { db, type ActiveSleepSession } from '@/offline/db'
import { saveLocally, syncFamily } from '@/offline/sync'
import { uuidv7 } from '@/offline/uuid'

type SleepLocation = ActiveSleepSession['location']

const locations: Record<SleepLocation, string> = { crib: 'Cuna', bed: 'Cama', stroller: 'Carriola', arms: 'Brazos', other: 'Otro' }
const formatDuration = (seconds: number) => {
  const totalSeconds = Math.floor(seconds)
  return `${Math.floor(totalSeconds / 3600)} h ${String(Math.floor(totalSeconds % 3600 / 60)).padStart(2, '0')} min ${String(totalSeconds % 60).padStart(2, '0')} s`
}
export function SleepPage() {
  const { activeFamily } = useFamily()
  const [children, setChildren] = useState<Child[]>([])
  const [childId, setChildId] = useState('')
  const [location, setLocation] = useState<SleepLocation>('crib')
  const [serverHistory, setServerHistory] = useState<SleepSession[]>([])
  const [now, setNow] = useState(() => Date.now())
  const [retroactive, setRetroactive] = useState(false)
  const [retroStart, setRetroStart] = useState('')
  const [retroEnd, setRetroEnd] = useState('')
  const [retroLocation, setRetroLocation] = useState<SleepLocation>('crib')
  const [retroNote, setRetroNote] = useState('')
  const [loading, setLoading] = useState(true)

  const activeSession = useLiveQuery(async () => {
    if (!activeFamily || !childId) return undefined
    return db.activeSleepSessions.where('[familyId+childId]').equals([activeFamily.id, childId]).first()
  }, [activeFamily?.id, childId])
  const localHistory = useLiveQuery(async () => {
    if (!activeFamily || !childId) return []
    return db.records.where('[familyId+childId]').equals([activeFamily.id, childId]).filter((record) => record.entityType === 'sleep_session' && !record.deletedAt).toArray()
  }, [activeFamily?.id, childId], [])

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1_000)
    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    let cancelled = false
    async function loadChildren() {
      if (!activeFamily) { setLoading(false); return }
      setLoading(true)
      const { data } = await api.listChildren(activeFamily.id)
      const available = data.filter((child) => !child.archivedAt && child.activeModules.includes('sleep'))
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
    async function loadHistory() {
      if (!childId) return
      setLoading(true)
      const { data } = await api.listSleepSessions(childId)
      if (!cancelled) {
        setServerHistory(data)
        setLoading(false)
      }
    }
    void loadHistory()
    return () => { cancelled = true }
  }, [childId])

  const history = useMemo(() => {
    const serverRecordIds = new Set(serverHistory.map((session) => session.id))

    return [
      ...serverHistory.map((session) => ({ id: session.id, startedAt: session.startedAt, durationSeconds: session.durationSeconds, location: session.location, syncState: session.syncState })),
      ...localHistory
        .filter((record) => !serverRecordIds.has(record.id))
        .map((record) => ({ id: record.id, startedAt: String(record.payload.startedAt), durationSeconds: Math.max(0, (Date.parse(String(record.payload.endedAt)) - Date.parse(String(record.payload.startedAt))) / 1000), location: String(record.payload.location) as SleepLocation, syncState: record.syncState })),
    ].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt)).slice(0, 12)
  }, [localHistory, serverHistory])

  if (!activeFamily) return <p className="text-muted-foreground">Selecciona una familia primero.</p>

  const selectedChild = children.find((child) => child.id === childId)
  const elapsed = activeSession ? Math.max(0, (now - Date.parse(activeSession.startedAt)) / 1000) : 0

  const start = async () => {
    if (!childId) return
    const timestamp = new Date().toISOString()
    await db.activeSleepSessions.put({ id: uuidv7(), familyId: activeFamily.id, childId, startedAt: timestamp, location, updatedAt: timestamp })
  }

  const finish = async () => {
    if (!activeSession) return
    const endedAt = new Date().toISOString()
    await saveLocally({ id: activeSession.id, familyId: activeSession.familyId, childId: activeSession.childId, entityType: 'sleep_session', payload: { startedAt: activeSession.startedAt, endedAt, location: activeSession.location } })
    await db.activeSleepSessions.delete(activeSession.id)
    toast.success('Sueño guardado localmente', { description: 'Se sincronizará cuando haya conexión.' })
    void syncFamily(activeFamily.id)
  }

  const addRetroactive = async (event: FormEvent) => {
    event.preventDefault()
    if (!childId || !retroStart || !retroEnd) return
    const startedAt = new Date(retroStart).toISOString()
    const endedAt = new Date(retroEnd).toISOString()
    if (Date.parse(endedAt) <= Date.parse(startedAt)) { toast.error('La hora de fin debe ser posterior al inicio.'); return }
    await saveLocally({ id: uuidv7(), familyId: activeFamily.id, childId, entityType: 'sleep_session', payload: { startedAt, endedAt, location: retroLocation, note: retroNote.trim() || null } })
    setRetroactive(false); setRetroStart(''); setRetroEnd(''); setRetroNote('')
    toast.success('Sueño retroactivo guardado')
    void syncFamily(activeFamily.id)
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-muted-foreground text-sm">Registro diario</p>
          <h1 className="text-3xl font-semibold tracking-tight">Sueño y descanso</h1>
        </div>
        <label className="grid gap-1 text-sm font-medium">
          Niño
          <select value={childId} onChange={(event) => setChildId(event.target.value)} className="h-10 rounded-md border bg-background px-3">
            {children.map((child) => <option key={child.id} value={child.id}>{child.name}</option>)}
          </select>
        </label>
      </div>

      {loading ? <LoadingState label="Cargando descansos…" /> : !selectedChild ? (
        <Card><CardContent className="text-muted-foreground p-6 text-sm">Activa el módulo de sueño en un perfil infantil para registrar descansos.</CardContent></Card>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base"><Moon className="size-4" />{activeSession ? 'Sueño activo' : 'Iniciar descanso'}</CardTitle>
              <CardDescription>{activeSession ? `En ${locations[activeSession.location].toLowerCase()} · El cronómetro seguirá activo tras recargar.` : 'Registra una siesta o el descanso nocturno.'}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {activeSession ? (
                <>
                  <div className="text-4xl font-semibold tabular-nums">{formatDuration(elapsed)}</div>
                  <Button onClick={() => void finish()}><Pause />Finalizar sueño</Button>
                </>
              ) : (
                <>
                  <label className="grid max-w-xs gap-1 text-sm">Lugar
                    <select value={location} onChange={(event) => setLocation(event.target.value as SleepLocation)} className="h-10 rounded-md border bg-background px-2">
                      {Object.entries(locations).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={() => void start()}><Play />Iniciar sueño</Button>
                    <Button variant="outline" onClick={() => setRetroactive(true)}><History />Registro retroactivo</Button>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <FormDialog open={retroactive} onOpenChange={setRetroactive} title="Registro retroactivo" description="Agrega un descanso que ya ocurrió.">
            <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => void addRetroactive(event)}>
              <label className="grid gap-1 text-sm">Inicio<Input type="datetime-local" value={retroStart} onChange={(event) => setRetroStart(event.target.value)} required /></label>
              <label className="grid gap-1 text-sm">Fin<Input type="datetime-local" value={retroEnd} onChange={(event) => setRetroEnd(event.target.value)} required /></label>
              <label className="grid gap-1 text-sm">Lugar
                <select value={retroLocation} onChange={(event) => setRetroLocation(event.target.value as SleepLocation)} className="h-10 rounded-md border bg-background px-2">
                  {Object.entries(locations).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-sm">Nota (opcional)<Input value={retroNote} maxLength={2000} onChange={(event) => setRetroNote(event.target.value)} /></label>
              <Button className="sm:col-span-2 sm:w-fit" type="submit"><BedDouble />Guardar descanso</Button>
            </form>
          </FormDialog>

          <section>
            <h2 className="mb-3 text-base font-semibold">Historial reciente</h2>
            <div className="space-y-2">
              {history.map((session) => (
                <Card key={session.id}>
                  <CardContent className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="font-medium">{formatDateTime(session.startedAt)} · {locations[session.location]}</p>
                      <p className="text-muted-foreground text-sm">{formatDuration(session.durationSeconds)}</p>
                    </div>
                    <Badge variant={session.syncState === 'synced' ? 'secondary' : session.syncState === 'conflict' ? 'destructive' : 'outline'}>{session.syncState === 'synced' ? 'Sincronizado' : session.syncState === 'conflict' ? 'Conflicto' : 'Pendiente'}</Badge>
                  </CardContent>
                </Card>
              ))}
              {history.length === 0 ? <p className="text-muted-foreground text-sm">Todavía no hay descansos registrados.</p> : null}
            </div>
          </section>
        </>
      )}
    </div>
  )
}
