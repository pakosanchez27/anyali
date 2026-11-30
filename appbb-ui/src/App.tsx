import { useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'

import { AppLayout } from '@/layouts/app-layout'
import { PublicLayout } from '@/layouts/public-layout'
import { RequireAnonymous, RequireAuth } from '@/auth/route-guards'
import { ForgotPasswordPage, LoginPage, RegisterPage, ResetPasswordPage, SessionsPage, VerifyEmailPage } from '@/pages/auth-pages'
import { HomePage } from '@/pages/home-page'
import { NotFoundPage } from '@/pages/not-found-page'
import { StyleGuidePage } from '@/pages/style-guide-page'
import { AdminPage, OnboardingPage, PlansPage, PrivacyPage } from '@/pages/product-pages'
import { DevelopmentHubPage, FeedingHubPage, HealthHubPage, OrganizationHubPage, RoutinesHubPage, SummaryHubPage } from '@/pages/grouped-pages'

export default function App() {
  const [showStartup, setShowStartup] = useState(true)
  useEffect(() => { const timeout = window.setTimeout(() => setShowStartup(false), 1300); return () => window.clearTimeout(timeout) }, [])
  if (showStartup) return <div className="flex min-h-dvh items-center justify-center bg-background p-8"><img src="/img/logoPrincipal.png" alt="Anyalí" className="w-full max-w-56 object-contain animate-in fade-in zoom-in-95 duration-500" /></div>
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<Navigate to="/acceder" replace />} />
        <Route path="diseno" element={<StyleGuidePage />} />
        <Route path="acceder" element={<RequireAnonymous><LoginPage /></RequireAnonymous>} />
        <Route path="registro" element={<RequireAnonymous><RegisterPage /></RequireAnonymous>} />
        <Route path="olvido-contrasena" element={<RequireAnonymous><ForgotPasswordPage /></RequireAnonymous>} />
        <Route path="restablecer-contrasena" element={<RequireAnonymous><ResetPasswordPage /></RequireAnonymous>} />
        <Route path="verificar-correo" element={<RequireAuth><VerifyEmailPage /></RequireAuth>} />
      </Route>
      <Route path="app" element={<RequireAuth><AppLayout /></RequireAuth>}>
        <Route index element={<HomePage />} />
        <Route path="alimentacion" element={<FeedingHubPage />} />
        <Route path="rutinas" element={<RoutinesHubPage />} />
        <Route path="salud" element={<HealthHubPage />} />
        <Route path="desarrollo" element={<DevelopmentHubPage />} />
        <Route path="organizacion" element={<OrganizationHubPage />} />
        <Route path="resumen" element={<SummaryHubPage />} />
        <Route path="lactancia" element={<Navigate to="/app/alimentacion?tab=lactancia" replace />} />
        <Route path="biberones" element={<Navigate to="/app/alimentacion?tab=biberones" replace />} />
        <Route path="comidas" element={<Navigate to="/app/alimentacion?tab=comidas" replace />} />
        <Route path="sueno" element={<Navigate to="/app/rutinas?tab=sueno" replace />} />
        <Route path="panales" element={<Navigate to="/app/rutinas?tab=panales" replace />} />
        <Route path="higiene" element={<Navigate to="/app/rutinas?tab=higiene" replace />} />
        <Route path="medicamentos" element={<Navigate to="/app/salud?tab=medicamentos" replace />} />
        <Route path="vacunas" element={<Navigate to="/app/salud?tab=vacunas" replace />} />
        <Route path="crecimiento" element={<Navigate to="/app/desarrollo?tab=crecimiento" replace />} />
        <Route path="actividades" element={<Navigate to="/app/desarrollo?tab=actividades" replace />} />
        <Route path="familia" element={<Navigate to="/app/organizacion?tab=familia" replace />} />
        <Route path="ninos" element={<Navigate to="/app/organizacion?tab=ninos" replace />} />
        <Route path="recordatorios" element={<Navigate to="/app/organizacion?tab=recordatorios" replace />} />
        <Route path="cronologia" element={<Navigate to="/app/resumen?tab=historial" replace />} />
        <Route path="metricas" element={<Navigate to="/app/resumen?tab=estadisticas" replace />} />
        <Route path="reportes" element={<Navigate to="/app/resumen?tab=reportes" replace />} />
        <Route path="planes" element={<PlansPage />} />
        <Route path="admin" element={<AdminPage />} />
        <Route path="privacidad" element={<PrivacyPage />} />
        <Route path="onboarding" element={<OnboardingPage />} />
        <Route path="sesiones" element={<SessionsPage />} />
      </Route>
      <Route path="inicio" element={<Navigate to="/app" replace />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
