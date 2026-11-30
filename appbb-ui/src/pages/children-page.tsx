import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Archive, Baby, Plus } from 'lucide-react'
import { toast } from 'sonner'

import { api } from '@/api/client'
import type { Child } from '@/api/schema'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useFamily } from '@/family/family-provider'
import { uuidv7 } from '@/offline/uuid'

const moduleOptions = [
  ['breastfeeding', 'Lactancia'], ['bottle', 'Biberones'], ['diaper', 'Pañales'], ['sleep', 'Sueño'], ['growth', 'Crecimiento'],
] as const
const feedingOptions = [['breastfeeding', 'Lactancia materna'], ['formula', 'Fórmula'], ['mixed', 'Mixta'], ['complementary', 'Complementaria']] as const
type Module = (typeof moduleOptions)[number][0]
type FeedingMethod = (typeof feedingOptions)[number][0]
type ChildDraft = {
  id: string
  name: string
  birthDate: string
  sex: 'female' | 'male' | 'intersex' | 'undisclosed' | null
  feedingMethods: FeedingMethod[]
  activeModules: Module[]
  preferences: { weightUnit: 'kg' | 'lb'; lengthUnit: 'cm' | 'in'; timeFormat: 'h12' | 'h24' }
}

function ageLabel(birthDate: string) {
  const [year, month, day] = birthDate.split('-').map(Number)
  const birth = new Date(year, month - 1, day)
  const today = new Date()
  let months = (today.getFullYear() - birth.getFullYear()) * 12 + today.getMonth() - birth.getMonth()
  if (today.getDate() < birth.getDate()) months -= 1
  if (months < 1) return `${Math.max(0, Math.floor((today.getTime() - birth.getTime()) / 86_400_000))} días`
  if (months < 24) return `${months} ${months === 1 ? 'mes' : 'meses'}`
  const years = Math.floor(months / 12)
  return `${years} ${years === 1 ? 'año' : 'años'}${months % 12 ? ` y ${months % 12} m` : ''}`
}

function suggestedModules(birthDate: string) {
  const age = Number.parseInt(ageLabel(birthDate), 10)
  return age >= 6 ? ['diaper', 'sleep', 'growth', 'bottle'] : ['breastfeeding', 'diaper', 'sleep', 'growth']
}

const blankChild = (): ChildDraft => ({ id: uuidv7(), name: '', birthDate: new Date().toISOString().slice(0, 10), sex: null, feedingMethods: ['breastfeeding'], activeModules: ['breastfeeding', 'diaper', 'sleep'], preferences: { weightUnit: 'kg', lengthUnit: 'cm', timeFormat: 'h24' } })
const draftFromChild = (child: Child): ChildDraft => ({ id: child.id, name: child.name, birthDate: child.birthDate, sex: child.sex ?? null, feedingMethods: child.feedingMethods, activeModules: child.activeModules, preferences: child.preferences })

export function ChildrenPage() {
  const { activeFamily } = useFamily()
  const [children, setChildren] = useState<Child[]>([])
  const [selectedId, setSelectedId] = useState<string | 'new'>('new')
  const [draft, setDraft] = useState<ChildDraft>(blankChild)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!activeFamily) return
      const { data } = await api.listChildren(activeFamily.id)
      if (!cancelled) {
        const activeChildren = data.filter(({ archivedAt }) => !archivedAt)
        const firstChild = activeChildren[0]
        setChildren(activeChildren)
        setSelectedId(firstChild?.id ?? 'new')
        setDraft(firstChild ? draftFromChild(firstChild) : blankChild())
      }
    }
    void load()
    return () => { cancelled = true }
  }, [activeFamily])

  const selected = useMemo(() => children.find(({ id }) => id === selectedId) ?? null, [children, selectedId])
  if (!activeFamily) return <p className="text-muted-foreground">Selecciona una familia primero.</p>

  const toggleFeeding = (value: FeedingMethod) => setDraft((current) => ({ ...current, feedingMethods: current.feedingMethods.includes(value) ? current.feedingMethods.filter((item) => item !== value) : [...current.feedingMethods, value] }))
  const toggleModule = (value: Module) => setDraft((current) => ({ ...current, activeModules: current.activeModules.includes(value) ? current.activeModules.filter((item) => item !== value) : [...current.activeModules, value] }))
  const useSuggested = () => setDraft((current) => ({ ...current, activeModules: suggestedModules(current.birthDate) as Module[] }))
  const selectChild = (child: Child | null) => { setSelectedId(child?.id ?? 'new'); setDraft(child ? draftFromChild(child) : blankChild()) }

  const save = async (event: FormEvent) => {
    event.preventDefault(); setSaving(true)
    try {
      const saved = selected ? await api.updateChild(activeFamily.id, selected.id, draft) : await api.createChild(activeFamily.id, draft)
    setChildren((current) => selected ? current.map((item) => item.id === saved.id ? saved : item) : [...current, saved])
    selectChild(saved); toast.success(selected ? 'Perfil actualizado' : 'Perfil creado')
    } finally { setSaving(false) }
  }

  const archive = async () => {
    if (!selected || !confirm(`¿Archivar el perfil de ${selected.name}? Sus registros no se borrarán.`)) return
    await api.archiveChild(activeFamily.id, selected.id)
    setChildren((current) => current.filter(({ id }) => id !== selected.id)); selectChild(null); toast.success('Perfil archivado')
  }

  return <div className="mx-auto max-w-4xl space-y-6"><div><p className="text-muted-foreground text-sm">{activeFamily.name}</p><h1 className="text-3xl font-semibold tracking-tight">Perfiles infantiles</h1></div><div className="grid gap-4 md:grid-cols-[14rem_1fr]"><Card className="h-fit"><CardContent className="grid gap-2 p-3"><Button variant={selectedId === 'new' ? 'secondary' : 'ghost'} className="justify-start" onClick={() => selectChild(null)}><Plus />Añadir niño</Button>{children.map((child) => <Button key={child.id} variant={selectedId === child.id ? 'secondary' : 'ghost'} className="h-auto justify-start py-3" onClick={() => selectChild(child)}><Baby className="size-4" /><span className="text-left"><span className="block">{child.name}</span><span className="text-muted-foreground block text-xs font-normal">{ageLabel(child.birthDate)}</span></span></Button>)}</CardContent></Card><Card><CardHeader><CardTitle className="text-base">{selected ? `Perfil de ${selected.name}` : 'Nuevo perfil'}</CardTitle><CardDescription>Los módulos se ajustan a cada niño de forma independiente.</CardDescription></CardHeader><CardContent><form className="grid gap-6" onSubmit={(event) => void save(event)}><div className="grid gap-4 sm:grid-cols-2"><div className="grid gap-2"><Label htmlFor="child-name">Nombre</Label><Input id="child-name" value={draft.name} onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} required /></div><div className="grid gap-2"><Label htmlFor="birth-date">Fecha de nacimiento</Label><Input id="birth-date" type="date" value={draft.birthDate} onChange={(event) => setDraft((current) => ({ ...current, birthDate: event.target.value }))} required /><p className="text-muted-foreground text-xs">Edad actual: {ageLabel(draft.birthDate)}</p></div></div><fieldset className="grid gap-2"><legend className="text-sm font-medium">Métodos de alimentación</legend><div className="flex flex-wrap gap-x-4 gap-y-2">{feedingOptions.map(([value, label]) => <label key={value} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={draft.feedingMethods.includes(value)} onChange={() => toggleFeeding(value)} />{label}</label>)}</div></fieldset><fieldset className="grid gap-2"><div className="flex flex-wrap items-center justify-between gap-2"><legend className="text-sm font-medium">Módulos activos</legend><Button type="button" variant="link" size="sm" onClick={useSuggested}>Sugerir por edad</Button></div><div className="grid gap-2 sm:grid-cols-2">{moduleOptions.map(([value, label]) => <label key={value} className="border-input flex min-h-11 items-center gap-2 rounded-md border px-3 text-sm"><input type="checkbox" checked={draft.activeModules.includes(value)} onChange={() => toggleModule(value)} />{label}</label>)}</div><p className="text-muted-foreground text-xs">Las sugerencias no activan módulos sin tu confirmación.</p></fieldset><fieldset className="grid gap-3"><legend className="text-sm font-medium">Preferencias del perfil</legend><div className="grid gap-3 sm:grid-cols-3"><label className="grid gap-1 text-sm">Peso<select value={draft.preferences.weightUnit} onChange={(event) => setDraft((current) => ({ ...current, preferences: { ...current.preferences, weightUnit: event.target.value as 'kg' | 'lb' } }))} className="h-10 rounded-md border bg-background px-2"><option value="kg">kg</option><option value="lb">lb</option></select></label><label className="grid gap-1 text-sm">Longitud<select value={draft.preferences.lengthUnit} onChange={(event) => setDraft((current) => ({ ...current, preferences: { ...current.preferences, lengthUnit: event.target.value as 'cm' | 'in' } }))} className="h-10 rounded-md border bg-background px-2"><option value="cm">cm</option><option value="in">in</option></select></label><label className="grid gap-1 text-sm">Hora<select value={draft.preferences.timeFormat} onChange={(event) => setDraft((current) => ({ ...current, preferences: { ...current.preferences, timeFormat: event.target.value as 'h12' | 'h24' } }))} className="h-10 rounded-md border bg-background px-2"><option value="h24">24 horas</option><option value="h12">12 horas</option></select></label></div></fieldset><div className="flex flex-wrap justify-between gap-3"><div>{selected ? <Button type="button" variant="outline" onClick={() => void archive()}><Archive />Archivar perfil</Button> : null}</div><Button type="submit" disabled={saving}>{saving ? 'Guardando…' : 'Guardar perfil'}</Button></div></form></CardContent></Card></div></div>
}
