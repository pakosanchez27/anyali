import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Baby, Droplets, Milk, Moon, Ruler } from 'lucide-react'
import { Link } from 'react-router-dom'

import { api } from '@/api/client'
import type { Child } from '@/api/schema'
import { LoadingState } from '@/components/feedback-states'
import { Card, CardContent } from '@/components/ui/card'
import { useFamily } from '@/family/family-provider'
import { formatDateTime } from '@/lib/dates'
import { db } from '@/offline/db'
import { SyncStatus } from '@/offline/sync-status'

type ActivityEvent = { id: string; type: string; occurredAt: string; detail: string }

const dateKey = (value: string) => new Date(value).toLocaleDateString('en-CA')
const duration = (seconds: number) => `${Math.floor(seconds / 3600)} h ${String(Math.floor(seconds % 3600 / 60)).padStart(2, '0')} min`

function formatAge(birthDate: string): string {
  const [year, month, day] = birthDate.split('-').map(Number)
  const birth = new Date(Date.UTC(year, month - 1, day))
  const now = new Date()
  const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))

  if (Number.isNaN(birth.getTime()) || birth > today) return 'Perfil infantil activo'

  let months = 0
  let anniversary = birth
  while (true) {
    const nextMonth = anniversary.getUTCMonth() + 1
    const nextYear = anniversary.getUTCFullYear() + Math.floor(nextMonth / 12)
    const normalizedMonth = nextMonth % 12
    const lastDay = new Date(Date.UTC(nextYear, normalizedMonth + 1, 0)).getUTCDate()
    const nextAnniversary = new Date(Date.UTC(nextYear, normalizedMonth, Math.min(birth.getUTCDate(), lastDay)))
    if (nextAnniversary > today) break
    anniversary = nextAnniversary
    months += 1
  }

  const days = Math.floor((today.getTime() - anniversary.getTime()) / 86_400_000)
  if (months === 0) return `${days} ${days === 1 ? 'día' : 'días'} de nacido`

  return `${months} ${months === 1 ? 'mes' : 'meses'}${days > 0 ? ` ${days} ${days === 1 ? 'día' : 'días'}` : ''} de nacido`
}

function breastfeedingDetail(segments: { side: 'left' | 'right' }[], durationSeconds: number): string {
  const sides = [...new Set(segments.map((segment) => segment.side))]
  const side = sides.length === 2 ? 'pechos izquierdo y derecho' : sides[0] === 'left' ? 'pecho izquierdo' : sides[0] === 'right' ? 'pecho derecho' : 'pecho no especificado'
  return `Lactancia materna · ${side} · ${duration(durationSeconds)}`
}

export function HomePage() {
  const { activeFamily: family } = useFamily()
  const [children, setChildren] = useState<Child[]>([])
  const [childId, setChildId] = useState('')
  const [events, setEvents] = useState<ActivityEvent[]>([])
  const [loading, setLoading] = useState(true)
  const localRecords = useLiveQuery(async () => !family || !childId ? [] : db.records.where('[familyId+childId]').equals([family.id, childId]).filter((record) => !record.deletedAt).toArray(), [family?.id, childId], [])

  useEffect(() => {
    let cancelled = false
    if (!family) return

    void api.listChildren(family.id).then(({ data }) => {
      if (cancelled) return
      const available = data.filter((child) => !child.archivedAt)
      setChildren(available)
      setChildId((value) => available.some((child) => child.id === value) ? value : available[0]?.id ?? '')
      if (available.length === 0) setLoading(false)
    })

    return () => { cancelled = true }
  }, [family])

  useEffect(() => {
    let cancelled = false
    async function loadEvents() {
      if (!childId) { setLoading(false); return }

      setLoading(true)
      const [breast, bottles, foods, diapers, sleep, growth] = await Promise.all([
        api.listBreastfeedingSessions(childId),
        api.listBottleFeedings(childId),
        api.listComplementaryFeedings(childId),
        api.listDiaperChanges(childId),
        api.listSleepSessions(childId),
        api.listGrowthMeasurements(childId),
      ])
      if (cancelled) return
      setEvents([
        ...breast.data.map((item) => ({ id: item.id, type: 'feeding', occurredAt: item.startedAt, detail: breastfeedingDetail(item.segments, item.durationSeconds) })),
        ...bottles.data.map((item) => ({ id: item.id, type: 'feeding', occurredAt: item.occurredAt, detail: `Biberón de ${item.type === 'formula' ? 'fórmula' : 'leche extraída'} · ${item.consumedMl}/${item.offeredMl} ml` })),
        ...foods.data.map((item) => ({ id: item.id, type: 'feeding', occurredAt: item.occurredAt, detail: `${item.mealType === 'meal' ? 'Comida' : item.mealType === 'snack' ? 'Colación' : 'Bebida'} · ${item.foodName}` })),
        ...diapers.data.map((item) => ({ id: item.id, type: 'diaper', occurredAt: item.occurredAt, detail: `Pañal ${item.type === 'wet' ? 'mojado' : item.type === 'soiled' ? 'sucio' : 'mixto'}` })),
        ...sleep.data.map((item) => ({ id: item.id, type: 'sleep', occurredAt: item.startedAt, detail: `Sueño · ${duration(item.durationSeconds)}` })),
        ...growth.data.map((item) => ({ id: item.id, type: 'growth', occurredAt: item.measuredAt, detail: `Peso · ${(item.weightGrams / 1000).toFixed(1)} kg` })),
      ].sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt)))
      setLoading(false)
    }
    void loadEvents()

    return () => { cancelled = true }
  }, [childId])

  const merged = useMemo(() => {
    const byId = new Map<string, ActivityEvent>(events.map((event) => [event.id, event]))
    if (!navigator.onLine) {
      for (const record of localRecords) {
        if (byId.has(record.id)) continue
        byId.set(record.id, { id: record.id, type: record.entityType, occurredAt: String(record.payload.occurredAt ?? record.payload.startedAt ?? record.payload.measuredAt), detail: 'Registro guardado localmente' })
      }
    }
    return [...byId.values()].sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
  }, [events, localRecords])

  if (!family) return <p className="text-muted-foreground">Selecciona una familia primero.</p>

  const child = children.find((item) => item.id === childId)
  const today = dateKey(new Date().toISOString())
  const todayEvents = merged.filter((event) => dateKey(event.occurredAt) === today)
  const cards = [
    { label: 'Alimentación', value: `${todayEvents.filter((event) => event.type === 'feeding' || event.type === 'breastfeeding_session' || event.type === 'bottle_feeding' || event.type === 'complementary_feeding').length} tomas`, icon: Milk, to: '/app/lactancia', className: 'bg-[var(--module-feeding)] text-[#805039]' },
    { label: 'Pañales', value: `${todayEvents.filter((event) => event.type === 'diaper' || event.type === 'diaper_change').length} cambios`, icon: Droplets, to: '/app/panales', className: 'bg-[var(--module-diaper)] text-[#80601B]' },
    { label: 'Sueño', value: 'Ver registros', icon: Moon, to: '/app/sueno', className: 'bg-[var(--module-sleep)] text-[#59438B]' },
    { label: 'Crecimiento', value: 'Ver medidas', icon: Ruler, to: '/app/crecimiento', className: 'bg-[var(--module-growth)] text-[#35684B]' },
  ]

  return <div className="mx-auto max-w-5xl space-y-5"><div className="flex items-start justify-between gap-3"><div><p className="text-primary font-semibold">Anyalí</p><h1 className="mt-3 text-2xl font-bold">Hola, familia</h1></div><SyncStatus familyId={family.id} /></div>{child ? <><Card className="border-0 bg-[var(--primary-light)] shadow-none"><CardContent className="flex items-center justify-between gap-3 p-4"><div className="flex items-center gap-3"><span className="bg-primary/15 text-primary flex size-11 items-center justify-center rounded-full"><Baby className="size-5" /></span><div><p className="font-semibold">{child.name}</p><p className="text-muted-foreground text-sm">{formatAge(child.birthDate)}</p></div></div><select aria-label="Cambiar perfil" value={childId} onChange={(event) => setChildId(event.target.value)} className="max-w-28 bg-transparent text-sm font-medium outline-none">{children.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></CardContent></Card><section><h2 className="mb-3 text-base font-bold">Registro rápido</h2><div className="grid grid-cols-2 gap-3">{cards.map(({ label, value, icon: Icon, to, className }) => <Link key={label} to={to} className={`${className} min-h-28 rounded-2xl p-4 shadow-none transition-opacity hover:opacity-90`}><Icon className="mb-3 size-5" /><p className="text-sm">{label}</p><p className="mt-1 font-bold">{value}</p></Link>)}</div></section><section><h2 className="mb-3 text-base font-bold">Actividad reciente</h2><Card className="shadow-none"><CardContent className="divide-y p-0">{loading ? <LoadingState label="Cargando actividad reciente…" /> : <>{merged.slice(0, 4).map((event) => <div className="p-4" key={event.id}><p className="font-medium">{event.detail}</p><p className="text-muted-foreground mt-1 text-xs">{formatDateTime(event.occurredAt)}</p></div>)}{merged.length === 0 ? <p className="text-muted-foreground p-4 text-sm">Aquí aparecerán sus primeros momentos importantes.</p> : null}</>}</CardContent></Card></section></> : <Card><CardContent className="p-6 text-sm text-muted-foreground">Crea un perfil infantil para comenzar a registrar el cuidado diario.</CardContent></Card>}</div>
}