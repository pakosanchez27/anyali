import type { ComponentType, ReactNode } from 'react'
import { Apple, BarChart3, Droplets, HeartPulse, Home, List, LogOut, Menu, Moon, MoreHorizontal, Plus, Sparkles, Timer, Users } from 'lucide-react'
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'

import { useAuth } from '@/auth/auth-provider'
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
const quick: NavItem[] = [
  { to: '/app/alimentacion?tab=lactancia', label: 'Lactancia', icon: Timer, image: iconPath('lactar.png') },
  { to: '/app/alimentacion?tab=biberones', label: 'Biberón', icon: Apple, image: iconPath('Biberones.png') },
  { to: '/app/rutinas?tab=panales', label: 'Pañal', icon: Droplets, image: iconPath('panales.png') },
  { to: '/app/rutinas?tab=sueno', label: 'Sueño', icon: Moon, image: iconPath('sueno.png') },
  { to: '/app/alimentacion?tab=comidas', label: 'Comidas', icon: Apple, image: iconPath('comidas.png') },
  { to: '/app/salud?tab=observaciones', label: 'Salud', icon: HeartPulse, image: iconPath('salud.png') },
]
const mobile: NavItem[] = [
  { to: '/app', label: 'Inicio', icon: Home, image: iconPath('inicio.png'), end: true },
  { to: '/app/resumen?tab=historial', label: 'Historial', icon: List, image: iconPath('historial.png') },
  { to: '/app/resumen?tab=estadisticas', label: 'Resumen', icon: BarChart3, image: iconPath('estadisticas.png') },
]

function Brand() { return <img src="/img/logoTexto.png" alt="Anyalí" className="h-10 w-auto object-contain" /> }
function MenuIcon({ item, className = 'size-10' }: { item: NavItem; className?: string }) { const Icon = item.icon; return item.image ? <img src={item.image} alt="" className={`${className} shrink-0 object-contain`} /> : <Icon className={className} /> }
function LinkList({ items }: { items: NavItem[] }) { return <nav className="grid gap-2">{items.map((item) => <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => cn('flex min-h-16 items-center gap-4 rounded-2xl px-3 text-sm font-semibold', isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}><MenuIcon item={item} />{item.label}</NavLink>)}</nav> }
function RegisterSheet({ children }: { children: ReactNode }) { return <Sheet><SheetTrigger asChild>{children}</SheetTrigger><SheetContent side="bottom" className="rounded-t-3xl px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]"><SheetHeader className="px-0"><SheetTitle>¿Qué quieres registrar?</SheetTitle></SheetHeader><div className="grid grid-cols-2 gap-3">{quick.map((item) => <SheetClose asChild key={item.to}><NavLink to={item.to} className="bg-muted flex min-h-36 flex-col items-center justify-center rounded-2xl p-4 text-center font-semibold"><MenuIcon item={item} className="mb-3 size-16" />{item.label}</NavLink></SheetClose>)}</div></SheetContent></Sheet> }
function MobileMoreSheet({ onSignOut, organizationItems }: { onSignOut: () => void; organizationItems: NavItem[] }) { return <Sheet><SheetTrigger asChild><button className="flex min-w-13 flex-col items-center gap-1 text-[11px] text-muted-foreground"><MoreHorizontal className="size-5" />Más</button></SheetTrigger><SheetContent side="bottom" className="rounded-t-3xl pb-[max(1.25rem,env(safe-area-inset-bottom))]"><SheetHeader><SheetTitle>Más opciones</SheetTitle></SheetHeader><LinkList items={[...main.slice(1), ...organizationItems]} /><SheetClose asChild><Button variant="outline" className="mt-5 w-full justify-start text-destructive hover:text-destructive" onClick={onSignOut}><LogOut />Cerrar sesión</Button></SheetClose></SheetContent></Sheet> }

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

  return <div className="min-h-dvh md:grid md:grid-cols-[17rem_1fr]"><aside className="app-sidebar-scroll hidden min-h-dvh overflow-y-auto border-r bg-card p-4 md:flex md:flex-col"><Brand /><div className="mt-8"><p className="text-muted-foreground mb-2 px-3 text-[11px] font-bold uppercase">Cuidado diario</p><LinkList items={main} /><p className="text-muted-foreground mt-6 mb-2 px-3 text-[11px] font-bold uppercase">Organización</p><LinkList items={visibleOrganization} /></div><div className="mt-auto rounded-2xl bg-muted p-3"><p className="text-muted-foreground truncate text-xs">{user?.email}</p><div className="mt-3 flex items-center justify-between"><ThemeToggle /><Button variant="ghost" size="icon" aria-label="Cerrar sesión" onClick={() => void signOut()}><LogOut /></Button></div></div></aside><div className="flex min-w-0 flex-col pb-22 md:pb-0"><header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b bg-background px-4 md:px-8"><div className="flex items-center gap-2 md:hidden"><Sheet><SheetTrigger asChild><Button variant="ghost" size="icon" aria-label="Abrir menú"><Menu /></Button></SheetTrigger><SheetContent side="left" className="w-80 p-4"><Brand /><div className="mt-6"><LinkList items={[...main, ...visibleOrganization]} /></div></SheetContent></Sheet><p className="font-bold">{current}</p></div><label className="hidden md:block"><span className="sr-only">Familia activa</span><select value={activeFamily?.id ?? ''} onChange={(event) => setActiveFamilyId(event.target.value)} className="h-9 rounded-xl border bg-card px-3 text-sm font-semibold">{families.map((family) => <option key={family.id} value={family.id}>{family.name}</option>)}</select></label><div className="md:hidden"><ThemeToggle /></div></header><main className="flex-1 p-4 md:p-8"><Outlet /></main></div><nav className="fixed inset-x-0 bottom-0 z-30 flex h-20 items-end justify-around border-t bg-card px-2 pb-[max(.5rem,env(safe-area-inset-bottom))] md:hidden"><NavLink to={mobile[0].to} end className={({ isActive }) => cn('flex min-w-13 flex-col items-center gap-1 text-[11px]', isActive ? 'text-primary' : 'text-muted-foreground')}><MenuIcon item={mobile[0]} className="size-10" />Inicio</NavLink><NavLink to={mobile[1].to} className={({ isActive }) => cn('flex min-w-13 flex-col items-center gap-1 text-[11px]', isActive ? 'text-primary' : 'text-muted-foreground')}><MenuIcon item={mobile[1]} className="size-10" />Historial</NavLink><RegisterSheet><Button aria-label="Registrar" className="-mt-6 flex size-12 rounded-full shadow-md"><Plus className="size-5" /></Button></RegisterSheet><NavLink to={mobile[2].to} className={({ isActive }) => cn('flex min-w-13 flex-col items-center gap-1 text-[11px]', isActive ? 'text-primary' : 'text-muted-foreground')}><MenuIcon item={mobile[2]} className="size-10" />Resumen</NavLink><MobileMoreSheet onSignOut={() => void signOut()} organizationItems={visibleOrganization} /></nav></div>
}
