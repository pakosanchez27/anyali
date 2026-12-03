import { useEffect, useMemo, useState } from 'react'
import { Download, FileText } from 'lucide-react'

import { api } from '@/api/client'
import type { Child, TimelineEvent } from '@/api/schema'
import { LoadingState } from '@/components/feedback-states'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useFamily } from '@/family/family-provider'

const csv = (rows: string[][]) => rows.map((row) => row.map((value) => `"${value.replaceAll('"', '""')}"`).join(',')).join('\n')

export function ReportsPage() {
  const { activeFamily } = useFamily()
  const [children, setChildren] = useState<Child[]>([])
  const [childId, setChildId] = useState('all')
  const [events, setEvents] = useState<TimelineEvent[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!activeFamily) { setLoading(false); return }
      setLoading(true)
      const [childrenResponse, timelineResponse] = await Promise.all([api.listChildren(activeFamily.id), api.listTimeline(activeFamily.id)])
      if (cancelled) return
      setChildren(childrenResponse.data.filter((child) => !child.archivedAt))
      setEvents(timelineResponse.data)
      setLoading(false)
    }
    void load()
    return () => { cancelled = true }
  }, [activeFamily])

  const filtered = useMemo(() => events.filter((event) => childId === 'all' || event.childId === childId), [events, childId])
  if (!activeFamily) return <p className="text-muted-foreground">Selecciona una familia primero.</p>

  const exportCsv = () => {
    const file = new Blob([csv([['Fecha', 'Tipo', 'Niño'], ...filtered.map((event) => [new Date(event.occurredAt).toLocaleString('es-MX'), event.type, children.find((child) => child.id === event.childId)?.name ?? ''])])], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = 'appbb-reporte.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <p className="text-muted-foreground text-sm">Resumen compartible</p>
        <h1 className="text-3xl font-semibold">Reportes y exportación</h1>
      </div>
      {loading ? <LoadingState label="Preparando reporte…" /> : (
        <Card>
          <CardHeader>
            <CardTitle className="flex gap-2 text-base"><FileText className="size-4" />Vista previa</CardTitle>
            <CardDescription>Revisa los datos antes de exportarlos.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <select value={childId} onChange={(event) => setChildId(event.target.value)} className="h-10 rounded-xl border bg-background px-3">
              <option value="all">Toda la familia</option>
              {children.map((child) => <option key={child.id} value={child.id}>{child.name}</option>)}
            </select>
            <div className="grid gap-3 sm:grid-cols-3">
              <p className="rounded-xl bg-muted p-3 text-sm"><strong>{filtered.length}</strong><br />registros incluidos</p>
              <p className="rounded-xl bg-muted p-3 text-sm"><strong>{new Set(filtered.map((event) => event.type)).size}</strong><br />módulos</p>
              <p className="rounded-xl bg-muted p-3 text-sm">CSV local<br />sin envío externo</p>
            </div>
            <Button onClick={exportCsv}><Download />Exportar CSV</Button>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
