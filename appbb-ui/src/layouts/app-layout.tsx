import { useEffect, useState, type ComponentType, type ReactNode } from 'react'
import { Apple, Baby, BarChart3, ClipboardPenLine, Droplets, HeartPulse, Home, List, LogOut, Menu, Milk, Moon, MoreHorizontal, Pill, Plus, Ruler, Sparkles, Thermometer, Users, Utensils } from 'lucide-react'
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'

import { useAuth } from '@/auth/auth-provider'
import { api } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Spinner } from '@/components/ui/spinner'
import { ThemeToggle } from '@/components/theme-toggle'
import { useFamily } from '@/family/family-provider'
import { cn } from '@/lib/utils'

type NavItem = { to: string; label: string; icon: ComponentType<{ className?: string }>; image?: string; end?: boolean }
const iconPath = (name: string) => `/img/iconos/${name}`

const main: NavItem[] = [
  { to: '/app', label: 'Inicio', icon: Home, image: iconPath('inicio.png'), end: true },
  { to: '/app/alimentacion', label: 'Alimentación', icon: Apple, image: iconPath('comidas.png') },
  { to: '/app/rutinas', label: 'Rutinas', icon: Moon, image: iconPath('sueno.png') },
  { to: '/app/salud', label: 'Salud', icon: HeartPulse, image: iconPath('salud.png') },
  { to: '/app/desarrollo', label: 'Desarrollo', icon: Sparkles, image: iconPath('desarrollo.png') },
]
const organization: NavItem[] = [
  { to: '/app/organizacion', label: 'Organización', icon: Users, image: iconPath('familias.png') },
  { to: '/app/resumen', label: 'Resumen', icon: BarChart3, image: iconPath('estadisticas.png') },
]
const quick: (NavItem & { color: string; method?: 'breastfeeding' | 'formula' | 'complementary' })[] = [
  { to: '/app/alimentacion?tab=lactancia', label: 'Lactancia', icon: Baby, color: 'bg-[#f9e7dd] text-[#ba744f]', method: 'breastfeeding' },
  { to: '/app/alimentacion?tab=biberones', label: 'Biberón', icon: Milk, color: 'bg-[#f9e7dd] text-[#ba744f]', method: 'formula' },
  { to: '/app/rutinas?tab=panales', label: 'Pañal', icon: Droplets, color: 'bg-[#fff1cc] text-[#b78a28]' },
  { to: '/app/rutinas?tab=sueno', label: 'Sueño', icon: Moon, color: 'bg-[#eee6f8] text-[#9270bc]' },
  { to: '/app/desarrollo?tab=crecimiento', label: 'Medidas', icon: Ruler, color: 'bg-[#e2f2e9] text-[#5c9a77]' },
  { to: '/app/alimentacion?tab=comidas', label: 'Comida', icon: Utensils, color: 'bg-[#f9e7dd] text-[#ba744f]', method: 'complementary' },
  { to: '/app/salud?tab=medicamentos', label: 'Medicamento', icon: Pill, color: 'bg-[#fae7ef] text-[#bf6c8b]' },
  { to: '/app/salud?tab=observaciones', label: 'Temperatura', icon: Thermometer, color: 'bg-[#fae7ef] text-[#bf6c8b]' },
  { to: '/app/salud?tab=observaciones', label: 'Nota', icon: ClipboardPenLine, color: 'bg-[#e6effa] text-[#648dbb]' },
]
const mobile: NavItem[] = [
  { to: '/app', label: 'Inicio', icon: Home, image: iconPath('inicio.png'), end: true },
  { to: '/app/resumen?tab=historial', label: 'Historial', icon: List, image: iconPath('historial.png') },
  { to: '/app/resumen?tab=estadisticas', label: 'Resumen', icon: BarChart3, image: iconPath('estadisticas.png') },
]

function Brand() { return <img src="/img/logoTexto.png" alt="Anyalí" className="h-10 w-auto object-contain" /> }
function MenuIcon({ item, className = 'size-10' }: { item: NavItem; className?: string }) { const Icon = item.icon; return item.image ? <img src={item.image} alt="" className={`${className} shrink-0 object-contain`} /> : <Icon className={className} /> }
function LinkList({ items }: { items: NavItem[] }) { return <nav className="grid gap-2">{items.map((item) => <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => cn('flex min-h-16 items-center gap-4 rounded-2xl px-3 text-sm font-semibold', isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}><MenuIcon item={item} />{item.label}</NavLink>)}</nav> }
function SheetLinkList({ items }: { items: NavItem[] }) { return <nav className="grid gap-2">{items.map((item) => <SheetClose asChild key={item.to}><NavLink to={item.to} end={item.end} className={({ isActive }) => cn('flex min-h-16 items-center gap-4 rounded-2xl px-3 text-sm font-semibold', isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}><MenuIcon item={item} />{item.label}</NavLink></SheetClose>)}</nav> }
function RegisterSheet({ children }: { children: ReactNode }) {
  const { activeFamily } = useFamily()
  const [methods, setMethods] = useState<string[] | null>(null)

  useEffect(() => {
    let cancelled = false
    if (!activeFamily) return
    void api.listChildren(activeFamily.id).then(({ data }) => {
      if (!cancelled) setMethods(data.filter((child) => !child.archivedAt).flatMap((child) => child.feedingMethods))
    }).catch(() => { if (!cancelled) setMethods([]) })
    return () => { cancelled = true }
  }, [activeFamily])

  return <Sheet><SheetTrigger asChild>{children}</SheetTrigger><SheetContent side="bottom" className="max-h-[90dvh] overflow-y-auto rounded-t-3xl px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]"><SheetHeader className="px-0"><SheetTitle>¿Qué quieres registrar?</SheetTitle></SheetHeader><div className="mx-auto grid w-full max-w-md grid-cols-3 gap-2">{quick.map((item) => {
    const available = !item.method || (methods !== null && (methods.length === 0 || methods.includes(item.method) || (item.method !== 'complementary' && methods.includes('mixed'))))
    const Icon = item.icon
    const style = cn('flex min-h-20 min-w-0 flex-col items-center justify-center gap-2 rounded-2xl px-1 py-3 text-center transition-transform', item.color)
    return available
      ? <SheetClose asChild key={item.label}><NavLink to={item.to} className={cn(style, 'active:scale-95')}><Icon className="size-6" /><span className="text-[11px] font-medium leading-tight text-slate-800">{item.label}</span></NavLink></SheetClose>
      : <div key={item.label} aria-disabled="true" title="Método de alimentación no seleccionado" className={cn(style, 'opacity-40')}><Icon className="size-6" /><span className="text-[11px] font-medium leading-tight text-slate-800">{item.label}</span></div>
  })}</div></SheetContent></Sheet>
}
function MobileMoreSheet({ onSignOut, organizationItems }: { onSignOut: () => void; organizationItems: NavItem[] }) { return <Sheet><SheetTrigger asChild><button className="flex min-w-13 flex-col items-center gap-1 text-[11px] text-muted-foreground"><MoreHorizontal className="size-5" />Más</button></SheetTrigger><SheetContent side="bottom" className="rounded-t-3xl pb-[max(1.25rem,env(safe-area-inset-bottom))]"><SheetHeader><SheetTitle>Más opciones</SheetTitle></SheetHeader><SheetLinkList items={[...main.slice(1), ...organizationItems]} /><SheetClose asChild><Button variant="outline" className="mt-5 w-full justify-start text-destructive hover:text-destructive" onClick={onSignOut}><LogOut />Cerrar sesión</Button></SheetClose></SheetContent></Sheet> }

export function AppLayout() {
  const { logout, user } = useAuth()
  const { activeFamily, families, loading, setActiveFamilyId } = useFamily()
  const navigate = useNavigate()
  const location = useLocation()
  const signOut = async () => { await logout(); navigate('/acceder', { replace: true }) }
  const canManageFamily = activeFamily?.role !== 'caregiver'
  const visibleOrganization = canManageFamily ? organization : organization.filter((item) => item.to === '/app/resumen')
  const current = [...main, ...visibleOrganization].find((item) => item.to === location.pathname)?.label ?? (location.pathname === '/app/resumen' ? 'Resumen' : 'Anyalí')
  if (loading) return <div className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6"><Spinner className="text-primary size-6" /><p className="text-muted-foreground text-sm">Preparando tu espacio familiar…</p></div>
  if (!activeFamily && location.pathname !== '/app/onboarding') return <Navigate to="/app/onboarding" replace />
  if (activeFamily && location.pathname === '/app/onboarding') return <Navigate to="/app" replace />
  if (!canManageFamily && location.pathname.startsWith('/app/organizacion')) return <Navigate to="/app" replace />
  if (location.pathname === '/app/onboarding') return <div className="min-h-dvh bg-muted/20"><header className="flex h-16 items-center justify-between border-b bg-background px-4 sm:px-8"><Brand /><Button variant="ghost" size="sm" onClick={() => void signOut()}>Cerrar sesión</Button></header><main className="p-4 py-8 sm:p-8"><Outlet /></main></div>

  return <div className="min-h-dvh md:grid md:grid-cols-[17rem_1fr]"><aside className="app-sidebar-scroll hidden min-h-dvh overflow-y-auto border-r bg-card p-4 md:flex md:flex-col"><Brand /><div className="mt-8"><p className="text-muted-foreground mb-2 px-3 text-[11px] font-bold uppercase">Cuidado diario</p><LinkList items={main} /><p className="text-muted-foreground mt-6 mb-2 px-3 text-[11px] font-bold uppercase">Organización</p><LinkList items={visibleOrganization} /></div><div className="mt-auto rounded-2xl bg-muted p-3"><p className="text-muted-foreground truncate text-xs">{user?.email}</p><div className="mt-3 flex items-center justify-between"><ThemeToggle /><Button variant="ghost" size="icon" aria-label="Cerrar sesión" onClick={() => void signOut()}><LogOut /></Button></div></div></aside><div className="flex min-w-0 flex-col pb-22 md:pb-0"><header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b bg-background px-4 md:px-8"><div className="flex items-center gap-2 md:hidden"><Sheet><SheetTrigger asChild><Button variant="ghost" size="icon" aria-label="Abrir menú"><Menu /></Button></SheetTrigger><SheetContent side="left" className="w-80 p-4"><Brand /><div className="mt-6"><SheetLinkList items={[...main, ...visibleOrganization]} /></div></SheetContent></Sheet><p className="font-bold">{current}</p></div><label className="hidden md:block"><span className="sr-only">Familia activa</span><select value={activeFamily?.id ?? ''} onChange={(event) => setActiveFamilyId(event.target.value)} className="h-9 rounded-xl border bg-card px-3 text-sm font-semibold">{families.map((family) => <option key={family.id} value={family.id}>{family.name}</option>)}</select></label><div className="md:hidden"><ThemeToggle /></div></header><main className="flex-1 p-4 md:p-8"><Outlet /></main></div><nav className="fixed inset-x-0 bottom-0 z-30 flex h-20 items-end justify-around border-t bg-card px-2 pb-[max(.5rem,env(safe-area-inset-bottom))] md:hidden"><NavLink to={mobile[0].to} end className={({ isActive }) => cn('flex min-w-13 flex-col items-center gap-1 text-[11px]', isActive ? 'text-primary' : 'text-muted-foreground')}><MenuIcon item={mobile[0]} className="size-10" />Inicio</NavLink><NavLink to={mobile[1].to} className={({ isActive }) => cn('flex min-w-13 flex-col items-center gap-1 text-[11px]', isActive ? 'text-primary' : 'text-muted-foreground')}><MenuIcon item={mobile[1]} className="size-10" />Historial</NavLink><RegisterSheet><Button aria-label="Registrar" className="-mt-6 flex size-12 rounded-full shadow-md"><Plus className="size-5" /></Button></RegisterSheet><NavLink to={mobile[2].to} className={({ isActive }) => cn('flex min-w-13 flex-col items-center gap-1 text-[11px]', isActive ? 'text-primary' : 'text-muted-foreground')}><MenuIcon item={mobile[2]} className="size-10" />Resumen</NavLink><MobileMoreSheet onSignOut={() => void signOut()} organizationItems={visibleOrganization} /></nav></div>
}
