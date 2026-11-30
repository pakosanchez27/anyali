import { Link, Outlet } from 'react-router-dom'

import { ThemeToggle } from '@/components/theme-toggle'

export function PublicLayout() {
  return (
    <div className="bg-muted/30 flex min-h-dvh flex-col">
      <header className="bg-background border-b">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" aria-label="Anyalí"><img src="/img/logoTexto.png" alt="Anyalí" className="h-9 w-auto object-contain" /></Link>
          <ThemeToggle />
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
        <Outlet />
      </main>
    </div>
  )
}
