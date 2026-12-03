import { useEffect, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'

import { api } from '@/api/client'
import type { Child } from '@/api/schema'
import { LoadingState } from '@/components/feedback-states'
import { useFamily } from '@/family/family-provider'
import { ActivitiesPage } from '@/pages/activities-page'
import { BottleFeedingsPage } from '@/pages/bottle-feedings-page'
import { BreastfeedingPage } from '@/pages/breastfeeding-page'
import { ChildrenPage } from '@/pages/children-page'
import { ComplementaryFeedingsPage } from '@/pages/complementary-feedings-page'
import { DevelopmentPage } from '@/pages/development-page'
import { DiaperPage } from '@/pages/diaper-page'
import { FamilyPage } from '@/pages/family-page'
import { GrowthPage } from '@/pages/growth-page'
import { HealthPage } from '@/pages/health-page'
import { HygienePage } from '@/pages/hygiene-page'
import { MedicationsPage } from '@/pages/medications-page'
import { MetricsPage } from '@/pages/metrics-page'
import { RemindersPage } from '@/pages/reminders-page'
import { ReportsPage } from '@/pages/reports-page'
import { SleepPage } from '@/pages/sleep-page'
import { TimelinePage } from '@/pages/timeline-page'
import { VaccinesPage } from '@/pages/vaccines-page'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

type Section = { value: string; label: string; content: ReactNode }

function GroupedPage({ title, description, sections }: { title: string; description: string; sections: Section[] }) {
  const [params, setParams] = useSearchParams()
  const requested = params.get('tab')
  const active = sections.some((section) => section.value === requested) ? requested! : sections[0].value
  const selectSection = (value: string) => setParams((current) => { current.set('tab', value); return current })

  return <div className="mx-auto max-w-5xl space-y-5">
    <div><p className="text-muted-foreground text-sm">Anyalí</p><h1 className="text-3xl font-semibold tracking-tight">{title}</h1><p className="text-muted-foreground mt-1 text-sm">{description}</p></div>
    <Tabs value={active} onValueChange={selectSection}>
      <TabsList className="h-auto w-full justify-start overflow-x-auto rounded-xl p-1">
        {sections.map((section) => <TabsTrigger key={section.value} value={section.value} className="min-w-max px-4 py-2">{section.label}</TabsTrigger>)}
      </TabsList>
      {sections.map((section) => <TabsContent key={section.value} value={section.value} className="mt-1">{section.content}</TabsContent>)}
    </Tabs>
  </div>
}

const feedingSections: (Section & { method: 'breastfeeding' | 'formula' | 'complementary' })[] = [
  { value: 'lactancia', label: 'Lactancia', method: 'breastfeeding', content: <BreastfeedingPage /> },
  { value: 'biberones', label: 'Biberón', method: 'formula', content: <BottleFeedingsPage /> },
  { value: 'comidas', label: 'Comidas', method: 'complementary', content: <ComplementaryFeedingsPage /> },
]

export function FeedingHubPage() {
  const { activeFamily } = useFamily()
  const [children, setChildren] = useState<Child[] | null>(null)

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!activeFamily) { setChildren([]); return }
      setChildren(null)
      const { data } = await api.listChildren(activeFamily.id)
      if (!cancelled) setChildren(data.filter((child) => !child.archivedAt))
    }
    void load()
    return () => { cancelled = true }
  }, [activeFamily])

  if (!activeFamily) return <p className="text-muted-foreground">Selecciona una familia primero.</p>
  if (children === null) return <div className="mx-auto max-w-5xl space-y-5"><div><p className="text-muted-foreground text-sm">Anyalí</p><h1 className="text-3xl font-semibold tracking-tight">Alimentación</h1></div><LoadingState label="Cargando métodos de alimentación…" /></div>

  const methods = new Set(children.flatMap((child) => child.feedingMethods))
  const selected = feedingSections.filter((section) => section.method === 'breastfeeding' ? methods.has('breastfeeding') || methods.has('mixed') : section.method === 'formula' ? methods.has('formula') || methods.has('mixed') : methods.has('complementary'))
  const sections = (selected.length ? selected : feedingSections).map(({ value, label, content }) => ({ value, label, content }))

  return <GroupedPage title="Alimentación" description="Registra cada toma según su tipo." sections={sections} />
}
export function RoutinesHubPage() { return <GroupedPage title="Rutinas" description="Sueño, pañales e higiene cotidiana." sections={[{ value: 'sueno', label: 'Sueño', content: <SleepPage /> }, { value: 'panales', label: 'Pañales', content: <DiaperPage /> }, { value: 'higiene', label: 'Higiene', content: <HygienePage /> }]} /> }
export function HealthHubPage() { return <GroupedPage title="Salud" description="Observaciones, tratamientos y citas pediátricas." sections={[{ value: 'observaciones', label: 'Observaciones', content: <HealthPage /> }, { value: 'medicamentos', label: 'Medicamentos', content: <MedicationsPage /> }, { value: 'vacunas', label: 'Vacunas y citas', content: <VaccinesPage /> }]} /> }
export function DevelopmentHubPage() { return <GroupedPage title="Desarrollo" description="Acompaña su evolución sin comparaciones." sections={[{ value: 'crecimiento', label: 'Crecimiento', content: <GrowthPage /> }, { value: 'hitos', label: 'Hitos', content: <DevelopmentPage /> }, { value: 'actividades', label: 'Actividades', content: <ActivitiesPage /> }]} /> }
export function OrganizationHubPage() { return <GroupedPage title="Organización" description="Gestiona perfiles, cuidadores y avisos." sections={[{ value: 'ninos', label: 'Niños', content: <ChildrenPage /> }, { value: 'familia', label: 'Familia', content: <FamilyPage /> }, { value: 'recordatorios', label: 'Recordatorios', content: <RemindersPage /> }]} /> }
export function SummaryHubPage() { return <GroupedPage title="Resumen" description="Consulta el historial, las métricas y los reportes." sections={[{ value: 'historial', label: 'Historial', content: <TimelinePage /> }, { value: 'estadisticas', label: 'Estadísticas', content: <MetricsPage /> }, { value: 'reportes', label: 'Reportes', content: <ReportsPage /> }]} /> }
