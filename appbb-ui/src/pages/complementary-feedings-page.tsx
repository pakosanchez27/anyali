import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Apple, FlaskConical, Plus } from 'lucide-react'
import { toast } from 'sonner'

import { api } from '@/api/client'
import type { Child, ComplementaryFeeding } from '@/api/schema'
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

type MealType = 'meal' | 'snack' | 'drink'
type QuantityKind = 'measured' | 'estimated'
type Texture = 'pureed' | 'soft' | 'pieces' | 'liquid' | 'other'
type Acceptance = 'liked' | 'neutral' | 'rejected'
const mealLabels: Record<MealType, string> = { meal: 'Comida', snack: 'Colación', drink: 'Bebida' }
const textureLabels: Record<Texture, string> = { pureed: 'Triturado', soft: 'Blando', pieces: 'Trozos', liquid: 'Líquido', other: 'Otra' }
const acceptanceLabels: Record<Acceptance, string> = { liked: 'Le gustó', neutral: 'Indiferente', rejected: 'Rechazó' }
const localDateTime = () => { const date = new Date(); date.setMinutes(date.getMinutes() - date.getTimezoneOffset()); return date.toISOString().slice(0, 16) }
type FeedingItem = Pick<ComplementaryFeeding, 'id' | 'childId' | 'mealType' | 'foodName' | 'quantityKind' | 'quantity' | 'unit' | 'texture' | 'acceptance' | 'isNewFood' | 'reaction' | 'occurredAt' | 'syncState'>

export function ComplementaryFeedingsPage() {
  const { activeFamily } = useFamily()
  const [children, setChildren] = useState<Child[]>([])
  const [childId, setChildId] = useState('')
  const [mealType, setMealType] = useState<MealType>('meal')
  const [foodName, setFoodName] = useState('')
  const [quantityKind, setQuantityKind] = useState<QuantityKind>('estimated')
  const [quantity, setQuantity] = useState('')
  const [unit, setUnit] = useState<'g' | 'ml' | 'portion'>('g')
  const [texture, setTexture] = useState<Texture>('pureed')
  const [acceptance, setAcceptance] = useState<Acceptance>('liked')
  const [isNewFood, setIsNewFood] = useState(false)
  const [reaction, setReaction] = useState('')
  const [occurredAt, setOccurredAt] = useState(localDateTime)
  const [note, setNote] = useState('')
  const [serverFeedings, setServerFeedings] = useState<ComplementaryFeeding[]>([])
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const localFeedings = useLiveQuery(async () => !activeFamily || !childId ? [] : db.records.where('[familyId+childId]').equals([activeFamily.id, childId]).filter((record) => record.entityType === 'complementary_feeding' && !record.deletedAt).toArray(), [activeFamily?.id, childId], [])

  useEffect(() => {
    let cancelled = false
    async function loadChildren() {
      if (!activeFamily) { setLoading(false); return }
      setLoading(true)
      const { data } = await api.listChildren(activeFamily.id)
      if (cancelled) return
      const available = data.filter((child) => !child.archivedAt)
      setChildren(available)
      setChildId((current) => available.some((child) => child.id === current) ? current : available[0]?.id ?? '')
      if (available.length === 0) setLoading(false)
    }
    void loadChildren()
    return () => { cancelled = true }
  }, [activeFamily])

  useEffect(() => {
    let cancelled = false
    async function loadFeedings() {
      if (!childId) return
      setLoading(true)
      const { data } = await api.listComplementaryFeedings(childId)
      if (!cancelled) {
        setServerFeedings(data)
        setLoading(false)
      }
    }
    void loadFeedings()
    return () => { cancelled = true }
  }, [childId])

  const feedings = useMemo(() => {
    const locals: FeedingItem[] = localFeedings.map((record) => ({ id: record.id, childId: record.childId ?? '', mealType: record.payload.mealType as MealType, foodName: String(record.payload.foodName), quantityKind: record.payload.quantityKind as QuantityKind, quantity: record.payload.quantity as number | null, unit: record.payload.unit as 'g' | 'ml' | 'portion' | null, texture: record.payload.texture as Texture, acceptance: record.payload.acceptance as Acceptance, isNewFood: Boolean(record.payload.isNewFood), reaction: record.payload.reaction as string | null, occurredAt: String(record.payload.occurredAt), syncState: record.syncState }))
    const unique = new Map<string, FeedingItem>(serverFeedings.map((feeding) => [feeding.id, feeding]))
    locals.forEach((feeding) => unique.set(feeding.id, feeding))
    return [...unique.values()].sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
  }, [localFeedings, serverFeedings])
  if (!activeFamily) return <p className="text-muted-foreground">Selecciona una familia primero.</p>
  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!childId || !foodName.trim()) return
    if (quantityKind === 'measured' && (!quantity || Number(quantity) <= 0)) { toast.error('Indica una cantidad mayor que cero.'); return }
    await saveLocally({ id: uuidv7(), familyId: activeFamily.id, childId, entityType: 'complementary_feeding', payload: { mealType, foodName: foodName.trim(), quantityKind, quantity: quantityKind === 'measured' ? Number(quantity) : null, unit: quantityKind === 'measured' ? unit : null, texture, acceptance, isNewFood, reaction: reaction.trim() || null, occurredAt: new Date(occurredAt).toISOString(), note: note.trim() || null } })
    setFoodName(''); setQuantity(''); setReaction(''); setNote(''); setIsNewFood(false); setFormOpen(false); toast.success('Comida guardada localmente'); void syncFamily(activeFamily.id)
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-muted-foreground text-sm">Explorar sabores y texturas</p>
          <h1 className="text-3xl font-semibold tracking-tight">Alimentación complementaria</h1>
        </div>
        <label className="grid gap-1 text-sm font-medium">
          Niño
          <select value={childId} onChange={(event) => setChildId(event.target.value)} className="h-10 rounded-xl border bg-background px-3">
            {children.map((child) => <option key={child.id} value={child.id}>{child.name}</option>)}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setFormOpen(true)} disabled={!childId}><Plus />Registrar comida</Button>
      </div>

      <FormDialog open={formOpen} onOpenChange={setFormOpen} title="Registrar comida" description="Una cantidad estimada siempre se identifica claramente.">
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => void save(event)}>
          <label className="grid gap-1 text-sm">Momento
            <select value={mealType} onChange={(event) => setMealType(event.target.value as MealType)} className="h-10 rounded-xl border bg-background px-3">
              {Object.entries(mealLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">Fecha y hora<Input type="datetime-local" value={occurredAt} onChange={(event) => setOccurredAt(event.target.value)} required /></label>
          <label className="grid gap-1 text-sm sm:col-span-2">Alimento o bebida<Input value={foodName} onChange={(event) => setFoodName(event.target.value)} placeholder="Ej. puré de calabaza" maxLength={200} required /></label>
          <fieldset className="grid gap-2">
            <legend className="text-sm">Cantidad</legend>
            <div className="flex gap-2">
              <Button type="button" variant={quantityKind === 'estimated' ? 'default' : 'outline'} onClick={() => setQuantityKind('estimated')}>Estimada</Button>
              <Button type="button" variant={quantityKind === 'measured' ? 'default' : 'outline'} onClick={() => setQuantityKind('measured')}>Medida</Button>
            </div>
          </fieldset>
          {quantityKind === 'measured' ? (
            <div className="grid grid-cols-[1fr_auto] items-end gap-2">
              <label className="grid gap-1 text-sm">Cantidad<Input type="number" min="0.1" step="0.1" value={quantity} onChange={(event) => setQuantity(event.target.value)} required /></label>
              <select value={unit} onChange={(event) => setUnit(event.target.value as typeof unit)} className="h-10 rounded-xl border bg-background px-3">
                <option value="g">g</option>
                <option value="ml">ml</option>
                <option value="portion">porción</option>
              </select>
            </div>
          ) : <p className="text-muted-foreground self-end text-sm">Se guardará como cantidad estimada.</p>}
          <label className="grid gap-1 text-sm">Textura
            <select value={texture} onChange={(event) => setTexture(event.target.value as Texture)} className="h-10 rounded-xl border bg-background px-3">
              {Object.entries(textureLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm">Aceptación
            <select value={acceptance} onChange={(event) => setAcceptance(event.target.value as Acceptance)} className="h-10 rounded-xl border bg-background px-3">
              {Object.entries(acceptanceLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={isNewFood} onChange={(event) => setIsNewFood(event.target.checked)} />Es un alimento nuevo</label>
          <label className="grid gap-1 text-sm">Posible reacción<Input value={reaction} onChange={(event) => setReaction(event.target.value)} placeholder="Ej. sarpullido leve" maxLength={500} /></label>
          <label className="grid gap-1 text-sm sm:col-span-2">Nota<Input value={note} onChange={(event) => setNote(event.target.value)} maxLength={2000} /></label>
          <Button type="submit" className="sm:w-fit"><Apple />Guardar comida</Button>
        </form>
      </FormDialog>

      {loading ? <LoadingState label="Cargando comidas…" /> : (
        <section>
          <h2 className="mb-3 text-base font-semibold">Historial alimenticio</h2>
          <div className="space-y-2">
            {feedings.map((feeding) => (
              <Card key={feeding.id}>
                <CardContent className="flex gap-3 py-3">
                  <span className="bg-secondary flex size-10 shrink-0 items-center justify-center rounded-full"><Apple className="size-5" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold">{feeding.foodName}</p>
                      <Badge variant="secondary">{mealLabels[feeding.mealType]}</Badge>
                      {feeding.isNewFood ? <Badge>Novedad</Badge> : null}
                    </div>
                    <p className="text-muted-foreground text-sm">{textureLabels[feeding.texture]} · {acceptanceLabels[feeding.acceptance]} · {feeding.quantityKind === 'measured' ? `${feeding.quantity} ${feeding.unit === 'portion' ? 'porción' : feeding.unit}` : 'Cantidad estimada'}</p>
                    {feeding.reaction ? <p className="text-destructive mt-1 flex items-center gap-1 text-sm"><FlaskConical className="size-3.5" />Posible reacción: {feeding.reaction}</p> : null}
                    <p className="text-muted-foreground mt-1 text-xs">{formatDateTime(feeding.occurredAt)}</p>
                  </div>
                </CardContent>
              </Card>
            ))}
            {feedings.length === 0 ? <p className="text-muted-foreground text-sm">Aún no hay comidas registradas.</p> : null}
          </div>
        </section>
      )}
    </div>
  )
}
