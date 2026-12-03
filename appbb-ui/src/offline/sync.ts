import Dexie from 'dexie'

import { api } from '@/api/client'
import type { SyncOperation } from '@/api/schema'
import { db, type LocalRecord } from '@/offline/db'
import { uuidv7 } from '@/offline/uuid'

const MAX_BATCH_SIZE = 100
const MAX_BACKOFF_MS = 5 * 60 * 1000
const activeSyncs = new Set<string>()

function now() {
  return new Date().toISOString()
}

function retryAt(attempts: number) {
  const delay = Math.min(1_000 * 2 ** attempts, MAX_BACKOFF_MS)
  return new Date(Date.now() + delay).toISOString()
}

function isOnline() {
  return typeof navigator === 'undefined' || navigator.onLine
}

export async function saveLocally(input: Omit<LocalRecord, 'id' | 'syncState' | 'localUpdatedAt'> & { id?: string; action?: 'create' | 'update' | 'void' }) {
  const id = input.id ?? uuidv7()
  const occurredAt = now()
  const { action, ...recordInput } = input
  const record: LocalRecord = { ...recordInput, id, syncState: 'pending', localUpdatedAt: occurredAt }
  const operation: SyncOperation = {
    operationId: uuidv7(),
    familyId: record.familyId,
    entityType: record.entityType,
    entityId: record.id,
    action: action ?? (record.deletedAt ? 'void' : 'create'),
    occurredAt,
    payload: { ...record.payload, ...(record.childId ? { childId: record.childId } : {}) },
  }

  await db.transaction('rw', db.records, db.outbox, async () => {
    await db.records.put(record)
    await db.outbox.put({ ...operation, attempts: 0, nextAttemptAt: occurredAt })
  })

  return record
}

export async function updateLocally(input: Omit<LocalRecord, 'syncState' | 'localUpdatedAt' | 'deletedAt'>) {
  return saveLocally({ ...input, action: 'update' })
}

export async function voidLocally(input: Pick<LocalRecord, 'id' | 'familyId' | 'childId' | 'entityType' | 'payload'>) {
  return saveLocally({ ...input, deletedAt: now(), action: 'void' })
}

async function markRetry(operationId: string) {
  const item = await db.outbox.get(operationId)
  if (!item) return
  const attempts = item.attempts + 1
  await db.outbox.update(operationId, { attempts, nextAttemptAt: retryAt(attempts) })
}

async function applyServerChange(change: SyncOperation) {
  if (change.action === 'void') {
    await db.records.update(change.entityId, { deletedAt: change.occurredAt, syncState: 'synced', serverUpdatedAt: change.occurredAt })
    return
  }

  const current = await db.records.get(change.entityId)
  if (current?.syncState === 'pending') return

  await db.records.put({
    id: change.entityId,
    familyId: change.familyId,
    entityType: change.entityType,
    childId: typeof change.payload.childId === 'string' ? change.payload.childId : current?.childId,
    payload: change.payload,
    syncState: 'synced',
    localUpdatedAt: current?.localUpdatedAt ?? change.occurredAt,
    serverUpdatedAt: change.occurredAt,
  })
}

/** Sincroniza una familia: primero push, después pull. Nunca borra outbox antes de la confirmación. */
export async function syncFamily(familyId: string) {
  if (!isOnline() || activeSyncs.has(familyId)) return
  activeSyncs.add(familyId)

  try {
    const cursor = await db.cursors.get(familyId)
    let pull = await api.pullSyncChanges(familyId, cursor?.cursor)
    const serverResetAt = pull.resetAt ?? null
    const knownResetAt = cursor?.resetAt ?? null

    if (serverResetAt !== knownResetAt && serverResetAt) {
      pull = await api.pullSyncChanges(familyId)
      await db.transaction('rw', [db.records, db.outbox, db.conflicts, db.activeBreastfeedingSessions, db.activeSleepSessions], async () => {
        const cutoff = Date.parse(serverResetAt)
        await db.records.where('familyId').equals(familyId).filter((record) =>
          record.entityType !== 'child' && (record.syncState === 'synced' || Date.parse(record.localUpdatedAt) <= cutoff),
        ).delete()
        await db.outbox.where('familyId').equals(familyId).filter((operation) =>
          operation.entityType !== 'child' && Date.parse(operation.occurredAt) <= cutoff,
        ).delete()
        await db.conflicts.where('familyId').equals(familyId).filter((conflict) =>
          conflict.entityType !== 'child' && Date.parse(conflict.detectedAt) <= cutoff,
        ).delete()
        await db.activeBreastfeedingSessions.where('familyId').equals(familyId).filter((session) => Date.parse(session.updatedAt) <= cutoff).delete()
        await db.activeSleepSessions.where('familyId').equals(familyId).filter((session) => Date.parse(session.updatedAt) <= cutoff).delete()
      })
    }
    await db.transaction('rw', db.records, db.cursors, async () => {
      for (const change of pull.changes) await applyServerChange(change)
      await db.cursors.put({ familyId, cursor: pull.nextCursor, resetAt: serverResetAt, updatedAt: now() })
    })

    const pending = await db.outbox
      .where('[familyId+nextAttemptAt]')
      .between([familyId, Dexie.minKey], [familyId, now()], true, true)
      .limit(MAX_BATCH_SIZE)
      .toArray()

    if (pending.length) {
      const { results } = await api.pushSyncOperations(pending)
      await db.transaction('rw', db.outbox, db.records, db.conflicts, async () => {
        for (const result of results) {
          const operation = pending.find(({ operationId }) => operationId === result.operationId)
          if (!operation) continue

          if (result.status === 'accepted' || result.status === 'already_processed') {
            await db.outbox.delete(operation.operationId)
            await db.records.update(operation.entityId, { syncState: 'synced', serverUpdatedAt: now() })
          } else if (result.status === 'conflict' || result.status === 'rejected') {
            // Un rechazo definitivo no debe reintentarse para siempre: se retira de la cola y se marca para revisión.
            await db.outbox.delete(operation.operationId)
            await db.records.update(operation.entityId, { syncState: 'conflict' })
            await db.conflicts.put({
              id: uuidv7(),
              familyId,
              entityId: operation.entityId,
              entityType: operation.entityType,
              localPayload: operation.payload,
              serverVersion: result.status === 'conflict'
                ? ((result.conflict as { serverVersion?: Record<string, unknown> } | undefined)?.serverVersion ?? {}) as Record<string, unknown>
                : {},
              detectedAt: now(),
            })
          } else {
            await markRetry(operation.operationId)
          }
        }
      })
    }

  } catch {
    const pending = await db.outbox.where('familyId').equals(familyId).toArray()
    await Promise.all(pending.map(({ operationId }) => markRetry(operationId)))
  } finally {
    activeSyncs.delete(familyId)
  }
}

export function startAutoSync(familyId: string) {
  const sync = () => void syncFamily(familyId)
  const interval = window.setInterval(sync, 30_000)
  window.addEventListener('online', sync)
  sync()

  return () => {
    window.clearInterval(interval)
    window.removeEventListener('online', sync)
  }
}
