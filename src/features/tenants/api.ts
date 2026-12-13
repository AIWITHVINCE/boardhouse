import { authRequest } from '../auth/api'

export type TenantRecord = {
  id: string
  full_name: string
  phone_number: string | null
  has_linked_renter_account: boolean
  privacy_notice_acknowledged_at: string | null
  archived_at: string | null
  anonymized_at: string | null
  created_at: string
  updated_at: string
}

export type RoomOption = {
  id: string
  property_id: string
  name: string
  room_number: string | null
  bed_count: number | null
  status: string
  rent_amount: number
}

export type PropertyOption = {
  id: string
  name: string
  rooms: RoomOption[]
}

export type RoomAssignmentRecord = {
  id: string
  tenant_id: string
  tenant_name: string
  room_id: string
  room_name: string | null
  room_number: string | null
  property_id: string | null
  start_date: string
  end_date: string | null
  agreed_rent: string
  state: 'active' | 'ended'
  presence_status: 'unknown' | 'at_property' | 'away' | 'at_home'
  created_at: string
}

export const listTenants = (includeArchived = false) =>
  authRequest<{ items: TenantRecord[] }>(`/api/v1/tenants?include_archived=${includeArchived}`)

export const listOwnerProperties = () =>
  authRequest<{ items: PropertyOption[] }>('/api/v1/properties')

export const listAssignments = () =>
  authRequest<{ items: RoomAssignmentRecord[] }>('/api/v1/assignments')

export const createTenant = (payload: {
  full_name: string
  phone_number: string | null
  privacy_notice_communicated: true
}) => authRequest<TenantRecord>('/api/v1/tenants', {
  method: 'POST',
  body: JSON.stringify(payload),
})

export const updateTenant = (tenantId: string, payload: { full_name?: string; phone_number?: string | null }) =>
  authRequest<TenantRecord>(`/api/v1/tenants/${tenantId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })

export const deleteTenant = (tenantId: string) =>
  authRequest<void>(`/api/v1/tenants/${tenantId}`, { method: 'DELETE' })

export const tenantAction = (tenantId: string, action: 'archive' | 'restore') =>
  authRequest<TenantRecord>(`/api/v1/tenants/${tenantId}/${action}`, { method: 'POST' })

export const anonymizeTenant = (tenantId: string) =>
  authRequest<TenantRecord>(`/api/v1/tenants/${tenantId}/anonymize`, {
    method: 'POST',
    body: JSON.stringify({ retention_reviewed: true, no_identifiable_data_needed: true }),
  })

export const startRoomAssignment = (roomId: string, payload: {
  tenant_id: string
  start_date: string
  agreed_rent: string
}) => authRequest<RoomAssignmentRecord>(`/api/v1/rooms/${roomId}/assignments`, {
  method: 'POST',
  body: JSON.stringify(payload),
})

export const transferRoomAssignment = (assignmentId: string, payload: {
  new_room_id: string
  effective_date: string
  agreed_rent: string
}) => authRequest<RoomAssignmentRecord>(`/api/v1/assignments/${assignmentId}/transfer`, {
  method: 'POST',
  body: JSON.stringify(payload),
})

export const endRoomAssignment = (assignmentId: string, endDate: string) =>
  authRequest<RoomAssignmentRecord>(`/api/v1/assignments/${assignmentId}/end`, {
    method: 'POST',
    body: JSON.stringify({ end_date: endDate }),
  })

export const updateAssignmentPresence = (assignmentId: string, presenceStatus: RoomAssignmentRecord['presence_status']) =>
  authRequest<RoomAssignmentRecord>(`/api/v1/assignments/${assignmentId}/presence`, {
    method: 'PATCH',
    body: JSON.stringify({ presence_status: presenceStatus }),
  })
