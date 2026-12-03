import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'

import { useAuth } from '@/auth/auth-provider'
import { Spinner } from '@/components/ui/spinner'

function RouteLoading() {
  return <div className="mx-auto mt-20 flex max-w-lg flex-col items-center gap-3"><Spinner className="text-primary size-6" /><p className="text-muted-foreground text-sm">Cargando…</p></div>
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth()
  const location = useLocation()
  if (status === 'checking') return <RouteLoading />
  if (status === 'anonymous') return <Navigate to={`/acceder?returnTo=${encodeURIComponent(location.pathname)}`} replace />
  return children
}

export function RequireAnonymous({ children }: { children: ReactNode }) {
  const { status } = useAuth()
  if (status === 'checking') return <RouteLoading />
  if (status === 'authenticated') return <Navigate to="/app" replace />
  return children
}
