import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Archive, Droplets, PackagePlus, Plus } from 'lucide-react'
import { toast } from 'sonner'

import { api } from '@/api/client'
import type { BottleFeeding, Child, MilkLot } from '@/api/schema'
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
const asIso = (value: string) => new Date(value).toISOString()

export function BottleFeedingsPage() {
  const { activeFamily } = useFamily()
  const [children, setChildren] = useState<Child[]>([])
  const [childId, setChildId] = useState('')
  const [kind, setKind] = useState<'formula' | 'expressed'>('formula')
  const [offered, setOffered] = useState('')
  const [consumed, setConsumed] = useState('')
  const [occurredAt, setOccurredAt] = useState(localDateTime)
  const [lotId, setLotId] = useState('')
  const [volume, setVolume] = useState('')
  const [storage, setStorage] = useState<'refrigerator' | 'freezer'>('refrigerator')
  const [extractedAt, setExtractedAt] = useState(localDateTime)
  const [serverFeedings, setServerFeedings] = useState<BottleFeeding[]>([])
  const [serverLots, setServerLots] = useState<MilkLot[]>([])
  const [loading, setLoading] = useState(true)
  const [feedingOpen, setFeedingOpen] = useState(false)
  const [extractionOpen, setExtractionOpen] = useState(false)

  const localRecords = useLiveQuery(async () => {
    if (!activeFamily || !childId) return []
    return db.records.where('[familyId+childId]').equals([activeFamily.id, childId]).filter((record) => record.entityType === 'bottle_feeding' || record.entityType === 'milk_lot').toArray()
  }, [activeFamily?.id, childId], [])

  useEffect(() => {
    let cancelled = false
    async function loadChildren() {
      if (!activeFamily) return
      setLoading(true)
      const { data } = await api.listChildren(activeFamily.id)
      const available = data.filter((child) => !child.archivedAt && child.activeModules.includes('bottle'))
      if (!cancelled) {
        setChildren(available)
        setChildId((current) => available.some((child) => child.id === current) ? current : available[0]?.id ?? '')
      }
    }
    void loadChildren()
    return () => { cancelled = true }
  }, [activeFamily])

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!childId) { setLoading(false); return }
      setLoading(true)
      const [feedings, lots] = await Promise.all([api.listBottleFeedings(childId), api.listMilkLots(childId)])
      if (!cancelled) {
        setServerFeedings(feedings.data)
        setServerLots(lots.data)
        setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [childId])

  const lots = useMemo(() => {
    const discardedLotIds = new Set(localRecords.filter((record) => record.entityType === 'milk_lot' && record.deletedAt).map((record) => record.id))
    const localLots = localRecords.filter((record) => record.entityType === 'milk_lot' && !record.deletedAt).map((record) => ({ id: record.id, childId, volumeMl: Number(record.payload.volumeMl), remainingMl: Number(record.payload.remainingMl), extractedAt: String(record.payload.extractedAt), storage: String(record.payload.storage) as 'refrigerator' | 'freezer', expiresAt: String(record.payload.expiresAt), discardedAt: null, discardReason: null, createdAt: record.localUpdatedAt, updatedAt: record.localUpdatedAt }))
    const consumedByLot = localRecords.filter((record) => record.entityType === 'bottle_feeding' && !record.deletedAt).reduce<Record<string, number>>((totals, record) => {
      const recordLotId = typeof record.payload.milkLotId === 'string' ? record.payload.milkLotId : null
      if (recordLotId) totals[recordLotId] = (totals[recordLotId] ?? 0) + Number(record.payload.consumedMl)
      return totals
    }, {})
    const byId = new Map(serverLots.map((lot) => [lot.id, lot]))
    for (const lot of localLots) byId.set(lot.id, lot)
    return [...byId.values()].map((lot) => ({ ...lot, remainingMl: Math.max(0, lot.remainingMl - (consumedByLot[lot.id] ?? 0)) })).filter((lot) => lot.remainingMl > 0 && !lot.discardedAt && !discardedLotIds.has(lot.id))
  }, [childId, localRecords, serverLots])
  const inventoryMl = lots.reduce((total, lot) => total + lot.remainingMl, 0)
  const allFeedings = useMemo(() => mergeById(
    serverFeedings,
    localRecords
      .filter((record) => record.entityType === 'bottle_feeding' && !record.deletedAt)
      .map((record) => ({ id: record.id, type: String(record.payload.type) as 'formula' | 'expressed', offeredMl: Number(record.payload.offeredMl), consumedMl: Number(record.payload.consumedMl), occurredAt: String(record.payload.occurredAt), syncState: record.syncState })),
  ).sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt)).slice(0, 12), [localRecords, serverFeedings])

  if (!activeFamily) return <p className="text-muted-foreground">Selecciona una familia primero.</p>

  const saveFeeding = async (event: FormEvent) => {
    event.preventDefault()
    const offeredMl = Number(offered); const consumedMl = Number(consumed)
    if (!Number.isInteger(offeredMl) || offeredMl < 1 || !Number.isInteger(consumedMl) || consumedMl < 0) { toast.error('Introduce volúmenes enteros válidos.'); return }
    if (consumedMl > offeredMl) { toast.error('El volumen consumido no puede superar el ofrecido.'); return }
    if (kind === 'expressed' && !lotId) { toast.error('Selecciona el lote de leche extraída.'); return }
    const selectedLot = lots.find((lot) => lot.id === lotId)
    if (kind === 'expressed' && selectedLot && consumedMl > selectedLot.remainingMl) { toast.error('El lote no tiene volumen suficiente.'); return }
    await saveLocally({ id: uuidv7(), familyId: activeFamily.id, childId, entityType: 'bottle_feeding', payload: { type: kind, offeredMl, consumedMl, milkLotId: kind === 'expressed' ? lotId : null, occurredAt: asIso(occurredAt) } })
    setOffered(''); setConsumed(''); setLotId(''); setFeedingOpen(false); toast.success('Biberón guardado localmente')
    void syncFamily(activeFamily.id)
  }

  const saveExtraction = async (event: FormEvent) => {
    event.preventDefault()
    const volumeMl = Number(volume)
    if (!Number.isInteger(volumeMl) || volumeMl < 1) { toast.error('Introduce un volumen entero válido.'); return }
    const extracted = asIso(extractedAt)
    const expiry = new Date(extracted)
    expiry.setDate(expiry.getDate() + (storage === 'refrigerator' ? 3 : 180))
    await saveLocally({ id: uuidv7(), familyId: activeFamily.id, childId, entityType: 'milk_lot', payload: { volumeMl, remainingMl: volumeMl, extractedAt: extracted, storage, expiresAt: expiry.toISOString() } })
    setVolume(''); setExtractionOpen(false); toast.success('Lote guardado localmente')
    void syncFamily(activeFamily.id)
  }

  const discardLot = async (lot: MilkLot) => {
    const reason = window.prompt('Motivo del descarte:')?.trim()
    if (!reason) return
    await saveLocally({ id: lot.id, familyId: activeFamily.id, childId, entityType: 'milk_lot', payload: { reason }, deletedAt: new Date().toISOString() })
    toast.success('Lote descartado localmente')
    void syncFamily(activeFamily.id)
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-muted-foreground text-sm">Registro diario</p>
          <h1 className="text-3xl font-semibold tracking-tight">Biberones y extracción</h1>
        </div>
        <label className="grid gap-1 text-sm font-medium">
          Niño
          <select value={childId} onChange={(event) => setChildId(event.target.value)} className="h-10 rounded-md border bg-background px-3">
            {children.map((child) => <option key={child.id} value={child.id}>{child.name}</option>)}
          </select>
        </label>
      </div>

      {!childId ? (
        <Card><CardContent className="text-muted-foreground p-6 text-sm">Activa el módulo de biberones en un perfil infantil para registrar tomas.</CardContent></Card>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setFeedingOpen(true)}><Plus />Registrar biberón</Button>
            <Button variant="outline" onClick={() => setExtractionOpen(true)}><PackagePlus />Registrar extracción</Button>
          </div>

          <FormDialog open={feedingOpen} onOpenChange={setFeedingOpen} title="Registrar biberón" description="El consumo nunca puede superar el volumen ofrecido.">
            <form className="grid gap-4" onSubmit={(event) => void saveFeeding(event)}>
              <label className="grid gap-1 text-sm">Tipo
                <select value={kind} onChange={(event) => setKind(event.target.value as 'formula' | 'expressed')} className="h-10 rounded-md border bg-background px-2">
                  <option value="formula">Fórmula</option>
                  <option value="expressed">Leche extraída</option>
                </select>
              </label>
              {kind === 'expressed' ? (
                <label className="grid gap-1 text-sm">Lote
                  <select value={lotId} onChange={(event) => setLotId(event.target.value)} className="h-10 rounded-md border bg-background px-2">
                    <option value="">Selecciona un lote</option>
                    {lots.map((lot) => <option key={lot.id} value={lot.id}>{lot.remainingMl} ml · {lot.storage === 'refrigerator' ? 'Refrigerador' : 'Congelador'}</option>)}
                  </select>
                </label>
              ) : null}
              <div className="grid grid-cols-2 gap-3">
                <label className="grid gap-1 text-sm">Ofrecido (ml)<Input type="number" min="1" step="1" value={offered} onChange={(event) => setOffered(event.target.value)} required /></label>
                <label className="grid gap-1 text-sm">Consumido (ml)<Input type="number" min="0" step="1" value={consumed} onChange={(event) => setConsumed(event.target.value)} required /></label>
              </div>
              <label className="grid gap-1 text-sm">Fecha y hora<Input type="datetime-local" value={occurredAt} onChange={(event) => setOccurredAt(event.target.value)} required /></label>
              <Button type="submit"><Droplets />Guardar biberón</Button>
            </form>
          </FormDialog>

          <FormDialog open={extractionOpen} onOpenChange={setExtractionOpen} title="Registrar extracción" description="El lote queda disponible para biberones de leche extraída.">
            <form className="grid gap-4" onSubmit={(event) => void saveExtraction(event)}>
              <label className="grid gap-1 text-sm">Volumen extraído (ml)<Input type="number" min="1" step="1" value={volume} onChange={(event) => setVolume(event.target.value)} required /></label>
              <label className="grid gap-1 text-sm">Fecha y hora<Input type="datetime-local" value={extractedAt} onChange={(event) => setExtractedAt(event.target.value)} required /></label>
              <label className="grid gap-1 text-sm">Ubicación
                <select value={storage} onChange={(event) => setStorage(event.target.value as 'refrigerator' | 'freezer')} className="h-10 rounded-md border bg-background px-2">
                  <option value="refrigerator">Refrigerador (3 días)</option>
                  <option value="freezer">Congelador (180 días)</option>
                </select>
              </label>
              <Button type="submit"><PackagePlus />Guardar extracción</Button>
            </form>
          </FormDialog>

          {loading ? <LoadingState label="Cargando biberones y lotes…" /> : (
            <>
              <section>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-base font-semibold">Inventario de leche extraída</h2>
                  <Badge variant="secondary">{inventoryMl} ml disponibles</Badge>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {lots.map((lot) => (
                    <Card key={lot.id}>
                      <CardContent className="flex items-center justify-between gap-3 py-3">
                        <div>
                          <p className="font-medium">{lot.remainingMl} / {lot.volumeMl} ml</p>
                          <p className="text-muted-foreground text-xs">{lot.storage === 'refrigerator' ? 'Refrigerador' : 'Congelador'} · vence {formatDateTime(lot.expiresAt)}</p>
                        </div>
                        <Button type="button" size="sm" variant="outline" onClick={() => void discardLot(lot)}><Archive />Descartar</Button>
                      </CardContent>
                    </Card>
                  ))}
                  {lots.length === 0 ? <p className="text-muted-foreground text-sm">No hay lotes disponibles.</p> : null}
                </div>
              </section>
              <section>
                <h2 className="mb-3 text-base font-semibold">Historial reciente</h2>
                <div className="space-y-2">
                  {allFeedings.map((feeding) => (
                    <Card key={feeding.id}>
                      <CardContent className="flex items-center justify-between py-3">
                        <div>
                          <p className="font-medium">{feeding.type === 'formula' ? 'Fórmula' : 'Leche extraída'} · {feeding.consumedMl}/{feeding.offeredMl} ml</p>
                          <p className="text-muted-foreground text-xs">{formatDateTime(feeding.occurredAt)}</p>
                        </div>
                        <Badge variant={feeding.syncState === 'synced' ? 'secondary' : feeding.syncState === 'conflict' ? 'destructive' : 'outline'}>{feeding.syncState === 'synced' ? 'Sincronizado' : feeding.syncState === 'conflict' ? 'Conflicto' : 'Pendiente'}</Badge>
                      </CardContent>
                    </Card>
                  ))}
                  {allFeedings.length === 0 ? <p className="text-muted-foreground text-sm">Todavía no hay biberones registrados.</p> : null}
                </div>
              </section>
            </>
          )}
        </>
      )}
    </div>
  )
}
