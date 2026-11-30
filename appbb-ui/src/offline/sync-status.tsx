import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Cloud, CloudOff, RefreshCw, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { db } from '@/offline/db'
import { startAutoSync, syncFamily } from '@/offline/sync'

export function SyncStatus({ familyId }: { familyId: string }) {
  const [online, setOnline] = useState(() => navigator.onLine)
  const [syncing, setSyncing] = useState(false)
  const pending = useLiveQuery(() => db.outbox.where('familyId').equals(familyId).count(), [familyId], 0)
  const conflicts = useLiveQuery(() => db.conflicts.where('familyId').equals(familyId).count(), [familyId], 0)

  useEffect(() => {
    const updateOnline = () => setOnline(navigator.onLine)
    window.addEventListener('online', updateOnline)
    window.addEventListener('offline', updateOnline)
    const stop = startAutoSync(familyId)
    return () => {
      window.removeEventListener('online', updateOnline)
      window.removeEventListener('offline', updateOnline)
      stop()
    }
  }, [familyId])

  const syncNow = async () => {
    if (!online) {
      toast.warning('Sin conexión', { description: 'Los cambios se enviarán cuando vuelva la red.' })
      return
    }
    setSyncing(true)
    await syncFamily(familyId)
    setSyncing(false)
  }

  if (conflicts > 0) {
    return <Badge variant="destructive" className="gap-1"><TriangleAlert className="size-3" /> {conflicts} conflicto{conflicts === 1 ? '' : 's'}</Badge>
  }

  if (!online) {
    return <Badge variant="secondary" className="gap-1"><CloudOff className="size-3" /> Sin conexión{pending ? ` · ${pending} pendiente${pending === 1 ? '' : 's'}` : ''}</Badge>
  }

  if (pending > 0) {
    return (
      <Button variant="outline" size="sm" className="h-7 gap-1 text-xs" onClick={() => void syncNow()} disabled={syncing}>
        <RefreshCw className={syncing ? 'size-3 animate-spin' : 'size-3'} />
        {syncing ? 'Sincronizando…' : `${pending} pendiente${pending === 1 ? '' : 's'}`}
      </Button>
    )
  }

  return <Badge variant="secondary" className="gap-1"><Cloud className="size-3" /> Sincronizado</Badge>
}
