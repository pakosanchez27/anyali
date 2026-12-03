import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Clock3, History, Pause, Play, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'

import { api } from '@/api/client'
import type { BreastfeedingSession, Child } from '@/api/schema'
import { LoadingState } from '@/components/feedback-states'
import { FormDialog } from '@/components/form-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useFamily } from '@/family/family-provider'
import { formatDateTime } from '@/lib/dates'
import { db, type ActiveBreastfeedingSession } from '@/offline/db'
import { saveLocally, syncFamily } from '@/offline/sync'
import { uuidv7 } from '@/offline/uuid'

const formatDuration = (seconds: number) => {
  const totalSeconds = Math.floor(seconds)
  return `${Math.floor(totalSeconds / 60)} min ${String(totalSeconds % 60).padStart(2, '0')} s`
}

function sessionDuration(session: ActiveBreastfeedingSession, currentTime: number) {
  return session.segments.reduce((total, segment) => total + Math.max(0, (Date.parse(segment.endedAt ?? new Date(currentTime).toISOString()) - Date.parse(segment.startedAt)) / 1000), 0)
}

function activeSegment(session: ActiveBreastfeedingSession) {
  return session.segments.find((segment) => segment.endedAt === null) ?? null
}

function formatSides(segments: { side: 'left' | 'right'; startedAt?: string; endedAt?: string }[]) {
  const totals = segments.reduce<Record<'left' | 'right', number>>((current, segment) => {
    const duration = Math.max(0, (Date.parse(segment.endedAt ?? '') - Date.parse(segment.startedAt ?? '')) / 1000)
    current[segment.side] += Number.isFinite(duration) ? duration : 0
    return current
  }, { left: 0, right: 0 })

  const sides = (['left', 'right'] as const).filter((side) => totals[side] > 0)
  if (sides.length === 0) return 'Pecho no especificado'
  return sides.map((side) => `Pecho ${side === 'left' ? 'izquierdo' : 'derecho'}: ${formatDuration(totals[side])}`).join(' · ')
}

export function BreastfeedingPage() {
  const { activeFamily } = useFamily()
  const [children, setChildren] = useState<Child[]>([])
  const [childId, setChildId] = useState('')
  const [serverHistory, setServerHistory] = useState<BreastfeedingSession[]>([])
  const [now, setNow] = useState(() => Date.now())
  const [retroactive, setRetroactive] = useState(false)
  const [retroStart, setRetroStart] = useState('')
  const [retroEnd, setRetroEnd] = useState('')
  const [retroSide, setRetroSide] = useState<'left' | 'right'>('left')
  const [confirmFinish, setConfirmFinish] = useState(false)
  const [loading, setLoading] = useState(true)

  const activeSession = useLiveQuery(async () => {
    if (!activeFamily || !childId) return undefined
    return db.activeBreastfeedingSessions.where('[familyId+childId]').equals([activeFamily.id, childId]).first()
  }, [activeFamily?.id, childId])
  const localHistory = useLiveQuery(async () => {
    if (!activeFamily || !childId) return []
    return db.records.where('[familyId+childId]').equals([activeFamily.id, childId]).filter((record) => record.entityType === 'breastfeeding_session').toArray()
  }, [activeFamily?.id, childId], [])

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    let cancelled = false
    async function loadChildren() {
      if (!activeFamily) return
      setLoading(true)
      const { data } = await api.listChildren(activeFamily.id)
      if (!cancelled) {
        const available = data.filter((child) => !child.archivedAt && child.activeModules.includes('breastfeeding'))
        setChildren(available)
        setChildId((current) => available.some((child) => child.id === current) ? current : available[0]?.id ?? '')
      }
    }
    void loadChildren()
    return () => { cancelled = true }
  }, [activeFamily])

  useEffect(() => {
    let cancelled = false
    async function loadHistory() {
      if (!childId) { setLoading(false); return }
      setLoading(true)
      const { data } = await api.listBreastfeedingSessions(childId)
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
      ...serverHistory.map((session) => ({ id: session.id, startedAt: session.startedAt, durationSeconds: session.durationSeconds, sides: formatSides(session.segments), syncState: session.syncState })),
      ...localHistory
        .filter((record) => !serverRecordIds.has(record.id))
        .map((record) => {
          const segments = Array.isArray(record.payload.segments) ? record.payload.segments.filter((segment): segment is { side: 'left' | 'right' } => typeof segment === 'object' && segment !== null && ((segment as { side?: unknown }).side === 'left' || (segment as { side?: unknown }).side === 'right')) : []
          return { id: record.id, startedAt: String(record.payload.startedAt), durationSeconds: Math.max(0, (Date.parse(String(record.payload.endedAt)) - Date.parse(String(record.payload.startedAt))) / 1000), sides: formatSides(segments), syncState: record.syncState }
        }),
    ].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt)).slice(0, 12)
  }, [localHistory, serverHistory])

  if (!activeFamily) return <p className="text-muted-foreground">Selecciona una familia primero.</p>

  const selectedChild = children.find((child) => child.id === childId)
  const duration = activeSession ? sessionDuration(activeSession, now) : 0
  const currentSegment = activeSession ? activeSegment(activeSession) : null
  const usedSides = new Set(activeSession?.segments.map((segment) => segment.side) ?? [])
  const otherSide = currentSegment?.side === 'left' ? 'right' : 'left'

  const start = async (side: 'left' | 'right') => {
    if (!childId) return
    const timestamp = new Date().toISOString()
    await db.activeBreastfeedingSessions.put({
      id: uuidv7(), familyId: activeFamily.id, childId, startedAt: timestamp,
      segments: [{ id: uuidv7(), side, startedAt: timestamp, endedAt: null }], updatedAt: timestamp,
    })
    setConfirmFinish(false)
  }

  const switchSide = async (side: 'left' | 'right') => {
    if (!activeSession || !currentSegment || currentSegment.side === side) return
    const timestamp = new Date().toISOString()
    await db.activeBreastfeedingSessions.put({
      ...activeSession,
      segments: [...activeSession.segments.map((segment) => segment.id === currentSegment.id ? { ...segment, endedAt: timestamp } : segment), { id: uuidv7(), side, startedAt: timestamp, endedAt: null }],
      updatedAt: timestamp,
    })
    setConfirmFinish(false)
  }

  const finish = async () => {
    if (!activeSession || !currentSegment) return
    const endedAt = new Date().toISOString()
    const segments = activeSession.segments.map((segment) => segment.id === currentSegment.id ? { ...segment, endedAt } : segment)
    await saveLocally({
      id: activeSession.id, familyId: activeSession.familyId, childId: activeSession.childId, entityType: 'breastfeeding_session',
      payload: { startedAt: activeSession.startedAt, endedAt, segments: segments.map(({ id, side, startedAt, endedAt: segmentEndedAt }) => ({ id, side, startedAt, endedAt: segmentEndedAt })) },
    })
    await db.activeBreastfeedingSessions.delete(activeSession.id)
    setConfirmFinish(false)
    toast.success('Toma guardada localmente', { description: 'Se sincronizará cuando haya conexión.' })
    void syncFamily(activeFamily.id)
  }

  const requestFinish = () => {
    if (!activeSession || !currentSegment) return
    if (usedSides.size < 2) { setConfirmFinish(true); return }
    void finish()
  }

  const addRetroactive = async () => {
    if (!childId || !retroStart || !retroEnd) return
    const startedAt = new Date(retroStart).toISOString()
    const endedAt = new Date(retroEnd).toISOString()
    if (Date.parse(endedAt) <= Date.parse(startedAt)) { toast.error('La hora de fin debe ser posterior al inicio.'); return }
    const id = uuidv7()
    await saveLocally({ id, familyId: activeFamily.id, childId, entityType: 'breastfeeding_session', payload: { startedAt, endedAt, segments: [{ id: uuidv7(), side: retroSide, startedAt, endedAt }] } })
    setRetroactive(false); setRetroStart(''); setRetroEnd(''); toast.success('Toma retroactiva guardada')
    void syncFamily(activeFamily.id)
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-muted-foreground text-sm">Registro diario</p>
          <h1 className="text-3xl font-semibold tracking-tight">Lactancia</h1>
        </div>
        <label className="grid gap-1 text-sm font-medium">
          Niño
          <select value={childId} onChange={(event) => setChildId(event.target.value)} className="h-10 rounded-md border bg-background px-3">
            {children.map((child) => <option key={child.id} value={child.id}>{child.name}</option>)}
          </select>
        </label>
      </div>

      {loading ? <LoadingState label="Cargando tomas de lactancia…" /> : !selectedChild ? (
        <Card><CardContent className="text-muted-foreground p-6 text-sm">Activa el módulo de lactancia en el perfil de un niño para registrar tomas.</CardContent></Card>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base"><Clock3 className="size-4" />{activeSession ? `Toma activa · pecho ${currentSegment?.side === 'left' ? 'izquierdo' : 'derecho'}` : 'Iniciar una toma'}</CardTitle>
              <CardDescription>{activeSession ? `Duración total: ${formatDuration(duration)}` : 'El cronómetro seguirá activo aunque recargues la página.'}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {activeSession ? (
                <>
                  <div className="text-4xl font-semibold tabular-nums">{formatDuration(duration)}</div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant={currentSegment?.side === 'left' ? 'secondary' : 'outline'} onClick={() => void switchSide('left')}>Pecho izquierdo</Button>
                    <Button variant={currentSegment?.side === 'right' ? 'secondary' : 'outline'} onClick={() => void switchSide('right')}>Pecho derecho</Button>
                    <Button onClick={requestFinish}><Pause />Finalizar toma</Button>
                    {confirmFinish ? (
                      <div className="w-full rounded-xl border bg-muted/40 p-3 text-sm">
                        <p className="font-medium">{'\u00bfTom\u00f3 del otro pecho en esta toma?'}</p>
                        <p className="text-muted-foreground mt-1 text-xs">Ambos pechos se guardan como una sola toma.</p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <Button type="button" size="sm" onClick={() => void switchSide(otherSide)}>Continuar con pecho {otherSide === 'left' ? 'izquierdo' : 'derecho'}</Button>
                          <Button type="button" size="sm" variant="outline" onClick={() => void finish()}>{'Solo tom\u00f3 de este pecho'}</Button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                  <p className="text-muted-foreground text-xs">Cambiar de pecho cierra el segmento anterior y abre uno nuevo; no duplica minutos.</p>
                </>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => void start('left')}><Play />Empezar izquierdo</Button>
                  <Button variant="outline" onClick={() => void start('right')}><Play />Empezar derecho</Button>
                  <Button variant="ghost" onClick={() => setRetroactive(true)}><History />Registro retroactivo</Button>
                </div>
              )}
            </CardContent>
          </Card>

          <FormDialog open={retroactive} onOpenChange={setRetroactive} title="Registro retroactivo" description="Agrega una toma que ya ocurrió.">
            <div className="grid gap-3">
              <label className="grid gap-1 text-sm">Inicio<Input type="datetime-local" value={retroStart} onChange={(event) => setRetroStart(event.target.value)} /></label>
              <label className="grid gap-1 text-sm">Fin<Input type="datetime-local" value={retroEnd} onChange={(event) => setRetroEnd(event.target.value)} /></label>
              <label className="grid gap-1 text-sm">Pecho
                <select value={retroSide} onChange={(event) => setRetroSide(event.target.value as 'left' | 'right')} className="h-10 rounded-md border bg-background px-2">
                  <option value="left">Izquierdo</option>
                  <option value="right">Derecho</option>
                </select>
              </label>
              <Button onClick={() => void addRetroactive()}><RotateCcw />Guardar registro</Button>
            </div>
          </FormDialog>

          <section>
            <h2 className="mb-3 text-base font-semibold">Historial reciente</h2>
            <div className="space-y-2">
              {history.map((session) => (
                <Card key={session.id}>
                  <CardContent className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="font-medium">{formatDateTime(session.startedAt)}</p>
                      <p className="text-muted-foreground text-sm">{session.sides}</p>
                      <p className="text-muted-foreground text-sm">{formatDuration(session.durationSeconds)}</p>
                    </div>
                    <Badge variant={session.syncState === 'synced' ? 'secondary' : session.syncState === 'conflict' ? 'destructive' : 'outline'}>{session.syncState === 'synced' ? 'Sincronizado' : session.syncState === 'conflict' ? 'Conflicto' : 'Pendiente'}</Badge>
                  </CardContent>
                </Card>
              ))}
              {history.length === 0 ? <p className="text-muted-foreground text-sm">Todavía no hay tomas registradas.</p> : null}
            </div>
          </section>
        </>
      )}
    </div>
  )
}
