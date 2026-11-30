import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'

import { useAuth } from '@/auth/auth-provider'
import { Skeleton } from '@/components/ui/skeleton'

function RouteLoading() {
  return <div className="mx-auto mt-20 max-w-lg space-y-3"><Skeleton className="h-8 w-2/5" /><Skeleton className="h-4 w-full" /><Skeleton className="h-10 w-full" /></div>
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
