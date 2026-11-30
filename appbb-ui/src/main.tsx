import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.tsx'
import { ThemeProvider } from '@/components/theme-provider'
import { Toaster } from '@/components/ui/sonner'
import { AuthProvider } from '@/auth/auth-provider'
import { FamilyProvider } from '@/family/family-provider'

async function bootstrap() {
  // Los mocks no forman parte del bundle de producción ni hacen llamadas reales.
  if (import.meta.env.DEV && import.meta.env.VITE_ENABLE_MSW !== 'false') {
    const { enableMocks } = await import('@/mocks/enable')
    await enableMocks()
  }
  if ('serviceWorker' in navigator && import.meta.env.PROD) void navigator.serviceWorker.register('/service-worker.js')

  createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <AuthProvider><BrowserRouter><FamilyProvider><App /></FamilyProvider></BrowserRouter></AuthProvider>
      <Toaster richColors closeButton position="top-center" duration={2000} />
    </ThemeProvider>
  </StrictMode>,
  )
}

void bootstrap()
