import type { BottleFeeding, BreastfeedingSession, Child, ComplementaryFeeding, DiaperChange, Family, FamilyMember, GrowthMeasurement, HealthEntry, MilkLot, SleepSession, User } from '@/api/schema'

export const demoUser: User = {
  id: '019ac8bf-6ced-7bda-a31f-62d35c369701',
  email: 'francisco@example.test',
  displayName: 'Francisco Sánchez',
  emailVerifiedAt: '2026-11-25T12:00:00.000Z',
}

export const demoFamily: Family = {
  id: '019ac8bf-6ced-7bda-a31f-62d35c369702',
  name: 'Familia Sánchez',
  timezone: 'America/Mexico_City',
  countryCode: 'MX',
  role: 'owner',
  createdAt: '2026-10-01T12:00:00.000Z',
  updatedAt: '2026-11-25T12:00:00.000Z',
}

export const demoFamilies: Family[] = [
  demoFamily,
  {
    id: '019ac8bf-6ced-7bda-a31f-62d35c369708',
    name: 'Familia Rivera',
    timezone: 'America/Mexico_City',
    countryCode: 'MX',
    role: 'caregiver',
    createdAt: '2026-10-15T12:00:00.000Z',
    updatedAt: '2026-11-18T12:00:00.000Z',
  },
]

export const demoFamilyMembers: FamilyMember[] = [
  { id: '019ac8bf-6ced-7bda-a31f-62d35c369709', familyId: demoFamily.id, email: demoUser.email, displayName: demoUser.displayName, role: 'owner', status: 'active', childIds: [], createdAt: '2026-10-01T12:00:00.000Z' },
  { id: '019ac8bf-6ced-7bda-a31f-62d35c369710', familyId: demoFamily.id, email: 'ana@example.test', displayName: 'Ana Sánchez', role: 'admin', status: 'active', childIds: ['019ac8bf-6ced-7bda-a31f-62d35c369704'], createdAt: '2026-10-02T12:00:00.000Z' },
  { id: '019ac8bf-6ced-7bda-a31f-62d35c369711', familyId: demoFamily.id, email: 'cuidadora@example.test', displayName: null, role: 'caregiver', status: 'invited', childIds: [], createdAt: '2026-11-25T12:00:00.000Z' },
]

export const demoChildren: Child[] = [
  {
    id: '019ac8bf-6ced-7bda-a31f-62d35c369704',
    familyId: demoFamily.id,
    name: 'Emma',
    birthDate: '2026-03-20',
    sex: 'female',
    feedingMethods: ['mixed'],
    activeModules: ['breastfeeding', 'bottle', 'diaper', 'sleep', 'growth'],
    preferences: { weightUnit: 'kg', lengthUnit: 'cm', timeFormat: 'h24' },
    archivedAt: null,
    createdAt: '2026-03-20T12:00:00.000Z',
    updatedAt: '2026-11-25T12:00:00.000Z',
  },
  {
    id: '019ac8bf-6ced-7bda-a31f-62d35c369703',
    familyId: demoFamily.id,
    name: 'Sofía',
    birthDate: '2026-11-05',
    sex: 'female',
    feedingMethods: ['breastfeeding'],
    activeModules: ['breastfeeding', 'diaper', 'sleep'],
    preferences: { weightUnit: 'kg', lengthUnit: 'cm', timeFormat: 'h24' },
    archivedAt: null,
    createdAt: '2026-11-05T12:00:00.000Z',
    updatedAt: '2026-11-25T12:00:00.000Z',
  },
  {
    id: '019ac8bf-6ced-7bda-a31f-62d35c369705',
    familyId: demoFamily.id,
    name: 'Mateo',
    birthDate: '2024-10-01',
    sex: 'male',
    feedingMethods: ['complementary'],
    activeModules: ['diaper', 'sleep', 'growth'],
    preferences: { weightUnit: 'kg', lengthUnit: 'cm', timeFormat: 'h24' },
    archivedAt: null,
    createdAt: '2024-10-01T12:00:00.000Z',
    updatedAt: '2026-11-25T12:00:00.000Z',
  },
]

/** Dataset determinista de 200 tomas: permite construir FE-06 sin Laravel. */
export const demoBreastfeedingSessions: BreastfeedingSession[] = Array.from({ length: 200 }, (_, index) => {
  const endedAt = new Date(Date.UTC(2026, 10, 25, 14, 0, 0) - index * 3 * 60 * 60 * 1000)
  const durationSeconds = 8 * 60 + (index % 14) * 60
  const startedAt = new Date(endedAt.getTime() - durationSeconds * 1000)
  const side = index % 2 === 0 ? 'left' : 'right'
  const id = `019ac8bf-6ced-7bda-a31f-${String(620000000000 + index).slice(-12)}`

  return {
    id,
    childId: demoChildren[0].id,
    startedAt: startedAt.toISOString(),
    endedAt: endedAt.toISOString(),
    segments: [{ id: `${id.slice(0, -1)}9`, side, startedAt: startedAt.toISOString(), endedAt: endedAt.toISOString() }],
    durationSeconds,
    note: index % 9 === 0 ? 'Registro de demostración' : null,
    syncState: 'synced',
    createdAt: endedAt.toISOString(),
    updatedAt: endedAt.toISOString(),
    voidedAt: null,
  }
})

export const demoMilkLots: MilkLot[] = [
  { id: '019ac8bf-6ced-7bda-a31f-62d35c369721', childId: demoChildren[0].id, volumeMl: 180, remainingMl: 120, extractedAt: '2026-11-25T10:00:00.000Z', storage: 'refrigerator', expiresAt: '2026-11-23T10:00:00.000Z', discardedAt: null, discardReason: null, createdAt: '2026-11-25T10:00:00.000Z', updatedAt: '2026-11-25T10:00:00.000Z' },
  { id: '019ac8bf-6ced-7bda-a31f-62d35c369722', childId: demoChildren[0].id, volumeMl: 240, remainingMl: 240, extractedAt: '2026-11-19T16:00:00.000Z', storage: 'freezer', expiresAt: '2027-05-19T16:00:00.000Z', discardedAt: null, discardReason: null, createdAt: '2026-11-19T16:00:00.000Z', updatedAt: '2026-11-19T16:00:00.000Z' },
]

export const demoBottleFeedings: BottleFeeding[] = [
  { id: '019ac8bf-6ced-7bda-a31f-62d35c369723', childId: demoChildren[0].id, type: 'formula', offeredMl: 150, consumedMl: 130, milkLotId: null, occurredAt: '2026-11-25T12:00:00.000Z', note: null, syncState: 'synced', createdAt: '2026-11-25T12:00:00.000Z', updatedAt: '2026-11-25T12:00:00.000Z' },
]

export const demoSleepSessions: SleepSession[] = [
  { id: '019ac8bf-6ced-7bda-a31f-62d35c369724', childId: demoChildren[0].id, startedAt: '2026-11-25T20:30:00.000Z', endedAt: '2026-11-25T02:45:00.000Z', durationSeconds: 22500, location: 'crib', note: null, syncState: 'synced', createdAt: '2026-11-25T02:45:00.000Z', updatedAt: '2026-11-25T02:45:00.000Z' },
  { id: '019ac8bf-6ced-7bda-a31f-62d35c369725', childId: demoChildren[0].id, startedAt: '2026-11-25T14:10:00.000Z', endedAt: '2026-11-25T15:25:00.000Z', durationSeconds: 4500, location: 'stroller', note: 'Siesta durante el paseo.', syncState: 'synced', createdAt: '2026-11-25T15:25:00.000Z', updatedAt: '2026-11-25T15:25:00.000Z' },
]

export const demoGrowthMeasurements: GrowthMeasurement[] = [
  { id: '019ac8bf-6ced-7bda-a31f-62d35c369726', childId: demoChildren[0].id, weightGrams: 7800, lengthMm: 675, headCircumferenceMm: 430, measuredAt: '2026-11-18T16:00:00.000Z', note: 'Control mensual.', syncState: 'synced', createdAt: '2026-11-18T16:00:00.000Z', updatedAt: '2026-11-18T16:00:00.000Z' },
  { id: '019ac8bf-6ced-7bda-a31f-62d35c369727', childId: demoChildren[0].id, weightGrams: 7500, lengthMm: 660, headCircumferenceMm: 425, measuredAt: '2026-10-18T16:00:00.000Z', note: null, syncState: 'synced', createdAt: '2026-10-18T16:00:00.000Z', updatedAt: '2026-10-18T16:00:00.000Z' },
]

export const demoDiaperChanges: DiaperChange[] = [
  { id: '019ac8bf-6ced-7bda-a31f-62d35c369728', childId: demoChildren[0].id, type: 'mixed', stoolColor: 'brown', stoolAppearanceColor: '#795548', urineAppearanceColor: '#f8e473', stoolConsistency: 'soft', occurredAt: '2026-11-25T08:15:00.000Z', note: null, syncState: 'synced', createdAt: '2026-11-25T08:15:00.000Z', updatedAt: '2026-11-25T08:15:00.000Z' },
  { id: '019ac8bf-6ced-7bda-a31f-62d35c369729', childId: demoChildren[0].id, type: 'wet', stoolColor: null, stoolAppearanceColor: null, urineAppearanceColor: '#f8e473', stoolConsistency: null, occurredAt: '2026-11-25T05:40:00.000Z', note: null, syncState: 'synced', createdAt: '2026-11-25T05:40:00.000Z', updatedAt: '2026-11-25T05:40:00.000Z' },
]

export const demoComplementaryFeedings: ComplementaryFeeding[] = [
  { id: '019ac8bf-6ced-7bda-a31f-62d35c369730', childId: demoChildren[0].id, mealType: 'meal', foodName: 'Pure de platano', quantityKind: 'estimated', quantity: null, unit: null, texture: 'pureed', acceptance: 'liked', isNewFood: false, reaction: null, occurredAt: '2026-11-25T11:30:00.000Z', note: null, syncState: 'synced', createdAt: '2026-11-25T11:30:00.000Z', updatedAt: '2026-11-25T11:30:00.000Z' },
]

export const demoHealthEntries: HealthEntry[] = [
  { id: '019ac8bf-6ced-7bda-a31f-62d35c369731', childId: demoChildren[0].id, episodeTitle: 'Resfriado', temperatureCelsius: 37.4, temperatureMethod: 'axillary', symptoms: ['congestion', 'cough'], note: 'Descansó bien. Observación compartida con la familia.', occurredAt: '2026-11-25T09:20:00.000Z', syncState: 'synced', createdAt: '2026-11-25T09:20:00.000Z', updatedAt: '2026-11-25T09:20:00.000Z' },
]
