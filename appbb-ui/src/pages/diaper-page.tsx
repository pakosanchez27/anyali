import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { NotebookPen, Plus } from 'lucide-react'
import { toast } from 'sonner'

import { api } from '@/api/client'
import type { Child, DiaperChange } from '@/api/schema'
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

type DiaperType = 'wet' | 'soiled' | 'mixed'
type StoolColor = 'yellow' | 'green' | 'brown' | 'black' | 'red' | 'white' | 'other'
type StoolConsistency = 'liquid' | 'soft' | 'formed' | 'hard' | 'other'

const typeLabels: Record<DiaperType, string> = { wet: 'Mojado', soiled: 'Sucio', mixed: 'Mixto' }
const colorLabels: Record<StoolColor, string> = { yellow: 'Amarillo', green: 'Verde', brown: 'Cafe', black: 'Negro', red: 'Rojo', white: 'Blanco', other: 'Otro' }
const consistencyLabels: Record<StoolConsistency, string> = { liquid: 'Liquida', soft: 'Blanda', formed: 'Formada', hard: 'Dura', other: 'Otra' }
const localDateTime = () => {
  const date = new Date()
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 16)
}

const stoolTones = [
  { value: '#f4d03f', label: 'Amarillo' }, { value: '#7d9c4c', label: 'Verde' }, { value: '#795548', label: 'Cafe' },
  { value: '#1f2937', label: 'Negro' }, { value: '#dc2626', label: 'Rojo' }, { value: '#f8fafc', label: 'Blanco' },
]
const urineTones = [
  { value: '#fffde7', label: 'Transparente' }, { value: '#f8e473', label: 'Amarillo claro' }, { value: '#d69e2e', label: 'Amarillo intenso' },
  { value: '#b45309', label: 'Ambar' }, { value: '#dc2626', label: 'Rojizo' },
]

function ColorChoices({ name, label, value, tones, onChange }: { name: string; label: string; value: string; tones: { value: string; label: string }[]; onChange: (value: string) => void }) {
  return <fieldset className="grid gap-2"><legend className="text-sm">{label}</legend><div className="flex flex-wrap gap-2">{tones.map((tone) => <label key={tone.value} title={tone.label} className="cursor-pointer"><input className="peer sr-only" type="radio" name={name} value={tone.value} checked={value === tone.value} onChange={() => onChange(tone.value)} /><span className="block size-9 rounded-full border-2 border-transparent shadow-sm ring-offset-background peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-checked:border-foreground peer-checked:ring-2 peer-checked:ring-ring" style={{ backgroundColor: tone.value }}><span className="sr-only">{tone.label}</span></span></label>)}</div></fieldset>
}

export function DiaperPage() {
  const { activeFamily } = useFamily()
  const [children, setChildren] = useState<Child[]>([])
  const [childId, setChildId] = useState('')
  const [type, setType] = useState<DiaperType>('wet')
  const [consistency, setConsistency] = useState<StoolConsistency | ''>('')
  const [stoolAppearanceColor, setStoolAppearanceColor] = useState('#795548')
  const [urineAppearanceColor, setUrineAppearanceColor] = useState('#f8e473')
  const [occurredAt, setOccurredAt] = useState(localDateTime)
  const [note, setNote] = useState('')
  const [serverChanges, setServerChanges] = useState<DiaperChange[]>([])
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)

  const localChanges = useLiveQuery(async () => {
    if (!activeFamily || !childId) return []
    return db.records.where('[familyId+childId]').equals([activeFamily.id, childId]).filter((record) => record.entityType === 'diaper_change' && !record.deletedAt).toArray()
  }, [activeFamily?.id, childId], [])

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!activeFamily) { setLoading(false); return }
      setLoading(true)
      const { data } = await api.listChildren(activeFamily.id)
      const available = data.filter((child) => !child.archivedAt && child.activeModules.includes('diaper'))
      if (!cancelled) {
        setChildren(available)
        setChildId((current) => available.some((child) => child.id === current) ? current : available[0]?.id ?? '')
        if (available.length === 0) setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [activeFamily])

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!childId) return
      setLoading(true)
      const { data } = await api.listDiaperChanges(childId)
      if (!cancelled) {
        setServerChanges(data)
        setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [childId])

  const changes = useMemo(() => mergeById(
    serverChanges,
    localChanges.map((record) => ({ id: record.id, type: String(record.payload.type) as DiaperType, stoolColor: record.payload.stoolColor as StoolColor | null, stoolAppearanceColor: record.payload.stoolAppearanceColor as string | null, urineAppearanceColor: record.payload.urineAppearanceColor as string | null, stoolConsistency: record.payload.stoolConsistency as StoolConsistency | null, occurredAt: String(record.payload.occurredAt), syncState: record.syncState })),
  ).sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt)).slice(0, 30), [localChanges, serverChanges])

  if (!activeFamily) return <p className="text-muted-foreground">Selecciona una familia primero.</p>
  const selectedChild = children.find((child) => child.id === childId)
  const hasStool = type !== 'wet'
  const hasUrine = type !== 'soiled'

  const saveChange = async (event: FormEvent) => {
    event.preventDefault()
    if (!childId) return
    await saveLocally({ id: uuidv7(), familyId: activeFamily.id, childId, entityType: 'diaper_change', payload: { type, stoolColor: null, stoolAppearanceColor: hasStool ? stoolAppearanceColor : null, urineAppearanceColor: hasUrine ? urineAppearanceColor : null, stoolConsistency: hasStool ? consistency || null : null, occurredAt: new Date(occurredAt).toISOString(), note: note.trim() || null } })
    setConsistency(''); setNote(''); setFormOpen(false); toast.success('Cambio de panal guardado localmente')
    void syncFamily(activeFamily.id)
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-muted-foreground text-sm">Registro diario</p>
          <h1 className="text-3xl font-semibold tracking-tight">Pañales y evacuaciones</h1>
        </div>
        <label className="grid gap-1 text-sm font-medium">
          Niño
          <select value={childId} onChange={(event) => setChildId(event.target.value)} className="h-10 rounded-md border bg-background px-3">
            {children.map((child) => <option key={child.id} value={child.id}>{child.name}</option>)}
          </select>
        </label>
      </div>

      {loading ? <LoadingState label="Cargando cambios de pañal…" /> : !selectedChild ? (
        <Card><CardContent className="text-muted-foreground p-6 text-sm">Activa el módulo de pañales en un perfil infantil para registrar cambios.</CardContent></Card>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setFormOpen(true)}><Plus />Registrar cambio</Button>
          </div>

          <FormDialog open={formOpen} onOpenChange={setFormOpen} title="Registrar cambio" description="Los detalles se muestran según el tipo de pañal.">
            <form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => void saveChange(event)}>
              <label className="grid gap-1 text-sm">Tipo
                <select value={type} onChange={(event) => setType(event.target.value as DiaperType)} className="h-10 rounded-md border bg-background px-2">
                  {Object.entries(typeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-sm">Fecha y hora<Input type="datetime-local" value={occurredAt} onChange={(event) => setOccurredAt(event.target.value)} required /></label>
              {hasStool ? (
                <>
                  <ColorChoices name="stool-tone" label="Tono visual de la popo" value={stoolAppearanceColor} tones={stoolTones} onChange={setStoolAppearanceColor} />
                  <label className="grid gap-1 text-sm">Consistencia
                    <select value={consistency} onChange={(event) => setConsistency(event.target.value as StoolConsistency | '')} className="h-10 rounded-md border bg-background px-2">
                      <option value="">No especificada</option>
                      {Object.entries(consistencyLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                </>
              ) : null}
              {hasUrine ? <ColorChoices name="urine-tone" label="Tono visual de la pipi" value={urineAppearanceColor} tones={urineTones} onChange={setUrineAppearanceColor} /> : null}
              <label className="grid gap-1 text-sm sm:col-span-2">Nota (opcional)<Input value={note} maxLength={2000} onChange={(event) => setNote(event.target.value)} /></label>
              <Button className="sm:w-fit" type="submit"><NotebookPen />Guardar cambio</Button>
            </form>
          </FormDialog>

          <section>
            <h2 className="mb-3 text-base font-semibold">Historial reciente</h2>
            <div className="space-y-2">
              {changes.map((change) => (
                <Card key={change.id}>
                  <CardContent className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="font-medium">Panal {typeLabels[change.type]}{change.stoolColor ? ` · ${colorLabels[change.stoolColor]}` : ''}{change.stoolConsistency ? ` · ${consistencyLabels[change.stoolConsistency]}` : ''}</p>
                      <div className="mt-1 flex gap-1">
                        {change.stoolAppearanceColor ? <span className="size-3 rounded-full border" style={{ backgroundColor: change.stoolAppearanceColor }} title="Color visual de la popo" /> : null}
                        {change.urineAppearanceColor ? <span className="size-3 rounded-full border" style={{ backgroundColor: change.urineAppearanceColor }} title="Color visual de la pipi" /> : null}
                      </div>
                      <p className="text-muted-foreground text-xs">{formatDateTime(change.occurredAt)}</p>
                    </div>
                    <Badge variant={change.syncState === 'synced' ? 'secondary' : change.syncState === 'conflict' ? 'destructive' : 'outline'}>{change.syncState === 'synced' ? 'Sincronizado' : change.syncState === 'conflict' ? 'Conflicto' : 'Pendiente'}</Badge>
                  </CardContent>
                </Card>
              ))}
              {changes.length === 0 ? <p className="text-muted-foreground text-sm">Todavía no hay cambios registrados.</p> : null}
            </div>
          </section>
        </>
      )}
    </div>
  )
}
