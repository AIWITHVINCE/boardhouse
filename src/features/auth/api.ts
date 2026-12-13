export type FrontendMode =
  | { kind: 'demo' }
  | { kind: 'connected'; apiOrigin: string }
  | { kind: 'unavailable'; message: string }

const DEMO_BACKEND_MESSAGE = 'Backend unavailable in this frontend-only demo. Nothing was sent, saved, or authenticated.'
const CONNECTED_CONFIG_MESSAGE = 'Connected mode is unavailable because its API origin is missing or invalid. No request was sent.'
const INVITATION_ONLY_MESSAGE = 'Owner registration is invitation-only during the pilot. Contact the Boardly team for an invitation.'

function validateApiOrigin(value: string | undefined, isDevelopment: boolean): string | null {
  // Container builds use Nginx to proxy same-origin /api requests to FastAPI.
  if (value === '/') return ''

  if (!value
    || value.trim() !== value
    || [...value].some((character) => character.charCodeAt(0) <= 0x20 || character.charCodeAt(0) === 0x7f)
    || !/^https?:\/\/[^/?#]+\/?$/i.test(value)) return null

  let url: URL
  try {
    url = new URL(value)
  } catch {
    return null
  }

  if (!['https:', 'http:'].includes(url.protocol)
    || !url.hostname
    || url.username
    || url.password
    || url.pathname !== '/'
    || url.search
    || url.hash) {
    return null
  }

  const localHosts = new Set(['localhost', '127.0.0.1', '[::1]'])
  const isLocalHttp = url.protocol === 'http:' && localHosts.has(url.hostname)
  if (url.protocol !== 'https:' && !(isDevelopment && isLocalHttp)) return null

  return url.origin
}

export function resolveFrontendMode(
  configuredMode: string | undefined,
  configuredApiOrigin: string | undefined,
  isDevelopment: boolean,
): FrontendMode {
  if (configuredMode?.trim().toLowerCase() !== 'connected') return { kind: 'demo' }

  const apiOrigin = validateApiOrigin(configuredApiOrigin, isDevelopment)
  return apiOrigin !== null
    ? { kind: 'connected', apiOrigin }
    : { kind: 'unavailable', message: CONNECTED_CONFIG_MESSAGE }
}

const frontendMode = resolveFrontendMode(
  import.meta.env.VITE_BOARDLY_MODE,
  import.meta.env.VITE_API_BASE_URL,
  import.meta.env.DEV,
)

export class UserFacingError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'UserFacingError'
  }
}

function validationErrorMessage(detail: unknown[]): string | null {
  const messages = detail
    .map((item) => {
      if (typeof item !== 'object' || item === null || !('msg' in item) || typeof item.msg !== 'string') return ''
      const location = 'loc' in item && Array.isArray(item.loc)
        ? item.loc.filter((part): part is string => typeof part === 'string' && !['body', 'query', 'path'].includes(part))
        : []
      const field = location.map((part) => part.replace(/_/g, ' ')).join(' ')
      const message = item.msg.replace(/^value error,\s*/i, '')
      return field ? `${field[0].toUpperCase()}${field.slice(1)}: ${message}` : message
    })
    .filter(Boolean)
    .slice(0, 3)

  return messages.length ? messages.join(' ') : null
}

export function createApiError(status: number, detail: unknown): UserFacingError {
  if (status >= 500) {
    return new UserFacingError('The server could not complete your request. Please try again later.')
  }

  if (typeof detail === 'string' && detail.trim()) {
    return new UserFacingError(detail.trim())
  }

  if (Array.isArray(detail)) {
    const message = validationErrorMessage(detail)
    if (message) return new UserFacingError(message)
  }

  const message = status === 401
    ? 'Please sign in again to continue.'
    : status === 403
      ? 'You do not have permission to do that.'
      : status === 404
        ? 'The requested information could not be found. Refresh and try again.'
        : status === 409
          ? 'This change conflicts with the current record. Refresh and try again.'
          : status === 413
            ? 'The selected file is too large. Choose a smaller file and try again.'
            : status === 422
              ? 'Please check the highlighted information and try again.'
              : status === 429
                ? 'There have been too many attempts. Please wait a moment and try again.'
                : 'We could not complete your request. Please check your information and try again.'
  return new UserFacingError(message)
}

export function formatUserError(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (error instanceof UserFacingError) return error.message
  if (error instanceof TypeError && /failed to fetch|network|fetch|load failed/i.test(error.message)) {
    return 'We could not connect to the server. Check your connection and try again.'
  }
  return fallback
}

export function getFrontendMode(): FrontendMode {
  return frontendMode
}

let csrfToken: string | null = null

export type AuthResponse = {
  email: string
  csrf_token: string
  platform_role: string
  verification_status: string
  is_verified: boolean
}

async function responseData<T>(response: Response): Promise<T> {
  let data: unknown = null
  try {
    data = await response.json()
  } catch {
    // Empty responses are expected for logout and password changes.
  }
  if (!response.ok) {
    const detail = typeof data === 'object' && data !== null && 'detail' in data
      ? data.detail
      : null
    throw createApiError(response.status, detail)
  }
  return data as T
}

export async function authRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (frontendMode.kind === 'demo') throw new UserFacingError(DEMO_BACKEND_MESSAGE)
  if (frontendMode.kind === 'unavailable') throw new UserFacingError(frontendMode.message)

  const method = (options.method ?? 'GET').toUpperCase()
  const headers = new Headers(options.headers)
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) && csrfToken) {
    headers.set('X-CSRF-Token', csrfToken)
  }
  const response = await fetch(`${frontendMode.apiOrigin}${path}`, {
    ...options,
    method,
    headers,
    credentials: 'include',
  })
  return responseData<T>(response)
}

export async function authRequestBlob(path: string): Promise<Blob> {
  if (frontendMode.kind === 'demo') throw new UserFacingError(DEMO_BACKEND_MESSAGE)
  if (frontendMode.kind === 'unavailable') throw new UserFacingError(frontendMode.message)
  const response = await fetch(`${frontendMode.apiOrigin}${path}`, { credentials: 'include' })
  if (!response.ok) {
    let detail: unknown = null
    try {
      const data = await response.json() as { detail?: unknown }
      detail = data.detail
    } catch {
      // Fall through to the shared safe status message.
    }
    throw createApiError(response.status, detail)
  }
  return response.blob()
}

export async function establishSession(path: '/api/v1/auth/login' | '/api/v1/auth/register' | '/api/v1/auth/renter/register', email: string, password: string) {
  // This client guard is a UI boundary only; the backend must enforce invitations before deployment.
  if (frontendMode.kind === 'connected' && path === '/api/v1/auth/register') {
    throw new UserFacingError(INVITATION_ONLY_MESSAGE)
  }
  const result = await authRequest<AuthResponse>(path, {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
  csrfToken = result.csrf_token
  return result
}

export async function restoreSession() {
  const result = await authRequest<AuthResponse>('/api/v1/auth/session')
  csrfToken = result.csrf_token
  return result
}

export async function logoutSession() {
  try {
    await authRequest<void>('/api/v1/auth/logout', { method: 'POST' })
  } finally {
    csrfToken = null
  }
}

export async function requestPasswordReset(email: string) {
  return authRequest<{ message: string }>('/api/v1/auth/password/reset/request', {
    method: 'POST',
    body: JSON.stringify({ email }),
  })
}

export async function confirmPasswordReset(token: string, newPassword: string) {
  await authRequest<void>('/api/v1/auth/password/reset/confirm', {
    method: 'POST',
    body: JSON.stringify({ token, new_password: newPassword }),
  })
  csrfToken = null
}

export function clearCsrfToken() {
  csrfToken = null
}
