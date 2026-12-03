import Dexie, { type EntityTable } from 'dexie'

import type { SyncOperation } from '@/api/schema'

export type SyncState = 'local' | 'pending' | 'synced' | 'conflict'
export type OfflineEntityType = SyncOperation['entityType']

export type LocalRecord = {
  id: string
  familyId: string
  childId?: string
  entityType: OfflineEntityType
  payload: Record<string, unknown>
  syncState: SyncState
  localUpdatedAt: string
  serverUpdatedAt?: string
  deletedAt?: string
}

export type OutboxItem = SyncOperation & {
  attempts: number
  nextAttemptAt: string
}

export type SyncCursor = {
  familyId: string
  cursor: string
  resetAt?: string | null
  updatedAt: string
}

export type SyncConflict = {
  id: string
  familyId: string
  entityId: string
  entityType: OfflineEntityType
  localPayload: Record<string, unknown>
  serverVersion: Record<string, unknown>
  detectedAt: string
}

export type ActiveBreastfeedingSession = {
  id: string
  familyId: string
  childId: string
  startedAt: string
  segments: { id: string; side: 'left' | 'right'; startedAt: string; endedAt: string | null }[]
  note?: string
  updatedAt: string
}

export type ActiveSleepSession = {
  id: string
  familyId: string
  childId: string
  startedAt: string
  location: 'crib' | 'bed' | 'stroller' | 'arms' | 'other'
  note?: string
  updatedAt: string
}

export type Reminder = {
  id: string
  familyId: string
  childId: string
  type: 'feeding' | 'diaper' | 'sleep' | 'custom'
  time: string
  title: string
  enabled: boolean
  lastNotifiedOn?: string
  createdAt: string
}

class AppbbDatabase extends Dexie {
  records!: EntityTable<LocalRecord, 'id'>
  outbox!: EntityTable<OutboxItem, 'operationId'>
  cursors!: EntityTable<SyncCursor, 'familyId'>
  conflicts!: EntityTable<SyncConflict, 'id'>
  activeBreastfeedingSessions!: EntityTable<ActiveBreastfeedingSession, 'id'>
  activeSleepSessions!: EntityTable<ActiveSleepSession, 'id'>
  reminders!: EntityTable<Reminder, 'id'>

  constructor() {
    super('appbb-offline')

    // Todo dato de dominio contiene familyId: no hay tablas globales de familia.
    this.version(1).stores({
      records: '&id, familyId, childId, entityType, syncState, [familyId+entityType], [familyId+childId]',
      outbox: '&operationId, familyId, entityId, entityType, nextAttemptAt, [familyId+nextAttemptAt]',
      cursors: '&familyId',
      conflicts: '&id, familyId, entityId, entityType, detectedAt, [familyId+detectedAt]',
    })

    this.version(2).stores({
      records: '&id, familyId, childId, entityType, syncState, [familyId+entityType], [familyId+childId]',
      outbox: '&operationId, familyId, entityId, entityType, nextAttemptAt, [familyId+nextAttemptAt]',
      cursors: '&familyId',
      conflicts: '&id, familyId, entityId, entityType, detectedAt, [familyId+detectedAt]',
      activeBreastfeedingSessions: '&id, familyId, childId, updatedAt, [familyId+childId]',
    })

    this.version(3).stores({
      records: '&id, familyId, childId, entityType, syncState, [familyId+entityType], [familyId+childId]',
      outbox: '&operationId, familyId, entityId, entityType, nextAttemptAt, [familyId+nextAttemptAt]',
      cursors: '&familyId',
      conflicts: '&id, familyId, entityId, entityType, detectedAt, [familyId+detectedAt]',
      activeBreastfeedingSessions: '&id, familyId, childId, updatedAt, [familyId+childId]',
      activeSleepSessions: '&id, familyId, childId, updatedAt, [familyId+childId]',
    })

    this.version(4).stores({
      records: '&id, familyId, childId, entityType, syncState, [familyId+entityType], [familyId+childId]',
      outbox: '&operationId, familyId, entityId, entityType, nextAttemptAt, [familyId+nextAttemptAt]',
      cursors: '&familyId', conflicts: '&id, familyId, entityId, entityType, detectedAt, [familyId+detectedAt]',
      activeBreastfeedingSessions: '&id, familyId, childId, updatedAt, [familyId+childId]', activeSleepSessions: '&id, familyId, childId, updatedAt, [familyId+childId]',
      reminders: '&id, familyId, childId, enabled, [familyId+childId]',
    })
  }
}

export const db = new AppbbDatabase()

/** Se ejecuta al cerrar sesión; nunca se mezclan registros entre usuarios. */
export async function clearLocalData() {
  await db.transaction('rw', [db.records, db.outbox, db.cursors, db.conflicts, db.activeBreastfeedingSessions, db.activeSleepSessions, db.reminders], async () => {
    await Promise.all([db.records.clear(), db.outbox.clear(), db.cursors.clear(), db.conflicts.clear(), db.activeBreastfeedingSessions.clear(), db.activeSleepSessions.clear(), db.reminders.clear()])
  })
}
