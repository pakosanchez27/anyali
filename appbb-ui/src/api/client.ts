import type {
  ApiError,
  ApiList,
  BreastfeedingSession,
  BreastfeedingSessionCreateRequest,
  BottleFeeding,
  BottleFeedingCreateRequest,
  Child,
  ChildCreateRequest,
  ChildUpdateRequest,
  DiaperChange,
  DiaperChangeCreateRequest,
  ComplementaryFeeding,
  ComplementaryFeedingCreateRequest,
  Family,
  FamilyCreateRequest,
  FamilyMember,
  FamilyUpdateRequest,
  ForgotPasswordRequest,
  GrowthMeasurement,
  GrowthMeasurementCreateRequest,
  HealthEntry,
  HealthEntryCreateRequest,
  InvitationCreateRequest,
  LoginRequest,
  MilkLot,
  MilkLotCreateRequest,
  MemberUpdateRequest,
  RegisterRequest,
  ResetPasswordRequest,
  SleepSession,
  SleepSessionCreateRequest,
  Session,
  SyncOperation,
  TimelineEvent,
  User,
  ChildPermission,
  ChildPermissionUpdateRequest,
} from '@/api/schema'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api/v1'
const API_ORIGIN = new URL(API_BASE_URL, window.location.origin).origin

export class ApiClientError extends Error {
  readonly status: number
  readonly code: string
  readonly fields?: Record<string, string[]>

  constructor(status: number, body: ApiError & { fields?: Record<string, string[]> }) {
    super(body.message)
    this.name = 'ApiClientError'
    this.status = status
    this.code = body.code
    this.fields = body.fields
  }
}

function csrfToken(): string | undefined {
  const cookie = document.cookie.split('; ').find((value) => value.startsWith('XSRF-TOKEN='))
  return cookie ? decodeURIComponent(cookie.split('=').slice(1).join('=')) : undefined
}

async function refreshCsrfCookie(): Promise<void> {
  await fetch(`${API_ORIGIN}/sanctum/csrf-cookie`, { credentials: 'include' })
}

async function send(path: string, init: RequestInit): Promise<Response> {
  const token = csrfToken()
  return fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: { Accept: 'application/json', ...(token ? { 'X-XSRF-TOKEN': token } : {}), ...init.headers },
  })
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = init.method?.toUpperCase() ?? 'GET'
  const isSafeMethod = ['GET', 'HEAD', 'OPTIONS'].includes(method)

  if (!isSafeMethod) await refreshCsrfCookie()

  let response = await send(path, init)

  // Laravel rotates the CSRF token when the session changes, so retry once with a fresh cookie.
  if (response.status === 419 && !isSafeMethod) {
    await refreshCsrfCookie()
    response = await send(path, init)
  }

  if (response.status === 204) return undefined as T

  const body: unknown = await response.json()
  if (!response.ok) throw new ApiClientError(response.status, body as ApiError)

  return body as T
}

export const api = {
  me: () => request<User>('/auth/me'),
  login: (body: LoginRequest) => request<void>('/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  register: (body: RegisterRequest) => request<User>('/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  logout: () => request<void>('/auth/logout', { method: 'POST' }),
  forgotPassword: (body: ForgotPasswordRequest) => request<void>('/auth/password/forgot', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  resetPassword: (body: ResetPasswordRequest) => request<void>('/auth/password/reset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  resendVerification: () => request<void>('/auth/email/verification-notification', { method: 'POST' }),
  listSessions: () => request<ApiList<Session>>('/auth/sessions'),
  revokeSession: (sessionId: string) => request<void>(`/auth/sessions/${sessionId}`, { method: 'DELETE' }),
  listFamilies: () => request<ApiList<Family>>('/families'),
  createFamily: (body: FamilyCreateRequest) => request<Family>('/families', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  updateFamily: (familyId: string, body: FamilyUpdateRequest) => request<Family>(`/families/${familyId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  resetFamilyRecords: (familyId: string) => request<{ resetAt: string }>(`/families/${familyId}/records`, { method: 'DELETE' }),
  listFamilyMembers: (familyId: string) => request<ApiList<FamilyMember>>(`/families/${familyId}/members`),
  inviteFamilyMember: (familyId: string, body: InvitationCreateRequest) => request<FamilyMember>(`/families/${familyId}/members`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  updateFamilyMember: (familyId: string, memberId: string, body: MemberUpdateRequest) => request<FamilyMember>(`/families/${familyId}/members/${memberId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  removeFamilyMember: (familyId: string, memberId: string) => request<void>(`/families/${familyId}/members/${memberId}`, { method: 'DELETE' }),
  updateChildPermission: (familyId: string, childId: string, memberId: string, body: ChildPermissionUpdateRequest) => request<ChildPermission>(`/families/${familyId}/children/${childId}/permissions/${memberId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  listChildren: (familyId: string) => request<ApiList<Child>>(`/families/${familyId}/children`),
  createChild: (familyId: string, body: ChildCreateRequest) => request<Child>(`/families/${familyId}/children`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  updateChild: (familyId: string, childId: string, body: ChildUpdateRequest) => request<Child>(`/families/${familyId}/children/${childId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  archiveChild: (familyId: string, childId: string) => request<void>(`/families/${familyId}/children/${childId}`, { method: 'DELETE' }),
  listBottleFeedings: (childId: string) => request<{ data: BottleFeeding[]; nextCursor: string | null }>(`/children/${childId}/bottle-feedings`),
  createBottleFeeding: (childId: string, body: BottleFeedingCreateRequest) => request<BottleFeeding>(`/children/${childId}/bottle-feedings`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  listMilkLots: (childId: string) => request<ApiList<MilkLot>>(`/children/${childId}/milk-lots`),
  createMilkLot: (childId: string, body: MilkLotCreateRequest) => request<MilkLot>(`/children/${childId}/milk-lots`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  discardMilkLot: (childId: string, lotId: string, reason: string) => request<MilkLot>(`/children/${childId}/milk-lots/${lotId}/discard`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason }) }),
  listSleepSessions: (childId: string) => request<{ data: SleepSession[]; nextCursor: string | null }>(`/children/${childId}/sleep-sessions`),
  createSleepSession: (childId: string, body: SleepSessionCreateRequest) => request<SleepSession>(`/children/${childId}/sleep-sessions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  listGrowthMeasurements: (childId: string) => request<{ data: GrowthMeasurement[]; nextCursor: string | null }>(`/children/${childId}/growth-measurements`),
  createGrowthMeasurement: (childId: string, body: GrowthMeasurementCreateRequest) => request<GrowthMeasurement>(`/children/${childId}/growth-measurements`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  listTimeline: (familyId: string) => request<{ data: TimelineEvent[]; nextCursor: string | null }>(`/timeline?${new URLSearchParams({ familyId }).toString()}`),
  listDiaperChanges: (childId: string) => request<{ data: DiaperChange[]; nextCursor: string | null }>(`/children/${childId}/diaper-changes`),
  createDiaperChange: (childId: string, body: DiaperChangeCreateRequest) => request<DiaperChange>(`/children/${childId}/diaper-changes`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  listComplementaryFeedings: (childId: string) => request<{ data: ComplementaryFeeding[]; nextCursor: string | null }>(`/children/${childId}/complementary-feedings`),
  createComplementaryFeeding: (childId: string, body: ComplementaryFeedingCreateRequest) => request<ComplementaryFeeding>(`/children/${childId}/complementary-feedings`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  listHealthEntries: (childId: string) => request<{ data: HealthEntry[]; nextCursor: string | null }>(`/children/${childId}/health-entries`),
  createHealthEntry: (childId: string, body: HealthEntryCreateRequest) => request<HealthEntry>(`/children/${childId}/health-entries`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  listBreastfeedingSessions: (childId: string) =>
    request<{ data: BreastfeedingSession[]; nextCursor: string | null }>(`/children/${childId}/breastfeeding-sessions`),
  createBreastfeedingSession: (childId: string, body: BreastfeedingSessionCreateRequest) =>
    request<BreastfeedingSession>(`/children/${childId}/breastfeeding-sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  pushSyncOperations: (operations: SyncOperation[]) =>
    request<{ results: { operationId: string; status: 'accepted' | 'already_processed' | 'conflict' | 'rejected'; conflict?: unknown }[] }>('/sync/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operations }),
    }),
  pullSyncChanges: (familyId: string, cursor?: string) => {
    const params = new URLSearchParams({ familyId })
    if (cursor) params.set('cursor', cursor)
    return request<{ changes: SyncOperation[]; nextCursor: string; resetAt: string | null }>(`/sync/pull?${params.toString()}`)
  },
}
