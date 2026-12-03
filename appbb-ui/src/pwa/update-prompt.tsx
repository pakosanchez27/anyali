import { RefreshCw } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { useServiceWorkerUpdate } from '@/pwa/use-service-worker-update'

/**
 * Aviso persistente que aparece cuando el servidor tiene una versión nueva.
 * Al pulsar "Actualizar" se activa el service worker nuevo y se recarga la app.
 */
export function UpdatePrompt() {
  const { updateReady, applyUpdate } = useServiceWorkerUpdate()

  if (!updateReady) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-card fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl border p-3 shadow-lg sm:bottom-4"
    >
      <span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-full">
        <RefreshCw className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">Nueva actualización disponible</p>
        <p className="text-muted-foreground text-xs">Actualiza para ver los últimos cambios.</p>
      </div>
      <Button size="sm" onClick={applyUpdate}>Actualizar</Button>
    </div>
  )
}
