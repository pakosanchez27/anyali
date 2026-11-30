import { useState } from 'react'
import { toast } from 'sonner'

import { EmptyState, ErrorState, RetryButton } from '@/components/feedback-states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

export function StyleGuidePage() {
  const [hasError, setHasError] = useState(false)

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8">
      <div>
        <p className="text-primary text-sm font-semibold">Anyalí · sistema de diseño</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Sistema de diseño</h1>
        <p className="text-muted-foreground mt-2">Componentes y estados que usarán todas las pantallas de Anyalí.</p>
      </div>

      <Tabs defaultValue="components">
        <TabsList aria-label="Muestras del sistema de diseño">
          <TabsTrigger value="components">Componentes</TabsTrigger>
          <TabsTrigger value="states">Estados</TabsTrigger>
        </TabsList>
        <TabsContent value="components" className="mt-5 space-y-5">
          <Card>
            <CardHeader><CardTitle className="text-base">Acciones</CardTitle><CardDescription>Las acciones táctiles miden al menos 44 px.</CardDescription></CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Button onClick={() => toast.success('Guardado', { description: 'El cambio se guardó correctamente.' })}>Guardar</Button>
              <Button variant="secondary">Secundario</Button>
              <Button variant="outline">Contorno</Button>
              <Button variant="destructive">Eliminar</Button>
              <Badge>Nuevo</Badge><Badge variant="secondary">Borrador</Badge><Badge variant="outline">Sincronizado</Badge>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">Formulario</CardTitle><CardDescription>Etiqueta, ayuda y validación en un mismo patrón.</CardDescription></CardHeader>
            <CardContent className="grid max-w-md gap-2">
              <Label htmlFor="child-name">Nombre del niño</Label>
              <Input id="child-name" placeholder="Ej. Emma" />
              <p className="text-muted-foreground text-xs">Puedes cambiarlo después desde el perfil.</p>
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="states" className="mt-5 grid gap-5">
          {hasError ? (
            <ErrorState title="No pudimos cargar los datos" description="Comprueba tu conexión e inténtalo de nuevo." action={<RetryButton onClick={() => setHasError(false)} />} />
          ) : (
            <EmptyState title="Todavía no hay registros" description="Los registros de Emma aparecerán aquí cuando empieces a utilizar la aplicación." action={<Button onClick={() => setHasError(true)}>Ver estado de error</Button>} />
          )}
          <Card><CardHeader><CardTitle className="text-base">Cargando</CardTitle></CardHeader><CardContent className="space-y-3"><Skeleton className="h-4 w-2/5" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-4/5" /></CardContent></Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
