import { Link } from 'react-router-dom'

import { Button } from '@/components/ui/button'

export function NotFoundPage() {
  return (
    <section className="mx-auto max-w-md text-center">
      <p className="text-primary text-sm font-semibold">404</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Esta página no existe</h1>
      <p className="text-muted-foreground mt-3">Puede que el enlace esté incompleto o que la página se haya movido.</p>
      <Button asChild className="mt-6"><Link to="/">Volver al inicio</Link></Button>
    </section>
  )
}
