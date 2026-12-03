import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.tsx'
import { ThemeProvider } from '@/components/theme-provider'
import { Toaster } from '@/components/ui/sonner'
import { AuthProvider } from '@/auth/auth-provider'
import { FamilyProvider } from '@/family/family-provider'
import { UpdatePrompt } from '@/pwa/update-prompt'

async function bootstrap() {
  // Los mocks no forman parte del bundle de producción ni hacen llamadas reales.
  if (import.meta.env.DEV && import.meta.env.VITE_ENABLE_MSW !== 'false') {
    const { enableMocks } = await import('@/mocks/enable')
    await enableMocks()
  }
  createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <AuthProvider><BrowserRouter><FamilyProvider><App /></FamilyProvider></BrowserRouter></AuthProvider>
      <Toaster richColors closeButton position="top-center" duration={2000} />
      <UpdatePrompt />
    </ThemeProvider>
  </StrictMode>,
  )
}

void bootstrap()
