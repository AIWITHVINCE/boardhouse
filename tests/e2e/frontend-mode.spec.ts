import { expect, test, type Route } from '@playwright/test'
import react from '@vitejs/plugin-react'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createServer, type ViteDevServer } from 'vite'

const root = process.cwd()
const apiOrigin = 'https://api.boardly.test'

type ModeServer = {
  baseUrl: string
  server: ViteDevServer
  close: () => Promise<void>
}

async function startModeServer(mode: string | undefined, apiBaseUrl: string | undefined): Promise<ModeServer> {
  const envDir = await mkdtemp(path.join(os.tmpdir(), 'boardly-mode-empty-env-'))
  const server = await createServer({
    configFile: false,
    root,
    envDir,
    envPrefix: 'BOARDLY_TEST_ONLY_',
    plugins: [react()],
    define: {
      'import.meta.env.VITE_BOARDLY_MODE': JSON.stringify(mode ?? ''),
      'import.meta.env.VITE_API_BASE_URL': JSON.stringify(apiBaseUrl ?? ''),
    },
    server: { host: '127.0.0.1', port: 0 },
  })

  try {
    await server.listen()
    const address = server.httpServer?.address()
    if (!address || typeof address === 'string') throw new Error('Vite did not expose a local test address.')
    return {
      baseUrl: `http://127.0.0.1:${address.port}`,
      server,
      close: async () => {
        await server.close()
        await rm(envDir, { recursive: true, force: true })
      },
    }
  } catch (error) {
    await server.close().catch(() => undefined)
    await rm(envDir, { recursive: true, force: true })
    throw error
  }
}

async function interceptRequests(
  page: import('@playwright/test').Page,
  handleApi: (route: Route) => Promise<void>,
) {
  const apiRequests: string[] = []
  const externalRequests: string[] = []
  const mockedExternalAssets: string[] = []

  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.hostname === '127.0.0.1') {
      await route.continue()
      return
    }
    if (url.origin === apiOrigin) {
      apiRequests.push(`${route.request().method()} ${url.pathname}`)
      await handleApi(route)
      return
    }
    if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
      mockedExternalAssets.push(url.origin)
      await route.fulfill({ status: 200, contentType: url.hostname.endsWith('googleapis.com') ? 'text/css' : 'font/woff2', body: '' })
      return
    }
    externalRequests.push(url.origin)
    await route.abort()
  })

  return { apiRequests, externalRequests, mockedExternalAssets }
}

async function mockApi(route: Route, authenticated: boolean) {
  const url = new URL(route.request().url())
  if (url.pathname === '/api/v1/auth/session') {
    await route.fulfill(authenticated
      ? { status: 200, contentType: 'application/json', body: JSON.stringify({ email: 'pilot-owner@example.test', csrf_token: 'synthetic-csrf-token' }) }
      : { status: 401, contentType: 'application/json', body: JSON.stringify({ detail: 'Authentication required.' }) })
    return
  }

  if (url.pathname === '/api/v1/owner/profile') {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ subscription: { plan_code: 'pro' }, verification_status: 'verified' }) })
    return
  }

  if (url.pathname === '/api/v1/dashboard/summary') {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        period: { from: '2026-01-01', to: '2026-01-31' },
        basis: 'cash', currency: 'PHP', rooms: { total: 0, occupied: 0 },
        rent_charges_due: '0.00', rent_received_net: '0.00', other_income_received: '0.00',
        expenses_paid: '0.00', outstanding_as_of_end: '0.00', overdue_as_of_end: '0.00', net_cash_result: '0.00',
      }),
    })
    return
  }

  if (url.pathname === '/api/v1/reports/financial') {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        period: { from: '2026-01-01', to: '2026-01-31' }, property_id: null, currency: 'PHP', basis: 'cash',
        totals: { rent_received: '0.00', other_income: '0.00', total_income: '0.00', expenses: '0.00', net_cash_result: '0.00' },
        income_by_category: [], expenses_by_category: [], period_breakdown: [],
      }),
    })
    return
  }

  if (url.pathname === '/api/v1/reports/occupancy') {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ period: { from: '2026-01-01', to: '2026-01-31' }, items: [] }) })
    return
  }

  if (url.pathname === '/api/v1/verification/me') {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'synthetic-verification-case',
        status: 'unverified',
        submitted_at: null,
        finalized_at: null,
        retention_until: null,
        reviewer_note: null,
        documents: [],
      }),
    })
    return
  }

  await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [] }) })
}

test('missing and invalid mode use the fictional demo without API requests', async ({ page }) => {
  for (const mode of [undefined, 'preview']) {
    const app = await startModeServer(mode, apiOrigin)
    try {
      const requests = await interceptRequests(page, (route) => mockApi(route, false))
      await page.goto(app.baseUrl)
      await expect(page.getByRole('heading', { name: /Manage your boarding house/ })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Get started' }).first()).toBeVisible()
      await page.getByRole('button', { name: 'Log in' }).first().click()
      await expect(page.getByRole('button', { name: 'Preview owner dashboard (mock data)' }).first()).toBeVisible()
      await page.getByRole('button', { name: 'Preview owner dashboard (mock data)' }).first().click()
      await expect(page.locator('.app-shell')).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Your boarding house at a glance' })).toBeVisible()
      await page.getByRole('button', { name: 'Rooms', exact: true }).click()
      await expect(page.getByText('Free room limit reached')).toBeVisible()
      await expect(page.locator('.app-shell')).toHaveClass(/theme-light/)
      await page.getByLabel('My profile menu').click()
      await page.getByRole('button', { name: 'Log out' }).click()
      await expect(page.locator('.app-shell')).toHaveCount(0)
      await expect(page.getByRole('heading', { name: /Manage your boarding house/ })).toBeVisible()
      expect(requests.apiRequests).toEqual([])
      expect(requests.externalRequests).toEqual([])
      await page.unrouteAll({ behavior: 'wait' })
    } finally {
      await app.close()
    }
  }
})

test('demo login opens the renter preview without API requests', async ({ page }) => {
  const app = await startModeServer(undefined, apiOrigin)
  try {
    const requests = await interceptRequests(page, (route) => mockApi(route, false))
    await page.goto(app.baseUrl)
    await page.getByRole('button', { name: 'Log in' }).first().click()
    await page.getByLabel('Email').fill('renter@example.test')
    await page.locator('input[name="password"]').fill('demo-password')
    await page.getByRole('button', { name: 'Log in', exact: true }).click()

    await expect(page.getByRole('heading', { name: 'Find a place to call home' })).toBeVisible()
    await expect(page.getByText(/No account was authenticated/)).toBeVisible()
    expect(requests.apiRequests).toEqual([])
  } finally {
    await app.close()
  }
})

test('demo registration opens only the clearly labeled sample workspace', async ({ page }) => {
  const app = await startModeServer(undefined, apiOrigin)
  try {
    const requests = await interceptRequests(page, (route) => mockApi(route, false))
    await page.goto(app.baseUrl)
    await page.getByRole('button', { name: 'Get started' }).first().click()
    await page.getByRole('button', { name: /Boarding-house Owner/ }).click()
    await page.getByLabel('Email').fill('synthetic-owner@example.test')
    await page.locator('input[name="password"]').fill('synthetic-password-123')
    await page.getByLabel('Confirm password').fill('synthetic-password-123')
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page.getByRole('heading', { name: 'Verification preview' })).toBeVisible()
    await expect(page.getByText(/does not collect or verify documents, create an account, or change verification status/)).toBeVisible()
    await page.getByRole('button', { name: 'Continue to Free demo workspace' }).click()
    await expect(page.locator('.app-shell')).toBeVisible()
    expect(requests.apiRequests).toEqual([])
    expect(requests.externalRequests).toEqual([])
  } finally {
    await app.close()
  }
})

test('connected configuration errors show unavailable and make no requests', async ({ page }) => {
  const app = await startModeServer('connected', undefined)
  try {
    const requests = await interceptRequests(page, (route) => mockApi(route, false))
    await page.goto(app.baseUrl)
    await expect(page.getByRole('alert')).toContainText('Connected mode is unavailable')
    await expect(page.getByText('Boardly owner workspace')).toHaveCount(0)
    expect(requests.apiRequests).toEqual([])
    expect(requests.externalRequests).toEqual([])
  } finally {
    await app.close()
  }
})

test('connected mode restores an authenticated session before showing the owner workspace', async ({ page }) => {
  const app = await startModeServer('connected', apiOrigin)
  try {
    const requests = await interceptRequests(page, (route) => mockApi(route, true))
    await page.goto(app.baseUrl)
    await expect(page.getByText('Boardly owner workspace')).toBeVisible()
    await expect(page.getByText('pilot-owner@example.test').first()).toBeVisible()
    expect(requests.apiRequests).toContain('GET /api/v1/auth/session')
    expect(requests.externalRequests).toEqual([])
  } finally {
    await app.close()
  }
})

test('owner sample workspace actions work without sending data to the backend', async ({ page }) => {
  const app = await startModeServer(undefined, apiOrigin)
  try {
    const requests = await interceptRequests(page, (route) => mockApi(route, false))
    await page.goto(app.baseUrl, { waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: 'Log in' }).first().click()
    await page.getByRole('button', { name: 'Preview owner dashboard (mock data)' }).first().click()

    await expect(page.getByRole('heading', { name: 'Your boarding house at a glance' })).toBeVisible()
    await page.getByRole('button', { name: 'Rooms', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'All rooms' })).toBeVisible()
    await expect(page.getByText('Showing 5 of 5 rooms')).toBeVisible()
    await expect(page.getByText('Free room limit reached')).toBeVisible()
    expect(requests.apiRequests).toEqual([])
    expect(requests.externalRequests).toEqual([])
  } finally {
    await app.close()
  }
})

test('renter sample requests and messages work only in the page preview', async ({ page }) => {
  const app = await startModeServer(undefined, apiOrigin)
  try {
    const requests = await interceptRequests(page, (route) => mockApi(route, false))
    await page.goto(app.baseUrl, { waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: 'Log in' }).first().click()
    await page.getByRole('button', { name: 'Open renter mock preview' }).click()

    await expect(page.getByRole('heading', { name: 'Find a place to call home' })).toBeVisible()
    await page.getByLabel('Note to owner').fill('Fictional visit request for the interface preview.')
    await page.getByRole('button', { name: 'Add sample request' }).click()
    await expect(page.getByRole('heading', { name: 'My requests' })).toBeVisible()
    await expect(page.getByText('Fictional visit request for the interface preview.')).toBeVisible()

    await page.getByRole('button', { name: 'Find a room', exact: true }).click()
    await page.getByRole('button', { name: 'Message owner' }).click()
    await page.getByRole('button', { name: 'Messages', exact: true }).click()
    await page.getByLabel('Write a sample message').fill('Fictional follow-up message.')
    await page.getByRole('button', { name: 'Send sample message' }).click()
    await expect(page.locator('.thread-messages').getByText('Fictional follow-up message.', { exact: true })).toBeVisible()
    expect(requests.apiRequests).toEqual([])
    expect(requests.externalRequests.every((origin) => new URL(origin).hostname.endsWith('.tile.openstreetmap.org'))).toBe(true)
  } finally {
    await app.close()
  }
})

test('owner sample dashboard fits a mobile viewport and keeps key actions reachable', async ({ page }) => {
  const app = await startModeServer(undefined, apiOrigin)
  try {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(app.baseUrl, { waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: 'Log in' }).first().click()
    await page.getByRole('button', { name: 'Preview owner dashboard (mock data)' }).first().click()
    await expect(page.getByRole('heading', { name: 'Your boarding house at a glance' })).toBeVisible()
    const dimensions = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }))
    expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport)
    await page.getByRole('button', { name: 'Rooms', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Rooms', exact: true })).toBeVisible()
    await expect(page.getByText('Free room limit reached')).toBeVisible()
  } finally {
    await app.close()
  }
})

test('renter account can submit and review a stay request without exposing owner data', async ({ page }) => {
  const app = await startModeServer('connected', apiOrigin)
  let authenticated = false
  try {
    const requests = await interceptRequests(page, async (route) => {
      const url = new URL(route.request().url())
      if (url.pathname === '/api/v1/auth/session') {
        await route.fulfill(authenticated
          ? { status: 200, contentType: 'application/json', body: JSON.stringify({ email: 'renter@example.test', csrf_token: 'renter-csrf', platform_role: 'renter', verification_status: 'renter', is_verified: false }) }
          : { status: 401, contentType: 'application/json', body: JSON.stringify({ detail: 'Authentication required.' }) })
        return
      }
      if (url.pathname === '/api/v1/auth/renter/register') {
        authenticated = true
        await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ email: 'renter@example.test', csrf_token: 'renter-csrf', platform_role: 'renter', verification_status: 'renter', is_verified: false }) })
        return
      }
      if (url.pathname === '/api/v1/public/listings') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [{ id: 'property-1', name: 'Sample House', address_line1: '1 Test Street', barangay: 'Test Barangay', city: 'Test City', province: 'Test Province', postal_code: '8000', description: 'A live listing.', amenities: [], available_rooms: 1, rooms: [{ id: 'room-1', name: 'Room 01', room_number: '01', bed_count: 1, room_type: 'single', room_style: 'standard', bathroom_access: 'shared', monthly_rent: '6500.00', availability_status: 'available', amenities: [] }] }] }) })
        return
      }
      if (url.pathname === '/api/v1/renter/stay-requests' && route.request().method() === 'GET') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [] }) })
        return
      }
      if (url.pathname === '/api/v1/public/stay-requests' && route.request().method() === 'POST') {
        await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: 'request-1', property_name: 'Sample House', room_name: 'Room 01', status: 'pending', owner_response: null, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' }) })
        return
      }
      if (url.pathname === '/api/v1/auth/logout') {
        await route.fulfill({ status: 204 })
        return
      }
      await mockApi(route, false)
    })

    await page.goto(app.baseUrl)
    await page.getByRole('button', { name: 'Log in' }).first().click()
    await page.getByRole('button', { name: 'Create a renter account' }).click()
    await page.getByLabel('Nickname').fill('Renter One')
    await page.getByLabel('Email').fill('renter@example.test')
    await page.locator('input[name="password"]').fill('renter-password-123')
    await page.locator('input[name="confirmPassword"]').fill('renter-password-123')
    await page.getByRole('button', { name: 'Continue to room finder' }).click()
    await expect(page.getByRole('heading', { name: 'Find your next room' })).toBeVisible()
    await page.getByLabel('Your name').fill('Renter One')
    await page.getByLabel('Phone number').fill('+639171234567')
    await page.getByLabel('Message (optional)').fill('I would like to view this room.')
    await page.getByRole('button', { name: 'Send stay request' }).click()
    await expect(page.getByText('Stay request sent. The owner will review it from their workspace.')).toBeVisible()
    expect(requests.apiRequests).toContain('POST /api/v1/auth/renter/register')
    expect(requests.apiRequests).toContain('POST /api/v1/public/stay-requests')
    expect(requests.externalRequests).toEqual([])
  } finally {
    await app.close()
  }
})

test('authenticated owner dashboard loads live summary and property records', async ({ page }) => {
  const app = await startModeServer('connected', apiOrigin)
  try {
    const requests = await interceptRequests(page, (route) => mockApi(route, true))
    await page.goto(app.baseUrl)
    await expect(page.getByRole('heading', { name: 'Your real dashboard' })).toBeVisible()
    await expect(page.getByText('These figures come from your authenticated Boardly records.')).toBeVisible()
    await expect(page.getByText('Financial snapshot')).toBeVisible()
    expect(requests.apiRequests).toContain('GET /api/v1/auth/session')
    expect(requests.apiRequests).toContain('GET /api/v1/dashboard/summary')
    expect(requests.apiRequests).toContain('GET /api/v1/properties')
    expect(requests.apiRequests).toContain('GET /api/v1/dashboard/recent-payments')
    expect(requests.externalRequests).toEqual([])
  } finally {
    await app.close()
  }
})

test('owner dashboard scopes summary metrics to the selected property', async ({ page }) => {
  const app = await startModeServer('connected', apiOrigin)
  const properties = [
    {
      id: 'property-a', name: 'Spring House', rooms: [
        { id: 'room-a1', property_id: 'property-a', name: 'Room A1', status: 'occupied', rent_amount: 6500 },
        { id: 'room-a2', property_id: 'property-a', name: 'Room A2', status: 'available', rent_amount: 6500 },
      ],
    },
    {
      id: 'property-b', name: 'Azure House', rooms: [
        { id: 'room-b1', property_id: 'property-b', name: 'Room B1', status: 'available', rent_amount: 7000 },
      ],
    },
  ]
  const summaryPropertyIds: string[] = []
  try {
    const requests = await interceptRequests(page, async (route) => {
      const url = new URL(route.request().url())
      if (url.pathname === '/api/v1/auth/session') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ email: 'pilot-owner@example.test', csrf_token: 'synthetic-csrf-token' }) })
        return
      }
      if (url.pathname === '/api/v1/properties' && route.request().method() === 'GET') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: properties }) })
        return
      }
      if (url.pathname === '/api/v1/dashboard/summary') {
        const propertyId = url.searchParams.get('property_id') ?? ''
        summaryPropertyIds.push(propertyId)
        const selected = propertyId === 'property-b' ? { total: 1, occupied: 0, received: '2000.00' } : propertyId === 'property-a' ? { total: 2, occupied: 1, received: '1000.00' } : { total: 3, occupied: 1, received: '3000.00' }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            period: { from: '2026-01-01', to: '2026-01-31' }, basis: 'cash', currency: 'PHP',
            rooms: { total: selected.total, occupied: selected.occupied }, rent_charges_due: '0.00', rent_received_net: selected.received,
            other_income_received: '0.00', expenses_paid: '0.00', outstanding_as_of_end: '0.00', overdue_as_of_end: '0.00', net_cash_result: selected.received,
          }),
        })
        return
      }
      if (url.pathname === '/api/v1/dashboard/recent-payments') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [] }) })
        return
      }
      await mockApi(route, true)
    })

    await page.goto(app.baseUrl)
    await expect(page.getByRole('heading', { name: 'Your real dashboard' })).toBeVisible()
    await expect(page.getByLabel('Dashboard property')).toHaveValue('property-a')
    await expect(page.locator('.stat-card').filter({ hasText: 'Rent received' }).getByText(/1,000/)).toBeVisible()

    await page.getByLabel('Dashboard property').selectOption('property-b')
    await expect(page.getByLabel('Dashboard property')).toHaveValue('property-b')
    await expect(page.locator('.stat-card').filter({ hasText: 'Rent received' }).getByText(/2,000/)).toBeVisible()
    await expect(page.locator('.stat-card').filter({ hasText: 'Occupancy' }).getByText('0%')).toBeVisible()
    expect(summaryPropertyIds).toContain('property-a')
    expect(summaryPropertyIds).toContain('property-b')
    expect(requests.apiRequests).toContain('GET /api/v1/dashboard/recent-payments')
    expect(requests.externalRequests).toEqual([])
  } finally {
    await app.close()
  }
})

test('owner dashboard refreshes after a property is created and logout returns to sign-in', async ({ page }) => {
  const app = await startModeServer('connected', apiOrigin)
  const properties: Record<string, unknown>[] = []
  let summaryRequests = 0
  let sessionReads = 0
  try {
    const requests = await interceptRequests(page, async (route) => {
      const url = new URL(route.request().url())
      if (url.pathname === '/api/v1/auth/session') {
        sessionReads += 1
        await route.fulfill(sessionReads === 1
          ? {
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              email: 'pilot-owner@example.test',
              csrf_token: 'synthetic-csrf-token',
              platform_role: 'owner',
              verification_status: 'verified',
              is_verified: true,
            }),
          }
          : { status: 401, contentType: 'application/json', body: JSON.stringify({ detail: 'Authentication required.' }) })
        return
      }
      if (url.pathname === '/api/v1/dashboard/summary') {
        summaryRequests += 1
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            period: { from: '2026-01-01', to: '2026-01-31' },
            basis: 'cash', currency: 'PHP',
            rooms: { total: properties.reduce((total, property) => total + ((property.rooms as unknown[] | undefined)?.length ?? 0), 0), occupied: 0 },
            rent_charges_due: '0.00', rent_received_net: '0.00', other_income_received: '0.00',
            expenses_paid: '0.00', outstanding_as_of_end: '0.00', overdue_as_of_end: '0.00', net_cash_result: '0.00',
          }),
        })
        return
      }
      if (url.pathname === '/api/v1/properties' && route.request().method() === 'GET') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: properties }) })
        return
      }
      if (url.pathname === '/api/v1/properties' && route.request().method() === 'POST') {
        const property = {
          id: 'synthetic-property-1',
          name: 'Synthetic House',
          address_line1: '1 Test Street',
          barangay: 'Test Barangay',
          city: 'Test City',
          province: 'Test Province',
          postal_code: '8000',
          description: '',
          status: 'draft',
          image_url: null,
          amenities: [],
          rooms: [],
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        }
        properties.push(property)
        await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(property) })
        return
      }
      const roomMatch = url.pathname.match(/^\/api\/v1\/properties\/([^/]+)\/rooms$/)
      if (roomMatch && route.request().method() === 'POST') {
        const property = properties.find((item) => item.id === roomMatch[1])
        if (!property) {
          await route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'Property not found.' }) })
          return
        }
        const room = {
          id: 'synthetic-room-1',
          property_id: roomMatch[1],
          name: 'Room 01',
          room_number: '01',
          bed_count: 1,
          room_type: 'single',
          room_style: 'standard',
          bathroom_access: 'shared',
          rent_amount: '6500.00',
          availability_status: 'available',
          status: 'available',
          amenities: [],
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        }
        property.rooms = [...((property.rooms as unknown[]) ?? []), room]
        await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(room) })
        return
      }
      if (url.pathname === '/api/v1/auth/logout') {
        await route.fulfill({ status: 204 })
        return
      }
      await mockApi(route, true)
    })

    await page.goto(app.baseUrl)
    await expect(page.getByRole('heading', { name: 'Your real dashboard' })).toBeVisible()
    await page.getByRole('button', { name: 'Properties & rooms' }).click()
    await expect(page.getByRole('heading', { name: 'Owner property setup' })).toBeVisible()
    await page.getByPlaceholder('Property name').fill('Synthetic House')
    await page.getByPlaceholder('Address line 1').fill('1 Test Street')
    await page.getByPlaceholder('Barangay').fill('Test Barangay')
    await page.getByPlaceholder('City').fill('Test City')
    await page.getByPlaceholder('Province').fill('Test Province')
    await page.getByPlaceholder('Postal code').fill('8000')
    await page.locator('#new-property-image').setInputFiles(path.join(process.cwd(), 'public/demo-rooms/room-01.jpg'))
    await page.getByRole('button', { name: 'Create property' }).click()
    await expect(page.getByText('Property created: Synthetic House')).toBeVisible()
    await page.getByPlaceholder('Room name').fill('Room 01')
    await page.getByPlaceholder('Room number (e.g. 101)').fill('01')
    await page.getByPlaceholder('Rent amount').fill('6500')
    await page.locator('#new-room-image').setInputFiles(path.join(process.cwd(), 'public/demo-rooms/room-02.jpg'))
    await page.getByRole('button', { name: 'Add room' }).click()
    await expect(page.getByText('Room created: Room 01')).toBeVisible()
    await page.getByRole('button', { name: 'Dashboard' }).click()
    await expect(page.getByRole('heading', { name: 'Your real dashboard' })).toBeVisible()
    await page.getByRole('button', { name: 'Refresh data' }).click()
    await expect(page.locator('.connected-property-card').getByText('Synthetic House')).toBeVisible()
    await expect(page.getByText('1 room · 0 occupied')).toBeVisible()
    expect(summaryRequests).toBeGreaterThanOrEqual(2)
    await page.locator('.connected-owner-account-menu summary').click()
    await page.getByRole('button', { name: 'Log out' }).click()
    await expect(page.getByRole('button', { name: 'Log in' }).first()).toBeVisible()
    expect(requests.apiRequests).toContain('POST /api/v1/properties')
    expect(requests.apiRequests).toContain('POST /api/v1/auth/logout')
    expect(requests.externalRequests).toEqual([])
  } finally {
    await app.close()
  }
})

test('authenticated owner workspace navigates between real sections and settings', async ({ page }) => {
  const app = await startModeServer('connected', apiOrigin)
  try {
    const requests = await interceptRequests(page, (route) => mockApi(route, true))
    await page.goto(app.baseUrl)
    await expect(page.getByRole('heading', { name: 'Your real dashboard' })).toBeVisible()

    await page.getByRole('button', { name: 'Properties & rooms' }).click()
    await expect(page.getByRole('heading', { name: 'Owner property setup' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Your real dashboard' })).toHaveCount(0)

    await page.getByRole('button', { name: 'Tenants' }).click()
    await expect(page.getByRole('heading', { name: 'Tenants and room assignments' })).toBeVisible()

    await page.getByRole('button', { name: 'Stay requests' }).click()
    await expect(page.getByRole('heading', { name: 'Stay requests' })).toBeVisible()

    await page.getByRole('button', { name: 'Finance' }).click()
    await expect(page.getByRole('heading', { name: 'Owner finances' })).toBeVisible()

    await page.getByRole('button', { name: 'Reports' }).click()
    await expect(page.getByRole('heading', { name: 'Reports' })).toBeVisible()
    expect(requests.apiRequests).toContain('GET /api/v1/reports/financial')
    expect(requests.apiRequests).toContain('GET /api/v1/reports/occupancy')

    await page.getByRole('button', { name: 'Verification' }).click()
    await expect(page.getByRole('heading', { name: 'Owner verification' })).toBeVisible()

    await page.locator('.connected-owner-account-menu summary').click()
    await page.getByRole('button', { name: 'Settings' }).click()
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Dark' })).toHaveCount(0)
    await expect(page.locator('.connected-owner-shell')).toHaveClass(/theme-light/)
    await page.getByRole('button', { name: /Lavender Haze/ }).click()
    await expect(page.locator('.connected-owner-shell')).toHaveCSS('--boardly-accent', '#7053a3')
    await page.getByRole('button', { name: 'Save appearance' }).click()
    await expect(page.getByText('Appearance saved.')).toBeVisible()
    expect(requests.externalRequests).toEqual([])
  } finally {
    await app.close()
  }
})

test('reviewer logout revokes the backend session before returning to sign-in', async ({ page }) => {
  const app = await startModeServer('connected', apiOrigin)
  let sessionReads = 0
  const logoutRequests: string[] = []
  try {
    const requests = await interceptRequests(page, async (route) => {
      const url = new URL(route.request().url())
      if (url.pathname === '/api/v1/auth/session') {
        sessionReads += 1
        await route.fulfill(sessionReads === 1
          ? {
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              email: 'reviewer@example.test',
              csrf_token: 'synthetic-reviewer-csrf-token',
              platform_role: 'verification_reviewer',
              verification_status: 'staff',
              is_verified: false,
            }),
          }
          : { status: 401, contentType: 'application/json', body: JSON.stringify({ detail: 'Authentication required.' }) })
        return
      }
      if (url.pathname === '/api/v1/verification/reviewer/cases') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [] }) })
        return
      }
      if (url.pathname === '/api/v1/auth/logout' && route.request().method() === 'POST') {
        logoutRequests.push(route.request().method())
        await route.fulfill({ status: 204 })
        return
      }
      await mockApi(route, false)
    })

    await page.goto(app.baseUrl)
    await expect(page.getByText('Boardly verification dashboard')).toBeVisible()
    await page.getByRole('button', { name: 'Log out' }).click()
    await expect(page.getByRole('button', { name: 'Log in' }).first()).toBeVisible()
    await expect(page.getByText('Boardly verification dashboard')).toHaveCount(0)
    expect(logoutRequests).toEqual(['POST'])
    expect(sessionReads).toBe(2)
    expect(requests.externalRequests).toEqual([])
  } finally {
    await app.close()
  }
})

test('a rejected connected session never opens the owner workspace or public registration', async ({ page }) => {
  const app = await startModeServer('connected', apiOrigin)
  try {
    const requests = await interceptRequests(page, (route) => mockApi(route, false))
    await page.goto(app.baseUrl)
    await expect(page.getByRole('button', { name: 'Log in' }).first()).toBeVisible()
    await page.getByRole('button', { name: 'Log in' }).first().click()
    await expect(page.getByRole('heading', { name: 'Log in to your account' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Create an owner account' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Get started' })).toHaveCount(0)
    await expect(page.getByText('Boardly owner workspace')).toHaveCount(0)
    expect(requests.apiRequests).toContain('GET /api/v1/auth/session')
    expect(requests.externalRequests).toEqual([])
  } finally {
    await app.close()
  }
})

test('API origin validation accepts only absolute origins and permits HTTP localhost only in development', async () => {
  const app = await startModeServer('connected', apiOrigin)
  try {
    const api = await app.server.ssrLoadModule('/src/features/auth/api.ts') as {
      resolveFrontendMode: (mode: string | undefined, origin: string | undefined, isDevelopment: boolean) => { kind: string }
    }
    expect(api.resolveFrontendMode(undefined, apiOrigin, false)).toEqual({ kind: 'demo' })
    expect(api.resolveFrontendMode('not-connected', undefined, false)).toEqual({ kind: 'demo' })
    expect(api.resolveFrontendMode('connected', apiOrigin, false)).toEqual({ kind: 'connected', apiOrigin })
    expect(api.resolveFrontendMode('connected', '/', false)).toEqual({ kind: 'connected', apiOrigin: '' })
    expect(api.resolveFrontendMode('connected', 'http://localhost:8000', true)).toEqual({ kind: 'connected', apiOrigin: 'http://localhost:8000' })

    for (const invalidOrigin of [undefined, '/api', 'https://user:pass@api.boardly.test', 'https://api.boardly.test/v1', 'https://api.boardly.test/.', 'https://api.boardly.test?x=1', 'https://api.boardly.test?', 'https://api.boardly.test#fragment', 'https://api.boardly.test#', 'https://api.boardly.test\n', 'http://api.boardly.test', 'http://localhost:8000']) {
      expect(api.resolveFrontendMode('connected', invalidOrigin, false).kind).toBe('unavailable')
    }
    expect(api.resolveFrontendMode('connected', 'http://api.boardly.test', true).kind).toBe('unavailable')
  } finally {
    await app.close()
  }
})

test('API errors show actionable user details without exposing server or developer internals', async () => {
  const app = await startModeServer('connected', apiOrigin)
  try {
    const api = await app.server.ssrLoadModule('/src/features/auth/api.ts') as {
      createApiError: (status: number, detail: unknown) => Error
      formatUserError: (error: unknown, fallback?: string) => string
    }

    const validationError = api.createApiError(422, [
      { loc: ['body', 'monthly_rent'], msg: 'Input should be greater than 0' },
    ])
    expect(api.formatUserError(validationError)).toBe('Monthly rent: Input should be greater than 0')

    const serverError = api.createApiError(500, 'Database password leaked in a developer traceback')
    expect(api.formatUserError(serverError)).toBe('The server could not complete your request. Please try again later.')
    expect(api.formatUserError(new Error('SQLAlchemy connection failed with private details'))).toBe('Something went wrong. Please try again.')
    expect(api.formatUserError(new TypeError('Failed to fetch'))).toBe('We could not connect to the server. Check your connection and try again.')
  } finally {
    await app.close()
  }
})

test('connected frontend refuses registration requests but does not claim to secure the backend endpoint', async ({ page }) => {
  const app = await startModeServer('connected', apiOrigin)
  try {
    const requests = await interceptRequests(page, (route) => mockApi(route, false))
    const api = await app.server.ssrLoadModule('/src/features/auth/api.ts') as {
      establishSession: (endpoint: '/api/v1/auth/login' | '/api/v1/auth/register', email: string, password: string) => Promise<unknown>
    }
    await expect(api.establishSession('/api/v1/auth/register', 'synthetic-owner@example.test', 'synthetic-password-123'))
      .rejects.toThrow('invitation-only')
    expect(requests.apiRequests).toEqual([])
    expect(requests.externalRequests).toEqual([])
  } finally {
    await app.close()
  }
})
