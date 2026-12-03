import type { SyncState } from '@/offline/db'

/**
 * Une registros locales con los del servidor sin duplicarlos.
 *
 * El registro local se conserva mientras está pendiente o en conflicto (para
 * poder mostrarlo sin conexión), pero cuando ya está sincronizado el servidor
 * es la fuente de verdad y solo se muestra una vez.
 */
export function mergeById<ServerItem extends { id: string }, LocalItem extends { id: string; syncState: SyncState }>(
  serverItems: ServerItem[],
  localItems: LocalItem[],
): Array<ServerItem | LocalItem> {
  const byId = new Map<string, ServerItem | LocalItem>(serverItems.map((item) => [item.id, item]))

  for (const item of localItems) {
    if (item.syncState === 'synced' && byId.has(item.id)) continue
    byId.set(item.id, item)
  }

  return [...byId.values()]
}
