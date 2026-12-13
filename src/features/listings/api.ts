import { createApiError, getFrontendMode, UserFacingError } from '../auth/api'

export type PublicListingRoom = {
  id: string
  name: string
  room_number: string | null
  bed_count: number | null
  room_type: string
  room_style: string
  bathroom_access: string
  monthly_rent: string
  availability_status: string
  amenities: string[]
  image_url: string | null
}

export type PublicListing = {
  id: string
  name: string
  address_line1: string
  barangay: string
  city: string
  province: string
  postal_code: string
  description: string
  image_url: string | null
  amenities: string[]
  available_rooms: number
  rooms: PublicListingRoom[]
}

async function responseData<T>(response: Response): Promise<T> {
  let data: unknown = null
  try {
    data = await response.json()
  } catch {
    // Empty body is acceptable for this public read-only endpoint.
  }
  if (!response.ok) {
    const detail = typeof data === 'object' && data !== null && 'detail' in data
      ? data.detail
      : null
    throw createApiError(response.status, detail)
  }
  return data as T
}

export async function fetchPublicListings(): Promise<PublicListing[]> {
  const frontendMode = getFrontendMode()
  if (frontendMode.kind !== 'connected') {
    throw new UserFacingError('Public listing data is only available in connected mode.')
  }

  const response = await fetch(`${frontendMode.apiOrigin}/api/v1/public/listings`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'omit',
  })

  const payload = await responseData<{ items?: PublicListing[] }>(response)
  return Array.isArray(payload.items) ? payload.items : []
}
