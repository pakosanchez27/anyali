import { delay, http, HttpResponse } from 'msw'

import type { BottleFeeding, BreastfeedingSession, BreastfeedingSessionCreateRequest, ComplementaryFeeding, ComplementaryFeedingCreateRequest, DiaperChange, DiaperChangeCreateRequest, GrowthMeasurement, GrowthMeasurementCreateRequest, HealthEntry, HealthEntryCreateRequest, MilkLot, SleepSession, SleepSessionCreateRequest, SyncOperation, TimelineEvent, User } from '@/api/schema'
import { demoBottleFeedings, demoBreastfeedingSessions, demoChildren, demoComplementaryFeedings, demoDiaperChanges, demoFamilies, demoFamily, demoFamilyMembers, demoGrowthMeasurements, demoHealthEntries, demoMilkLots, demoSleepSessions, demoUser } from '@/mocks/seed'

const API = '/api/v1'
const LATENCY_MS = 250
let isAuthenticated = false
let mockUser: User = demoUser
const mockSessions = [
  { id: '019ac8bf-6ced-7bda-a31f-62d35c369706', deviceName: 'Chrome · Windows', ipAddress: '127.0.0.1', lastActiveAt: '2026-11-21T12:00:00.000Z', current: true },
  { id: '019ac8bf-6ced-7bda-a31f-62d35c369707', deviceName: 'Safari · iPhone', ipAddress: '192.168.1.18', lastActiveAt: '2026-11-19T16:30:00.000Z', current: false },
]

const error = (status: number, code: string, message: string, fields?: Record<string, string[]>) =>
  HttpResponse.json({ code, message, ...(fields ? { fields } : {}) }, { status })

export const handlers = [
  http.get(`${API}/auth/me`, async () => {
    await delay(LATENCY_MS)
    if (!isAuthenticated) return error(401, 'UNAUTHENTICATED', 'Tu sesión terminó. Inicia sesión para continuar.')
    return HttpResponse.json(mockUser)
  }),

  http.post(`${API}/auth/login`, async ({ request }) => {
    await delay(LATENCY_MS)
    const body = (await request.json()) as { email?: string; password?: string }
    if (body.email !== demoUser.email || body.password !== 'Password123!') return error(422, 'INVALID_CREDENTIALS', 'Correo o contraseña incorrectos.', { email: ['Revisa tus datos e inténtalo de nuevo.'] })
    isAuthenticated = true
    return new HttpResponse(null, { status: 204 })
  }),

  http.post(`${API}/auth/register`, async ({ request }) => {
    await delay(LATENCY_MS)
    const body = (await request.json()) as { displayName?: string; email?: string; password?: string; passwordConfirmation?: string }
    if (!body.displayName || !body.email || !body.password || body.password !== body.passwordConfirmation) {
      return error(422, 'VALIDATION_FAILED', 'Revisa los campos marcados.', { passwordConfirmation: ['Las contraseñas deben coincidir.'] })
    }
    mockUser = { ...demoUser, displayName: body.displayName, email: body.email, emailVerifiedAt: null }
    isAuthenticated = true
    return HttpResponse.json(mockUser, { status: 201 })
  }),

  http.post(`${API}/auth/password/forgot`, async () => {
    await delay(LATENCY_MS)
    return new HttpResponse(null, { status: 204 })
  }),

  http.post(`${API}/auth/password/reset`, async ({ request }) => {
    await delay(LATENCY_MS)
    const body = (await request.json()) as { token?: string; password?: string; passwordConfirmation?: string }
    if (!body.token || !body.password || body.password !== body.passwordConfirmation) {
      return error(422, 'VALIDATION_FAILED', 'No fue posible restablecer la contraseña.', { token: ['El enlace no es válido o ya venció.'] })
    }
    return new HttpResponse(null, { status: 204 })
  }),

  http.post(`${API}/auth/email/verification-notification`, async () => {
    await delay(LATENCY_MS)
    if (!isAuthenticated) return error(401, 'UNAUTHENTICATED', 'Tu sesión terminó.')
    return new HttpResponse(null, { status: 204 })
  }),

  http.post(`${API}/auth/logout`, async () => {
    await delay(LATENCY_MS)
    isAuthenticated = false
    return new HttpResponse(null, { status: 204 })
  }),

  http.get(`${API}/auth/sessions`, async () => {
    await delay(LATENCY_MS)
    if (!isAuthenticated) return error(401, 'UNAUTHENTICATED', 'Tu sesión terminó.')
    return HttpResponse.json({ data: mockSessions })
  }),

  http.delete(`${API}/auth/sessions/:sessionId`, async ({ params }) => {
    await delay(LATENCY_MS)
    if (!isAuthenticated) return error(401, 'UNAUTHENTICATED', 'Tu sesión terminó.')
    const session = mockSessions.find(({ id }) => id === params.sessionId)
    if (!session) return error(404, 'NOT_FOUND', 'No encontramos esa sesión.')
    mockSessions.splice(mockSessions.indexOf(session), 1)
    return new HttpResponse(null, { status: 204 })
  }),

  http.get(`${API}/families`, async () => {
    await delay(LATENCY_MS)
    if (!isAuthenticated) return error(401, 'UNAUTHENTICATED', 'Tu sesión terminó.')
    return HttpResponse.json({ data: demoFamilies })
  }),

  http.patch(`${API}/families/:familyId`, async ({ params, request }) => {
    await delay(LATENCY_MS)
    const family = demoFamilies.find(({ id }) => id === params.familyId)
    if (!family) return error(404, 'NOT_FOUND', 'No encontramos esa familia.')
    const body = (await request.json()) as Partial<typeof family>
    Object.assign(family, body, { updatedAt: new Date().toISOString() })
    return HttpResponse.json(family)
  }),

  http.get(`${API}/families/:familyId/members`, async ({ params }) => {
    await delay(LATENCY_MS)
    if (!demoFamilies.some(({ id }) => id === params.familyId)) return error(404, 'NOT_FOUND', 'No encontramos esa familia.')
    return HttpResponse.json({ data: demoFamilyMembers.filter(({ familyId }) => familyId === params.familyId) })
  }),

  http.post(`${API}/families/:familyId/members`, async ({ params, request }) => {
    await delay(LATENCY_MS)
    if (!demoFamilies.some(({ id }) => id === params.familyId)) return error(404, 'NOT_FOUND', 'No encontramos esa familia.')
    const body = (await request.json()) as { email?: string; role?: 'owner' | 'admin' | 'caregiver'; childIds?: string[] }
    if (!body.email || !body.role) return error(422, 'VALIDATION_FAILED', 'Revisa los campos marcados.', { email: ['El correo es obligatorio.'] })
    const member = { id: crypto.randomUUID(), familyId: String(params.familyId), email: body.email, displayName: null, role: body.role, status: 'invited' as const, childIds: body.childIds ?? [], createdAt: new Date().toISOString() }
    demoFamilyMembers.push(member)
    return HttpResponse.json(member, { status: 201 })
  }),

  http.patch(`${API}/families/:familyId/members/:memberId`, async ({ params, request }) => {
    await delay(LATENCY_MS)
    const member = demoFamilyMembers.find(({ id, familyId }) => id === params.memberId && familyId === params.familyId)
    if (!member) return error(404, 'NOT_FOUND', 'No encontramos ese miembro.')
    const body = (await request.json()) as { role?: 'owner' | 'admin' | 'caregiver' }
    if (!body.role) return error(422, 'VALIDATION_FAILED', 'Selecciona un rol.')
    member.role = body.role
    return HttpResponse.json(member)
  }),

  http.delete(`${API}/families/:familyId/members/:memberId`, async ({ params }) => {
    await delay(LATENCY_MS)
    const index = demoFamilyMembers.findIndex(({ id, familyId }) => id === params.memberId && familyId === params.familyId)
    if (index === -1) return error(404, 'NOT_FOUND', 'No encontramos ese miembro.')
    demoFamilyMembers.splice(index, 1)
    return new HttpResponse(null, { status: 204 })
  }),

  http.put(`${API}/families/:familyId/children/:childId/permissions/:memberId`, async ({ params, request }) => {
    await delay(LATENCY_MS)
    const body = (await request.json()) as { canView?: boolean; canCreate?: boolean; canEdit?: boolean }
    return HttpResponse.json({ familyId: params.familyId, childId: params.childId, memberId: params.memberId, canView: Boolean(body.canView), canCreate: Boolean(body.canCreate), canEdit: Boolean(body.canEdit) })
  }),

  http.get(`${API}/families/:familyId/children`, async ({ params }) => {
    await delay(LATENCY_MS)
    if (!demoFamilies.some(({ id }) => id === params.familyId)) return error(404, 'NOT_FOUND', 'No encontramos ese recurso.')
    return HttpResponse.json({ data: params.familyId === demoFamily.id ? demoChildren : [] })
  }),

  http.post(`${API}/families/:familyId/children`, async ({ params, request }) => {
    await delay(LATENCY_MS)
    if (params.familyId !== demoFamily.id) return error(404, 'NOT_FOUND', 'No encontramos esa familia.')
    const body = (await request.json()) as { id?: string; name?: string; birthDate?: string; sex?: 'female' | 'male' | 'intersex' | 'undisclosed' | null; feedingMethods?: ('breastfeeding' | 'formula' | 'mixed' | 'complementary')[]; activeModules?: ('breastfeeding' | 'bottle' | 'diaper' | 'sleep' | 'growth')[]; preferences?: { weightUnit: 'kg' | 'lb'; lengthUnit: 'cm' | 'in'; timeFormat: 'h12' | 'h24' } }
    if (!body.id || !body.name || !body.birthDate) return error(422, 'VALIDATION_FAILED', 'Revisa los campos marcados.', { name: ['El nombre y la fecha de nacimiento son obligatorios.'] })
    const timestamp = new Date().toISOString()
    const child = { id: body.id, familyId: demoFamily.id, name: body.name, birthDate: body.birthDate, sex: body.sex ?? null, feedingMethods: body.feedingMethods ?? [], activeModules: body.activeModules ?? ['diaper', 'sleep'], preferences: body.preferences ?? { weightUnit: 'kg' as const, lengthUnit: 'cm' as const, timeFormat: 'h24' as const }, archivedAt: null, createdAt: timestamp, updatedAt: timestamp }
    demoChildren.push(child)
    return HttpResponse.json(child, { status: 201 })
  }),

  http.patch(`${API}/families/:familyId/children/:childId`, async ({ params, request }) => {
    await delay(LATENCY_MS)
    const child = demoChildren.find(({ id, familyId }) => id === params.childId && familyId === params.familyId)
    if (!child) return error(404, 'NOT_FOUND', 'No encontramos ese perfil.')
    const body = (await request.json()) as Partial<typeof child>
    Object.assign(child, body, { updatedAt: new Date().toISOString() })
    return HttpResponse.json(child)
  }),

  http.delete(`${API}/families/:familyId/children/:childId`, async ({ params }) => {
    await delay(LATENCY_MS)
    const child = demoChildren.find(({ id, familyId }) => id === params.childId && familyId === params.familyId)
    if (!child) return error(404, 'NOT_FOUND', 'No encontramos ese perfil.')
    child.archivedAt = new Date().toISOString()
    child.updatedAt = child.archivedAt
    return new HttpResponse(null, { status: 204 })
  }),

  http.get(`${API}/children/:childId/breastfeeding-sessions`, async ({ params, request }) => {
    await delay(LATENCY_MS)
    const child = demoChildren.find(({ id }) => id === params.childId)
    if (!child) return error(404, 'NOT_FOUND', 'No encontramos ese recurso.')
    const limit = Math.min(Number(new URL(request.url).searchParams.get('limit') ?? 30), 100)
    return HttpResponse.json({ data: demoBreastfeedingSessions.filter(({ childId }) => childId === child.id).slice(0, limit), nextCursor: null })
  }),

  http.post(`${API}/children/:childId/breastfeeding-sessions`, async ({ params, request }) => {
    await delay(LATENCY_MS)
    const child = demoChildren.find(({ id }) => id === params.childId)
    if (!child) return error(404, 'NOT_FOUND', 'No encontramos ese recurso.')

    const body = (await request.json()) as BreastfeedingSessionCreateRequest
    if (!body.segments?.length) return error(422, 'VALIDATION_FAILED', 'La sesión debe incluir al menos un segmento.', { segments: ['Añade al menos un segmento.'] })
    if (demoBreastfeedingSessions.some(({ id }) => id === body.id)) {
      return HttpResponse.json(demoBreastfeedingSessions.find(({ id }) => id === body.id))
    }

    const durationSeconds = body.segments.reduce(
      (total, segment) => total + (Date.parse(segment.endedAt) - Date.parse(segment.startedAt)) / 1000,
      0,
    )
    const session: BreastfeedingSession = {
      ...body,
      childId: child.id,
      durationSeconds,
      syncState: 'synced',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      voidedAt: null,
    }
    demoBreastfeedingSessions.unshift(session)
    return HttpResponse.json(session, { status: 201 })
  }),

  http.get(`${API}/children/:childId/bottle-feedings`, async ({ params }) => {
    await delay(LATENCY_MS)
    return HttpResponse.json({ data: demoBottleFeedings.filter(({ childId }) => childId === params.childId), nextCursor: null })
  }),

  http.post(`${API}/children/:childId/bottle-feedings`, async ({ params, request }) => {
    await delay(LATENCY_MS)
    const body = (await request.json()) as { id?: string; type?: 'formula' | 'expressed'; offeredMl?: number; consumedMl?: number; milkLotId?: string | null; occurredAt?: string; note?: string | null }
    if (!body.id || !body.type || !body.offeredMl || body.consumedMl === undefined || !body.occurredAt) return error(422, 'VALIDATION_FAILED', 'Revisa los campos obligatorios.')
    if (body.consumedMl > body.offeredMl) return error(422, 'CONSUMED_EXCEEDS_OFFERED', 'El volumen consumido no puede superar el ofrecido.', { consumedMl: ['Debe ser menor o igual al volumen ofrecido.'] })
    if (body.type === 'expressed' && body.milkLotId) {
      const lot = demoMilkLots.find(({ id }) => id === body.milkLotId)
      if (!lot || lot.remainingMl < body.consumedMl) return error(422, 'INSUFFICIENT_LOT_VOLUME', 'El lote no tiene volumen suficiente.')
      lot.remainingMl -= body.consumedMl
    }
    const timestamp = new Date().toISOString()
    const feeding: BottleFeeding = { id: body.id, childId: String(params.childId), type: body.type, offeredMl: body.offeredMl, consumedMl: body.consumedMl, milkLotId: body.milkLotId ?? null, occurredAt: body.occurredAt, note: body.note ?? null, syncState: 'synced', createdAt: timestamp, updatedAt: timestamp }
    demoBottleFeedings.unshift(feeding)
    return HttpResponse.json(feeding, { status: 201 })
  }),

  http.get(`${API}/children/:childId/sleep-sessions`, async ({ params }) => {
    await delay(LATENCY_MS)
    return HttpResponse.json({ data: demoSleepSessions.filter(({ childId }) => childId === params.childId), nextCursor: null })
  }),

  http.post(`${API}/children/:childId/sleep-sessions`, async ({ params, request }) => {
    await delay(LATENCY_MS)
    const child = demoChildren.find(({ id }) => id === params.childId)
    if (!child) return error(404, 'NOT_FOUND', 'No encontramos ese recurso.')
    const body = (await request.json()) as SleepSessionCreateRequest
    if (!body.id || !body.startedAt || !body.endedAt || !body.location || Date.parse(body.endedAt) <= Date.parse(body.startedAt)) return error(422, 'VALIDATION_FAILED', 'Revisa el periodo de sueño.')
    const existing = demoSleepSessions.find(({ id }) => id === body.id)
    if (existing) return HttpResponse.json(existing)
    const timestamp = new Date().toISOString()
    const session: SleepSession = { ...body, childId: child.id, durationSeconds: (Date.parse(body.endedAt) - Date.parse(body.startedAt)) / 1000, note: body.note ?? null, syncState: 'synced', createdAt: timestamp, updatedAt: timestamp }
    demoSleepSessions.unshift(session)
    return HttpResponse.json(session, { status: 201 })
  }),

  http.get(`${API}/children/:childId/growth-measurements`, async ({ params }) => {
    await delay(LATENCY_MS)
    return HttpResponse.json({ data: demoGrowthMeasurements.filter(({ childId }) => childId === params.childId), nextCursor: null })
  }),

  http.post(`${API}/children/:childId/growth-measurements`, async ({ params, request }) => {
    await delay(LATENCY_MS)
    const child = demoChildren.find(({ id }) => id === params.childId)
    if (!child) return error(404, 'NOT_FOUND', 'No encontramos ese recurso.')
    const body = (await request.json()) as GrowthMeasurementCreateRequest
    if (!body.id || !body.weightGrams || !body.measuredAt || body.weightGrams < 1 || (body.lengthMm !== null && body.lengthMm !== undefined && body.lengthMm < 1) || (body.headCircumferenceMm !== null && body.headCircumferenceMm !== undefined && body.headCircumferenceMm < 1)) return error(422, 'VALIDATION_FAILED', 'Revisa las medidas ingresadas.')
    const existing = demoGrowthMeasurements.find(({ id }) => id === body.id)
    if (existing) return HttpResponse.json(existing)
    const timestamp = new Date().toISOString()
    const measurement: GrowthMeasurement = { ...body, childId: child.id, lengthMm: body.lengthMm ?? null, headCircumferenceMm: body.headCircumferenceMm ?? null, note: body.note ?? null, syncState: 'synced', createdAt: timestamp, updatedAt: timestamp }
    demoGrowthMeasurements.unshift(measurement)
    return HttpResponse.json(measurement, { status: 201 })
  }),

  http.get(`${API}/children/:childId/diaper-changes`, async ({ params }) => {
    await delay(LATENCY_MS)
    return HttpResponse.json({ data: demoDiaperChanges.filter(({ childId }) => childId === params.childId), nextCursor: null })
  }),

  http.post(`${API}/children/:childId/diaper-changes`, async ({ params, request }) => {
    await delay(LATENCY_MS)
    const child = demoChildren.find(({ id }) => id === params.childId)
    if (!child) return error(404, 'NOT_FOUND', 'No encontramos ese recurso.')
    const body = (await request.json()) as DiaperChangeCreateRequest
    if (!body.id || !body.type || !body.occurredAt) return error(422, 'VALIDATION_FAILED', 'Revisa los campos obligatorios.')
    if (body.type === 'wet' && (body.stoolColor || body.stoolAppearanceColor || body.stoolConsistency)) return error(422, 'VALIDATION_FAILED', 'Un pañal mojado no debe incluir evacuación.')
    const existing = demoDiaperChanges.find(({ id }) => id === body.id)
    if (existing) return HttpResponse.json(existing)
    const timestamp = new Date().toISOString()
    const change: DiaperChange = { ...body, childId: child.id, stoolColor: body.stoolColor ?? null, stoolAppearanceColor: body.stoolAppearanceColor ?? null, urineAppearanceColor: body.urineAppearanceColor ?? null, stoolConsistency: body.stoolConsistency ?? null, note: body.note ?? null, syncState: 'synced', createdAt: timestamp, updatedAt: timestamp }
    demoDiaperChanges.unshift(change)
    return HttpResponse.json(change, { status: 201 })
  }),

  http.get(`${API}/children/:childId/complementary-feedings`, async ({ params }) => {
    await delay(LATENCY_MS)
    return HttpResponse.json({ data: demoComplementaryFeedings.filter(({ childId }) => childId === params.childId), nextCursor: null })
  }),

  http.post(`${API}/children/:childId/complementary-feedings`, async ({ params, request }) => {
    await delay(LATENCY_MS)
    const child = demoChildren.find(({ id }) => id === params.childId)
    if (!child) return error(404, 'NOT_FOUND', 'No encontramos ese recurso.')
    const body = (await request.json()) as ComplementaryFeedingCreateRequest
    if (!body.id || !body.mealType || !body.foodName?.trim() || !body.quantityKind || !body.texture || !body.acceptance || !body.occurredAt) return error(422, 'VALIDATION_FAILED', 'Completa los datos obligatorios.')
    if (body.quantityKind === 'measured' && (body.quantity === null || body.quantity === undefined || !body.unit)) return error(422, 'VALIDATION_FAILED', 'Indica cantidad y unidad para una medida exacta.')
    const existing = demoComplementaryFeedings.find(({ id }) => id === body.id)
    if (existing) return HttpResponse.json(existing)
    const timestamp = new Date().toISOString()
    const feeding: ComplementaryFeeding = { ...body, childId: child.id, foodName: body.foodName.trim(), quantity: body.quantity ?? null, unit: body.unit ?? null, isNewFood: body.isNewFood ?? false, reaction: body.reaction?.trim() || null, note: body.note?.trim() || null, syncState: 'synced', createdAt: timestamp, updatedAt: timestamp }
    demoComplementaryFeedings.unshift(feeding)
    return HttpResponse.json(feeding, { status: 201 })
  }),

  http.get(`${API}/children/:childId/health-entries`, async ({ params }) => {
    await delay(LATENCY_MS)
    return HttpResponse.json({ data: demoHealthEntries.filter(({ childId }) => childId === params.childId), nextCursor: null })
  }),

  http.post(`${API}/children/:childId/health-entries`, async ({ params, request }) => {
    await delay(LATENCY_MS)
    const child = demoChildren.find(({ id }) => id === params.childId)
    if (!child) return error(404, 'NOT_FOUND', 'No encontramos ese recurso.')
    const body = (await request.json()) as HealthEntryCreateRequest
    if (!body.id || !body.episodeTitle?.trim() || !body.symptoms || !body.occurredAt || (body.temperatureCelsius !== null && body.temperatureCelsius !== undefined && !body.temperatureMethod)) return error(422, 'VALIDATION_FAILED', 'Completa los datos obligatorios.')
    const existing = demoHealthEntries.find(({ id }) => id === body.id)
    if (existing) return HttpResponse.json(existing)
    const timestamp = new Date().toISOString()
    const entry: HealthEntry = { ...body, childId: child.id, episodeTitle: body.episodeTitle.trim(), temperatureCelsius: body.temperatureCelsius ?? null, temperatureMethod: body.temperatureMethod ?? null, symptoms: body.symptoms, note: body.note?.trim() || null, syncState: 'synced', createdAt: timestamp, updatedAt: timestamp }
    demoHealthEntries.unshift(entry)
    return HttpResponse.json(entry, { status: 201 })
  }),

  http.get(`${API}/children/:childId/milk-lots`, async ({ params }) => {
    await delay(LATENCY_MS)
    return HttpResponse.json({ data: demoMilkLots.filter(({ childId, discardedAt }) => childId === params.childId && !discardedAt) })
  }),

  http.post(`${API}/children/:childId/milk-lots`, async ({ params, request }) => {
    await delay(LATENCY_MS)
    const body = (await request.json()) as { id?: string; volumeMl?: number; extractedAt?: string; storage?: 'refrigerator' | 'freezer'; expiresAt?: string }
    if (!body.id || !body.volumeMl || !body.extractedAt || !body.storage || !body.expiresAt) return error(422, 'VALIDATION_FAILED', 'Revisa los campos obligatorios.')
    const timestamp = new Date().toISOString()
    const lot: MilkLot = { id: body.id, childId: String(params.childId), volumeMl: body.volumeMl, remainingMl: body.volumeMl, extractedAt: body.extractedAt, storage: body.storage, expiresAt: body.expiresAt, discardedAt: null, discardReason: null, createdAt: timestamp, updatedAt: timestamp }
    demoMilkLots.unshift(lot)
    return HttpResponse.json(lot, { status: 201 })
  }),

  http.post(`${API}/children/:childId/milk-lots/:lotId/discard`, async ({ params, request }) => {
    await delay(LATENCY_MS)
    const lot = demoMilkLots.find(({ id, childId }) => id === params.lotId && childId === params.childId)
    if (!lot) return error(404, 'NOT_FOUND', 'No encontramos ese lote.')
    const body = (await request.json()) as { reason?: string }
    if (!body.reason?.trim()) return error(422, 'VALIDATION_FAILED', 'Indica el motivo del descarte.', { reason: ['Obligatorio.'] })
    const timestamp = new Date().toISOString()
    lot.discardedAt = timestamp
    lot.discardReason = body.reason.trim()
    lot.updatedAt = timestamp
    return HttpResponse.json(lot)
  }),

  http.get(`${API}/timeline`, async ({ request }) => {
    await delay(LATENCY_MS)
    const familyId = new URL(request.url).searchParams.get('familyId')
    if (familyId !== demoFamily.id) return HttpResponse.json({ data: [], nextCursor: null })
    const events: TimelineEvent[] = [
      ...demoBreastfeedingSessions.map((session) => ({ id: session.id, familyId, childId: session.childId, type: 'breastfeeding_session' as const, occurredAt: session.startedAt, payload: { durationSeconds: session.durationSeconds }, syncState: session.syncState })),
      ...demoBottleFeedings.map((feeding) => ({ id: feeding.id, familyId, childId: feeding.childId, type: 'bottle_feeding' as const, occurredAt: feeding.occurredAt, payload: { type: feeding.type, offeredMl: feeding.offeredMl, consumedMl: feeding.consumedMl }, syncState: feeding.syncState })),
      ...demoDiaperChanges.map((change) => ({ id: change.id, familyId, childId: change.childId, type: 'diaper_change' as const, occurredAt: change.occurredAt, payload: { type: change.type, stoolColor: change.stoolColor, stoolConsistency: change.stoolConsistency }, syncState: change.syncState })),
      ...demoComplementaryFeedings.map((feeding) => ({ id: feeding.id, familyId, childId: feeding.childId, type: 'complementary_feeding' as const, occurredAt: feeding.occurredAt, payload: { mealType: feeding.mealType, foodName: feeding.foodName, quantityKind: feeding.quantityKind, quantity: feeding.quantity, unit: feeding.unit, texture: feeding.texture, acceptance: feeding.acceptance, isNewFood: feeding.isNewFood, reaction: feeding.reaction }, syncState: feeding.syncState })),
      ...demoHealthEntries.map((entry) => ({ id: entry.id, familyId, childId: entry.childId, type: 'health_entry' as const, occurredAt: entry.occurredAt, payload: { episodeTitle: entry.episodeTitle, temperatureCelsius: entry.temperatureCelsius, temperatureMethod: entry.temperatureMethod, symptoms: entry.symptoms }, syncState: entry.syncState })),
      ...demoSleepSessions.map((session) => ({ id: session.id, familyId, childId: session.childId, type: 'sleep_session' as const, occurredAt: session.startedAt, payload: { durationSeconds: session.durationSeconds, location: session.location }, syncState: session.syncState })),
      ...demoGrowthMeasurements.map((measurement) => ({ id: measurement.id, familyId, childId: measurement.childId, type: 'growth_measurement' as const, occurredAt: measurement.measuredAt, payload: { weightGrams: measurement.weightGrams, lengthMm: measurement.lengthMm, headCircumferenceMm: measurement.headCircumferenceMm }, syncState: measurement.syncState })),
    ].sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
    return HttpResponse.json({ data: events, nextCursor: null })
  }),

  http.post(`${API}/sync/push`, async ({ request }) => {
    await delay(LATENCY_MS)
    const body = (await request.json()) as { operations?: SyncOperation[] }
    if (!body.operations?.length) return error(422, 'VALIDATION_FAILED', 'Incluye al menos una operación.', { operations: ['Obligatorio.'] })
    return HttpResponse.json({
      results: body.operations.map(({ operationId }) => ({ operationId, status: 'accepted' as const })),
    })
  }),

  http.get(`${API}/sync/pull`, async ({ request }) => {
    await delay(LATENCY_MS)
    const familyId = new URL(request.url).searchParams.get('familyId')
    if (familyId !== demoFamily.id) return error(404, 'NOT_FOUND', 'No encontramos esa familia.')
    return HttpResponse.json({ changes: [], nextCursor: 'demo-cursor-1' })
  }),
]
