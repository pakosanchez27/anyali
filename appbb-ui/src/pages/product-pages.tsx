import { useState, type FormEvent } from 'react'
import { Baby, Building2, LockKeyhole, Plus, Rocket, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { ApiClientError, api } from '@/api/client'
import { useAuth } from '@/auth/auth-provider'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useFamily } from '@/family/family-provider'
import { uuidv7 } from '@/offline/uuid'

export function PlansPage(){return <div className="mx-auto max-w-4xl space-y-6"><div><p className="text-muted-foreground text-sm">Suscripción</p><h1 className="text-3xl font-semibold">Planes y facturación</h1></div><div className="grid gap-4 md:grid-cols-3">{[['Esencial','Registro diario para una familia'],['Familia','Más cuidadores y reportes'],['Profesional','Funciones ampliadas']].map(([name,detail],index)=><Card key={name} className={index===1?'border-primary shadow-md':''}><CardHeader><CardTitle>{name}</CardTitle><CardDescription>{detail}</CardDescription></CardHeader><CardContent><p className="mb-4 text-sm">Los límites y el periodo de prueba se mostrarán antes de cualquier cambio.</p><Button className="w-full" variant={index===1?'default':'outline'}>Elegir plan</Button></CardContent></Card>)}</div><Card><CardContent className="p-4 text-sm">El pago se realizará únicamente en un checkout hospedado. Anyalí nunca solicita números de tarjeta dentro de la app.</CardContent></Card></div>}
export function AdminPage(){return <div className="mx-auto max-w-4xl space-y-6"><div><p className="text-muted-foreground text-sm">Operación interna</p><h1 className="text-3xl font-semibold">Administración SaaS</h1></div><Card className="border-primary/20 bg-primary/5"><CardContent className="flex gap-3 p-4 text-sm"><Building2 className="text-primary size-5"/>Los datos clínicos no se muestran en este panel. Toda acción administrativa requiere auditoría y motivo.</CardContent></Card><div className="grid gap-4 sm:grid-cols-3">{[['Familias','—'],['Suscripciones','—'],['Alertas','—']].map(([label,value])=><Card key={label}><CardContent className="p-4"><p className="text-muted-foreground text-sm">{label}</p><p className="text-2xl font-semibold">{value}</p></CardContent></Card>)}</div></div>}
export function PrivacyPage(){const [consent,setConsent]=useState(false);return <div className="mx-auto max-w-3xl space-y-6"><div><p className="text-muted-foreground text-sm">Control de datos</p><h1 className="text-3xl font-semibold">Privacidad y consentimiento</h1></div><Card><CardHeader><CardTitle className="flex gap-2 text-base"><LockKeyhole className="size-4"/>Consentimiento informado</CardTitle><CardDescription>Versión 1.0 · tratamiento de datos de la familia y perfiles infantiles.</CardDescription></CardHeader><CardContent className="space-y-4"><p className="text-sm">Puedes consultar, rectificar, exportar o solicitar la eliminación de tus datos. Las políticas legales deben validarse antes de producción.</p><label className="flex gap-2 text-sm"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>He leído y acepto el aviso de privacidad.</label><Button disabled={!consent}>Guardar consentimiento</Button></CardContent></Card><Card><CardContent className="flex flex-wrap gap-2 p-4"><Button variant="outline">Exportar mis datos</Button><Button variant="outline">Solicitar rectificación</Button><Button variant="destructive">Solicitar eliminación</Button></CardContent></Card></div>}
type ChildDraft = { id: string; name: string; birthDate: string; sex: 'female' | 'male' | 'intersex' | 'undisclosed' | null }
const newChild = (): ChildDraft => ({ id: uuidv7(), name: '', birthDate: new Date().toISOString().slice(0, 10), sex: null })

export function OnboardingPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { activeFamily, refreshFamilies, setActiveFamilyId } = useFamily()
  const [familyName, setFamilyName] = useState(() => user?.displayName ? `Familia de ${user.displayName}` : '')
  const [countryCode, setCountryCode] = useState('MX')
  const [children, setChildren] = useState<ChildDraft[]>([newChild()])
  const [saving, setSaving] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const profiles = children.filter((child) => child.name.trim())
    if (!familyName.trim() || profiles.length === 0) {
      toast.error('Escribe el nombre de tu familia y al menos un perfil infantil.')
      return
    }

    setSaving(true)
    try {
      const family = activeFamily ?? await api.createFamily({
        id: uuidv7(),
        name: familyName.trim(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Mexico_City',
        countryCode,
      })
      await Promise.all(profiles.map((child) => api.createChild(family.id, {
        id: child.id,
        name: child.name.trim(),
        birthDate: child.birthDate,
        sex: child.sex,
        feedingMethods: ['breastfeeding'],
        activeModules: ['breastfeeding', 'diaper', 'sleep', 'growth'],
        preferences: { weightUnit: 'kg', lengthUnit: 'cm', timeFormat: 'h24' },
      })))
      await refreshFamilies()
      setActiveFamilyId(family.id)
      toast.success('Tu familia y sus perfiles están listos.')
      navigate('/app', { replace: true })
    } catch (reason) {
      const fieldErrors = reason instanceof ApiClientError ? Object.values(reason.fields ?? {}).flat().join(' ') : ''
      toast.error(fieldErrors || 'No pudimos guardar la configuración. Revisa los datos e inténtalo de nuevo.')
    } finally {
      setSaving(false)
    }
  }

  return <div className="mx-auto max-w-3xl space-y-6"><div><p className="text-muted-foreground text-sm">Primeros pasos</p><h1 className="text-3xl font-semibold">Configuremos el cuidado de tu familia</h1><p className="text-muted-foreground mt-2">Agrega los datos básicos de tu bebé o de todos los bebés que cuidas. Podrás completar o editar cualquier dato después.</p></div><Card><CardHeader><CardTitle className="flex items-center gap-2"><Rocket className="size-5" />Empecemos por lo esencial</CardTitle><CardDescription>Esta información crea tu espacio privado y los perfiles infantiles.</CardDescription></CardHeader><CardContent><form className="grid gap-7" onSubmit={(event) => void submit(event)}><fieldset className="grid gap-4"><legend className="font-semibold">Tu familia</legend><div className="grid gap-4 sm:grid-cols-2"><div className="grid gap-2"><Label htmlFor="onboarding-family">Nombre de la familia</Label><Input id="onboarding-family" value={familyName} onChange={(event) => setFamilyName(event.target.value)} placeholder="Ej. Familia García" required /></div><div className="grid gap-2"><Label htmlFor="onboarding-country">País</Label><select id="onboarding-country" value={countryCode} onChange={(event) => setCountryCode(event.target.value)} className="h-10 rounded-xl border bg-background px-3 text-sm"><option value="MX">México</option><option value="US">Estados Unidos</option><option value="ES">España</option><option value="CO">Colombia</option><option value="AR">Argentina</option><option value="CL">Chile</option></select></div></div></fieldset><fieldset className="grid gap-4"><legend className="font-semibold">Perfiles infantiles</legend><p className="text-muted-foreground text-sm">Puedes registrar uno o varios bebés ahora.</p><div className="grid gap-4">{children.map((child, index) => <div key={child.id} className="grid gap-4 rounded-2xl border bg-muted/30 p-4 sm:grid-cols-[1fr_11rem_9rem_auto]"><div className="grid gap-2"><Label htmlFor={`child-name-${child.id}`}>Nombre {index + 1}</Label><Input id={`child-name-${child.id}`} value={child.name} onChange={(event) => setChildren((current) => current.map((item) => item.id === child.id ? { ...item, name: event.target.value } : item))} placeholder="Nombre del bebé" required={index === 0} /></div><div className="grid gap-2"><Label htmlFor={`child-birth-${child.id}`}>Nacimiento</Label><Input id={`child-birth-${child.id}`} type="date" value={child.birthDate} max={new Date().toISOString().slice(0, 10)} onChange={(event) => setChildren((current) => current.map((item) => item.id === child.id ? { ...item, birthDate: event.target.value } : item))} required={index === 0} /></div><div className="grid gap-2"><Label htmlFor={`child-sex-${child.id}`}>Sexo (opcional)</Label><select id={`child-sex-${child.id}`} value={child.sex ?? ''} onChange={(event) => setChildren((current) => current.map((item) => item.id === child.id ? { ...item, sex: event.target.value as ChildDraft['sex'] } : item))} className="h-10 rounded-xl border bg-background px-3 text-sm"><option value="">Prefiero omitirlo</option><option value="female">Niña</option><option value="male">Niño</option><option value="intersex">Intersexual</option><option value="undisclosed">No especificar</option></select></div>{children.length > 1 ? <Button type="button" variant="ghost" size="icon" className="self-end text-destructive hover:text-destructive" aria-label="Eliminar perfil" onClick={() => setChildren((current) => current.filter((item) => item.id !== child.id))}><Trash2 /></Button> : <Baby className="text-primary self-end size-9" />}</div>)}</div><Button type="button" variant="outline" className="w-full sm:w-fit" onClick={() => setChildren((current) => [...current, newChild()])}><Plus />Agregar otro bebé</Button></fieldset><div className="flex flex-wrap justify-end gap-3"><Button type="submit" disabled={saving}>{saving ? 'Guardando configuración…' : 'Crear mi espacio familiar'}</Button></div></form></CardContent></Card></div>
}
