import { useEffect, useState, type FormEvent } from 'react'
import { MailPlus, ShieldCheck, Trash2, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'

import { api } from '@/api/client'
import type { Child, FamilyMember } from '@/api/schema'
import { LoadingState } from '@/components/feedback-states'
import { FormDialog } from '@/components/form-dialog'
import { useFamily } from '@/family/family-provider'
import { syncFamily } from '@/offline/sync'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

export function FamilyPage() {
  const { activeFamily, families, setActiveFamilyId, replaceFamily } = useFamily()
  const [members, setMembers] = useState<FamilyMember[]>([])
  const [children, setChildren] = useState<Child[]>([])
  const [loading, setLoading] = useState(true)
  const [name, setName] = useState('')
  const [timezone, setTimezone] = useState('')
  const [countryCode, setCountryCode] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<'admin' | 'caregiver'>('caregiver')
  const [saving, setSaving] = useState(false)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)
  const [resetting, setResetting] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!activeFamily) { setLoading(false); return }
      setLoading(true)
      const [membersResponse, childrenResponse] = await Promise.all([api.listFamilyMembers(activeFamily.id), api.listChildren(activeFamily.id)])
      if (!cancelled) {
        setMembers(membersResponse.data)
        setChildren(childrenResponse.data)
        setName(activeFamily.name)
        setTimezone(activeFamily.timezone)
        setCountryCode(activeFamily.countryCode)
        setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [activeFamily])

  if (!activeFamily) return <p className="text-muted-foreground">No tienes una familia activa.</p>

  const saveFamily = async (event: FormEvent) => {
    event.preventDefault(); setSaving(true)
    try {
      const updated = await api.updateFamily(activeFamily.id, { name, timezone, countryCode: countryCode.toUpperCase() })
      replaceFamily(updated)
      toast.success('Familia actualizada')
    } finally { setSaving(false) }
  }

  const invite = async (event: FormEvent) => {
    event.preventDefault()
    const member = await api.inviteFamilyMember(activeFamily.id, { email: inviteEmail, role: inviteRole, childIds: children.map(({ id }) => id) })
    setMembers((current) => [...current, member]); setInviteEmail(''); setInviteOpen(false); toast.success('Invitación enviada')
  }

  const setRole = async (member: FamilyMember, role: FamilyMember['role']) => {
    const updated = await api.updateFamilyMember(activeFamily.id, member.id, { role })
    setMembers((current) => current.map((item) => item.id === updated.id ? updated : item))
    toast.success('Rol actualizado')
  }

  const remove = async (member: FamilyMember) => {
    await api.removeFamilyMember(activeFamily.id, member.id)
    setMembers((current) => current.filter((item) => item.id !== member.id))
    toast.success(member.status === 'invited' ? 'Invitación revocada' : 'Miembro eliminado')
  }

  const updatePermission = async (member: FamilyMember, child: Child, canView: boolean) => {
    await api.updateChildPermission(activeFamily.id, child.id, member.id, { canView, canCreate: canView, canEdit: canView })
    setMembers((current) => current.map((item) => item.id === member.id ? { ...item, childIds: canView ? [...new Set([...item.childIds, child.id])] : item.childIds.filter((id) => id !== child.id) } : item))
    toast.success('Permiso actualizado')
  }

  const resetRecords = async () => {
    setResetting(true)
    try {
      await api.resetFamilyRecords(activeFamily.id)
      await syncFamily(activeFamily.id)
      setResetOpen(false)
      toast.success('Información restablecida')
    } catch {
      toast.error('No se pudo restablecer la información. Inténtalo de nuevo.')
    } finally {
      setResetting(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-muted-foreground text-sm">Configuración</p>
          <h1 className="text-3xl font-semibold tracking-tight">Familia y cuidadores</h1>
        </div>
        <label className="grid gap-1 text-sm font-medium">
          <span className="sr-only">Cambiar familia</span>
          <select value={activeFamily.id} onChange={(event) => setActiveFamilyId(event.target.value)} className="bg-background h-10 rounded-md border px-3">
            {families.map((family) => <option key={family.id} value={family.id}>{family.name}</option>)}
          </select>
        </label>
      </div>

      <Tabs defaultValue="family">
        <TabsList>
          <TabsTrigger value="family">Familia</TabsTrigger>
          <TabsTrigger value="members">Cuidadores <Badge variant="secondary" className="ml-1 px-1.5">{members.length}</Badge></TabsTrigger>
        </TabsList>

        <TabsContent value="family" className="mt-5 space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Datos de la familia</CardTitle>
              <CardDescription>La zona horaria determina a qué día pertenecen los registros.</CardDescription>
            </CardHeader>
            <CardContent>
              <form className="grid gap-4" onSubmit={(event) => void saveFamily(event)}>
                <div className="grid gap-2"><Label htmlFor="family-name">Nombre</Label><Input id="family-name" value={name} onChange={(event) => setName(event.target.value)} required /></div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="grid gap-2 text-sm font-medium">Zona horaria<Input value={timezone} onChange={(event) => setTimezone(event.target.value)} placeholder="America/Mexico_City" required /></label>
                  <label className="grid gap-2 text-sm font-medium">País (ISO)<Input value={countryCode} maxLength={2} onChange={(event) => setCountryCode(event.target.value)} required /></label>
                </div>
                <p className="text-muted-foreground text-xs">Cambiar la zona horaria afecta a los cortes diarios, pero nunca modifica horas históricas.</p>
                <Button type="submit" className="w-fit" disabled={saving}>{saving ? 'Guardando…' : 'Guardar cambios'}</Button>
              </form>
            </CardContent>
          </Card>

          {activeFamily.role !== 'caregiver' ? (
            <Card className="border-destructive/30">
              <CardHeader>
                <CardTitle className="text-base">Zona de peligro</CardTitle>
                <CardDescription>Elimina todos los registros de cuidado de la familia de una sola vez.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-muted-foreground text-sm">Se conservan los perfiles de los niños, la familia y los cuidadores.</p>
                <Button variant="destructive" className="w-full sm:w-auto" onClick={() => setResetOpen(true)}>
                  <Trash2 />
                  Restablecer información
                </Button>
              </CardContent>
            </Card>
          ) : null}
        </TabsContent>

        <TabsContent value="members" className="mt-5 space-y-5">
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setInviteOpen(true)}><MailPlus />Invitar cuidador</Button>
          </div>

          <FormDialog open={inviteOpen} onOpenChange={setInviteOpen} title="Invitar cuidador" description="Las invitaciones pueden limitarse por niño después de crearlas.">
            <form className="grid gap-3" onSubmit={(event) => void invite(event)}>
              <label className="grid gap-1 text-sm">Correo electrónico<Input type="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} placeholder="correo@ejemplo.com" required /></label>
              <label className="grid gap-1 text-sm">Rol
                <select value={inviteRole} onChange={(event) => setInviteRole(event.target.value as 'admin' | 'caregiver')} className="h-10 rounded-md border bg-background px-3 text-sm">
                  <option value="caregiver">Cuidador</option>
                  <option value="admin">Administrador</option>
                </select>
              </label>
              <Button type="submit" className="w-fit"><MailPlus />Enviar invitación</Button>
            </form>
          </FormDialog>

          {loading ? <LoadingState label="Cargando cuidadores…" /> : (
            <div className="space-y-3">
              {members.map((member) => (
                <Card key={member.id}>
                  <CardContent className="space-y-4 pt-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-medium">{member.displayName ?? member.email}</p>
                        <p className="text-muted-foreground text-sm">{member.displayName ? member.email : 'Invitación pendiente'}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={member.status === 'active' ? 'secondary' : 'outline'}>{member.status === 'active' ? 'Activo' : 'Invitado'}</Badge>
                        {member.role === 'owner' ? <Badge>Propietario</Badge> : (
                          <select aria-label={`Rol de ${member.email}`} value={member.role} onChange={(event) => void setRole(member, event.target.value as FamilyMember['role'])} className="h-8 rounded-md border bg-background px-2 text-xs">
                            <option value="admin">Administrador</option>
                            <option value="caregiver">Cuidador</option>
                          </select>
                        )}
                        <Button variant="ghost" size="icon-sm" aria-label={`Eliminar ${member.email}`} onClick={() => void remove(member)} disabled={member.role === 'owner'}><Trash2 className="size-4" /></Button>
                      </div>
                    </div>
                    {member.role === 'caregiver' ? (
                      <div className="border-t pt-3">
                        <p className="mb-2 flex items-center gap-2 text-sm font-medium"><ShieldCheck className="size-4" />Acceso por niño</p>
                        <div className="flex flex-wrap gap-x-4 gap-y-2">
                          {children.map((child) => (
                            <label key={child.id} className="flex min-h-11 items-center gap-2 text-sm">
                              <input type="checkbox" checked={member.childIds.includes(child.id)} onChange={(event) => void updatePermission(member, child, event.target.checked)} />{child.name}
                            </label>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <TriangleAlert className="text-destructive size-5 shrink-0" />
              ¿Restablecer toda la información?
            </DialogTitle>
            <DialogDescription>
              Se eliminarán todos los registros de cuidado de la familia: tomas, pañales, sueño, crecimiento, salud, desarrollo y más, incluidos los pendientes de sincronizar. Esta acción no se puede deshacer y se aplicará en todos los dispositivos.
            </DialogDescription>
          </DialogHeader>
          <p className="text-sm font-medium">Los perfiles de los niños, la familia y los cuidadores se conservan.</p>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" disabled={resetting}>Cancelar</Button>
            </DialogClose>
            <Button variant="destructive" onClick={() => void resetRecords()} disabled={resetting}>
              {resetting ? 'Eliminando…' : 'Sí, eliminar todo'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
