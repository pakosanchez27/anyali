import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Check, CircleX, Eye, EyeOff, Heart, MailCheck, Moon, ShieldCheck, UsersRound } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'

import { ApiClientError, api } from '@/api/client'
import { useAuth } from '@/auth/auth-provider'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatDateTime } from '@/lib/dates'

function AuthCard({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <Card className="w-full max-w-md"><CardHeader><CardTitle className="text-xl">{title}</CardTitle><CardDescription>{description}</CardDescription></CardHeader><CardContent>{children}</CardContent></Card>
}

function FormError({ error }: { error: string | null }) {
  return error ? <p role="alert" className="text-destructive rounded-md bg-destructive/10 px-3 py-2 text-sm">{error}</p> : null
}

function PasswordInput({ id, value, onChange, autoComplete = 'new-password' }: { id: string; value: string; onChange: (value: string) => void; autoComplete?: string }) {
  const [visible, setVisible] = useState(false)
  return <div className="relative"><Input id={id} type={visible ? 'text' : 'password'} value={value} onChange={(event) => onChange(event.target.value)} autoComplete={autoComplete} className="pr-11" required /><Button type="button" variant="ghost" size="icon" className="absolute top-0 right-0 h-11 w-11" aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'} onClick={() => setVisible((current) => !current)}>{visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}</Button></div>
}

function passwordRules(password: string) {
  return [password.length >= 12, /[A-Z]/.test(password), /[a-z]/.test(password), /\d/.test(password)]
}

function PasswordRules({ password }: { password: string }) {
  const rules = passwordRules(password)
  const labels = ['12 caracteres', 'Una mayúscula', 'Una minúscula', 'Un número']
  return <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs" aria-live="polite">{labels.map((label, index) => <li key={label} className={rules[index] ? 'flex items-center gap-1 text-emerald-600 dark:text-emerald-400' : 'text-destructive flex items-center gap-1'}>{rules[index] ? <Check className="size-3" aria-hidden="true" /> : <CircleX className="size-3" aria-hidden="true" />}{label}</li>)}</ul>
}

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError(null); setSubmitting(true)
    try { await login({ email, password }); navigate(params.get('returnTo') ?? '/app', { replace: true }) }
    catch (reason) { setError(reason instanceof ApiClientError ? reason.message : 'No pudimos iniciar sesión. Inténtalo de nuevo.') }
    finally { setSubmitting(false) }
  }

  return <div className="grid w-full max-w-5xl overflow-hidden rounded-[2rem] border bg-card shadow-[0_16px_40px_rgb(52_50_71_/_10%)] lg:grid-cols-[.9fr_1.1fr]"><section className="bg-[var(--primary-light)] hidden flex-col justify-between p-9 lg:flex"><div><p className="text-primary text-sm font-bold tracking-wide">CUIDADO EN EQUIPO</p><h1 className="mt-3 max-w-sm text-4xl font-bold leading-tight">Cada pequeño momento cuenta.</h1><p className="text-muted-foreground mt-4 max-w-sm text-sm leading-6">Registra lo importante y compártelo con quienes acompañan el cuidado de tu bebé.</p></div><div className="grid gap-3"><p className="flex items-center gap-3 text-sm font-semibold"><span className="bg-card text-primary flex size-9 items-center justify-center rounded-full"><Heart className="size-4" /></span>Registros sencillos y privados</p><p className="flex items-center gap-3 text-sm font-semibold"><span className="bg-card text-primary flex size-9 items-center justify-center rounded-full"><Moon className="size-4" /></span>Información disponible sin conexión</p><p className="flex items-center gap-3 text-sm font-semibold"><span className="bg-card text-primary flex size-9 items-center justify-center rounded-full"><UsersRound className="size-4" /></span>Hecho para cuidar en familia</p></div></section><section className="p-6 sm:p-10"><div className="mx-auto max-w-sm"><p className="text-primary text-sm font-bold">HOLA DE NUEVO</p><h1 className="mt-2 text-3xl font-bold tracking-tight">Bienvenida a Anyalí</h1><p className="text-muted-foreground mt-2 text-sm leading-6">Accede para consultar y registrar el cuidado de tu familia.</p><form className="mt-7 grid gap-4" onSubmit={(event) => void submit(event)}><FormError error={error} /><div className="grid gap-2"><Label htmlFor="email">Correo electrónico</Label><Input id="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required /></div><div className="grid gap-2"><div className="flex justify-between gap-3"><Label htmlFor="password">Contraseña</Label><Link to="/olvido-contrasena" className="text-primary text-xs font-medium hover:underline">¿La olvidaste?</Link></div><PasswordInput id="password" value={password} onChange={setPassword} autoComplete="current-password" /></div><Button type="submit" className="mt-1 h-11 w-full" disabled={submitting}>{submitting ? 'Accediendo…' : 'Acceder a mi cuenta'}</Button><p className="text-muted-foreground text-center text-sm">¿Aún no tienes cuenta? <Link to="/registro" className="text-primary font-semibold hover:underline">Crear cuenta</Link></p></form></div></section></div>
}

export function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [name, setName] = useState('')
  const [email, setEmail] = useState(() => params.get('email') ?? '')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const strongPassword = passwordRules(password).every(Boolean)

  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError(null)
    if (!strongPassword) { setError('Crea una contraseña que cumpla los requisitos.'); return }
    if (password !== confirmation) { setError('Las contraseñas no coinciden.'); return }
    setSubmitting(true)
    try { await register({ displayName: name, email, password, passwordConfirmation: confirmation }); navigate('/app', { replace: true }) }
    catch (reason) { setError(reason instanceof ApiClientError ? reason.message : 'No pudimos crear la cuenta.') }
    finally { setSubmitting(false) }
  }

  return <AuthCard title="Crea tu cuenta" description="Empieza a registrar el cuidado de tu familia de forma privada."><form className="grid gap-4" onSubmit={(event) => void submit(event)}><FormError error={error} /><div className="grid gap-2"><Label htmlFor="name">Tu nombre</Label><Input id="name" value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" minLength={2} required /></div><div className="grid gap-2"><Label htmlFor="register-email">Correo electrónico</Label><Input id="register-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required /></div><div className="grid gap-2"><Label htmlFor="register-password">Contraseña</Label><PasswordInput id="register-password" value={password} onChange={setPassword} /><PasswordRules password={password} /></div><div className="grid gap-2"><Label htmlFor="confirmation">Repite la contraseña</Label><PasswordInput id="confirmation" value={confirmation} onChange={setConfirmation} autoComplete="new-password" /></div><Button type="submit" className="w-full" disabled={submitting}>{submitting ? 'Creando cuenta…' : 'Crear cuenta'}</Button><p className="text-muted-foreground text-center text-sm">¿Ya tienes cuenta? <Link to="/acceder" className="text-primary font-medium hover:underline">Acceder</Link></p></form></AuthCard>
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const submit = async (event: FormEvent) => { event.preventDefault(); setSubmitting(true); await api.forgotPassword({ email }); setSent(true); setSubmitting(false) }
  return <AuthCard title="Recupera tu acceso" description="Te enviaremos un enlace si existe una cuenta con ese correo.">{sent ? <div className="grid gap-4 text-center"><MailCheck className="text-primary mx-auto size-10" /><p className="text-sm">Revisa tu correo y sigue el enlace para elegir una nueva contraseña.</p><Button asChild variant="outline"><Link to="/acceder">Volver a acceder</Link></Button></div> : <form className="grid gap-4" onSubmit={(event) => void submit(event)}><div className="grid gap-2"><Label htmlFor="forgot-email">Correo electrónico</Label><Input id="forgot-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required /></div><Button type="submit" disabled={submitting}>{submitting ? 'Enviando…' : 'Enviar enlace'}</Button><Link to="/acceder" className="text-primary text-center text-sm font-medium hover:underline">Volver a acceder</Link></form>}</AuthCard>
}

export function ResetPasswordPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [email, setEmail] = useState(params.get('email') ?? '')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError(null)
    if (!passwordRules(password).every(Boolean) || password !== confirmation) { setError('Comprueba los requisitos y que las contraseñas coincidan.'); return }
    setSubmitting(true)
    try { await api.resetPassword({ token: params.get('token') ?? '', email, password, passwordConfirmation: confirmation }); toast.success('Contraseña actualizada'); navigate('/acceder', { replace: true }) }
    catch (reason) { setError(reason instanceof ApiClientError ? reason.message : 'No fue posible restablecer la contraseña.') }
    finally { setSubmitting(false) }
  }
  return <AuthCard title="Elige una nueva contraseña" description="Usa una contraseña distinta de las que ya utilizas."><form className="grid gap-4" onSubmit={(event) => void submit(event)}><FormError error={error} /><div className="grid gap-2"><Label htmlFor="reset-email">Correo electrónico</Label><Input id="reset-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></div><div className="grid gap-2"><Label htmlFor="reset-password">Nueva contraseña</Label><PasswordInput id="reset-password" value={password} onChange={setPassword} /><PasswordRules password={password} /></div><div className="grid gap-2"><Label htmlFor="reset-confirmation">Repite la contraseña</Label><PasswordInput id="reset-confirmation" value={confirmation} onChange={setConfirmation} /></div><Button type="submit" disabled={submitting}>{submitting ? 'Guardando…' : 'Guardar contraseña'}</Button></form></AuthCard>
}

export function VerifyEmailPage() {
  const [sending, setSending] = useState(false)
  const resend = async () => { setSending(true); await api.resendVerification(); setSending(false); toast.success('Correo enviado', { description: 'Revisa tu bandeja de entrada y spam.' }) }
  return <AuthCard title="Verifica tu correo" description="Antes de invitar a otros cuidadores, confirma que este correo es tuyo."><div className="grid gap-5 text-center"><ShieldCheck className="text-primary mx-auto size-12" /><p className="text-muted-foreground text-sm">Enviamos un enlace de verificación. También puedes solicitar otro correo si no lo encuentras.</p><Button onClick={() => void resend()} disabled={sending}>{sending ? 'Enviando…' : 'Reenviar correo'}</Button><Button asChild variant="outline"><Link to="/app/onboarding">Continuar con la configuración</Link></Button></div></AuthCard>
}

export function SessionsPage() {
  const [sessions, setSessions] = useState<{ id: string; deviceName: string; ipAddress: string; lastActiveAt: string; current: boolean }[]>([])
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    const load = async () => { const response = await api.listSessions(); setSessions(response.data); setLoaded(true) }
    void load()
  }, [])
  const revoke = async (id: string) => { await api.revokeSession(id); setSessions((current) => current.filter((session) => session.id !== id)); toast.success('Sesión cerrada') }
  return <div className="mx-auto max-w-2xl space-y-6"><div><p className="text-muted-foreground text-sm">Seguridad</p><h1 className="text-3xl font-semibold tracking-tight">Sesiones activas</h1></div><Card><CardContent className="divide-y p-0">{!loaded ? <p className="text-muted-foreground p-4 text-sm">Cargando sesiones…</p> : sessions.map((session) => <div key={session.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-medium">{session.deviceName} {session.current ? <span className="text-primary text-xs">· Este dispositivo</span> : null}</p><p className="text-muted-foreground text-sm">{session.ipAddress} · Activa {formatDateTime(session.lastActiveAt)}</p></div>{session.current ? null : <Button variant="outline" size="sm" onClick={() => void revoke(session.id)}>Cerrar sesión</Button>}</div>)}</CardContent></Card></div>
}
