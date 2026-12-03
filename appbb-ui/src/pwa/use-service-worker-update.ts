import { useCallback, useEffect, useRef, useState } from 'react'

/** Cada cuánto se consulta si hay una versión nueva publicada en el servidor. */
const UPDATE_CHECK_INTERVAL_MS = 60_000

type ServiceWorkerUpdate = {
  updateReady: boolean
  applyUpdate: () => void
}

/**
 * Registra el service worker y avisa cuando el servidor publica una versión nueva.
 *
 * El service worker nuevo se instala pero queda "esperando" para no romper la
 * sesión en curso. Cuando la persona pulsa el botón, se le pide que tome el
 * control y se recarga la app con el código recién publicado.
 */
export function useServiceWorkerUpdate(): ServiceWorkerUpdate {
  const [updateReady, setUpdateReady] = useState(false)
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null)
  const applyingRef = useRef(false)

  useEffect(() => {
    if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return

    let cancelled = false

    const markUpdateReady = () => {
      if (!cancelled) setUpdateReady(true)
    }

    const watchWorker = (worker: ServiceWorker | null) => {
      if (!worker) return

      worker.addEventListener('statechange', () => {
        // Solo se avisa si ya había una versión controlando la app: en la
        // primera instalación no hay nada que actualizar todavía.
        if (worker.state === 'installed' && navigator.serviceWorker.controller) {
          markUpdateReady()
        }
      })
    }

    const watchRegistration = (registration: ServiceWorkerRegistration) => {
      registrationRef.current = registration

      // Una versión nueva pudo quedar esperando en una visita anterior.
      if (registration.waiting && navigator.serviceWorker.controller) markUpdateReady()

      // O pudo empezar a instalarse antes de que resolviera `register()`.
      watchWorker(registration.installing)
      registration.addEventListener('updatefound', () => watchWorker(registration.installing))
    }

    const checkForUpdate = () => {
      void registrationRef.current?.update().catch(() => {
        // Sin conexión o servidor caído: se reintenta en el siguiente ciclo.
      })
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') checkForUpdate()
    }

    const handleControllerChange = () => {
      if (!applyingRef.current) return
      window.location.reload()
    }

    void navigator.serviceWorker
      .register('/service-worker.js', { updateViaCache: 'none' })
      .then((registration) => {
        if (cancelled) return
        watchRegistration(registration)
      })
      .catch(() => {
        // Si el navegador no permite service workers, la app sigue funcionando.
      })

    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    const intervalId = window.setInterval(checkForUpdate, UPDATE_CHECK_INTERVAL_MS)

    return () => {
      cancelled = true
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.clearInterval(intervalId)
    }
  }, [])

  const applyUpdate = useCallback(() => {
    const waiting = registrationRef.current?.waiting

    if (!waiting) {
      window.location.reload()
      return
    }

    applyingRef.current = true
    waiting.postMessage({ type: 'SKIP_WAITING' })

    // Respaldo por si el navegador no dispara `controllerchange`.
    window.setTimeout(() => window.location.reload(), 4_000)
  }, [])

  return { updateReady, applyUpdate }
}
