import type { ReactNode } from 'react'
import { AlertCircle, Inbox, Loader2 } from 'lucide-react'

import { Button } from '@/components/ui/button'

type FeedbackStateProps = {
  title: string
  description: string
  action?: ReactNode
}

export function EmptyState({ title, description, action }: FeedbackStateProps) {
  return (
    <section className="flex min-h-64 flex-col items-center justify-center rounded-xl border border-dashed px-6 py-10 text-center">
      <span className="bg-muted text-muted-foreground mb-4 flex size-11 items-center justify-center rounded-full">
        <Inbox className="size-5" aria-hidden="true" />
      </span>
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="text-muted-foreground mt-1 max-w-sm text-sm">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </section>
  )
}

export function ErrorState({ title, description, action }: FeedbackStateProps) {
  return (
    <section className="border-destructive/30 bg-destructive/5 flex min-h-64 flex-col items-center justify-center rounded-xl border px-6 py-10 text-center">
      <span className="bg-destructive/10 text-destructive mb-4 flex size-11 items-center justify-center rounded-full">
        <AlertCircle className="size-5" aria-hidden="true" />
      </span>
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="text-muted-foreground mt-1 max-w-sm text-sm">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </section>
  )
}

export function RetryButton({ onClick }: { onClick: () => void }) {
  return <Button onClick={onClick}>Reintentar</Button>
}

export function LoadingState({ label = 'Cargando…' }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="text-muted-foreground flex min-h-40 flex-col items-center justify-center gap-3 py-10 text-center text-sm">
      <Loader2 className="text-primary size-6 animate-spin" aria-hidden="true" />
      <p>{label}</p>
    </div>
  )
}
