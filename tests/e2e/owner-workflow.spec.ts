import { expect, test, type Browser, type Page } from '@playwright/test'
import react from '@vitejs/plugin-react'
import { createHash, randomBytes } from 'node:crypto'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import os from 'node:os'
import path from 'node:path'
import { createServer, type ViteDevServer } from 'vite'

const root = process.cwd()
const backend = path.join(root, 'Backend')
const python = path.join(root, '.venv', 'Scripts', 'python.exe')
const databaseUrl = process.env.BOARDLY_E2E_DATABASE_URL
if (!databaseUrl) throw new Error('Set BOARDLY_E2E_DATABASE_URL to the isolated disposable local PostgreSQL database.')

const safeEnvironment = {
  PATH: process.env.PATH ?? '',
  SYSTEMROOT: process.env.SYSTEMROOT ?? '',
  WINDIR: process.env.WINDIR ?? '',
  TEMP: process.env.TEMP ?? '',
  TMP: process.env.TMP ?? '',
  BOARDLY_E2E_DATABASE_URL: databaseUrl,
  BOARDLY_RATE_LIMIT_HMAC_KEY: randomBytes(32).toString('hex'),
  BOARDLY_ENV: 'development',
  BOARDLY_CORS_ORIGINS: 'http://127.0.0.1:5173',
}

let viteServer: ViteDevServer | undefined
let isolatedEnvDir: string | undefined

test.beforeAll(async () => {
  isolatedEnvDir = await mkdtemp(path.join(os.tmpdir(), 'boardly-e2e-empty-env-'))
  for (const key of Object.keys(process.env)) {
    if (key.startsWith('VITE_')) delete process.env[key]
  }
  process.env.VITE_API_BASE_URL = 'http://127.0.0.1:8000'
  viteServer = await createServer({
    configFile: false,
    root,
    envDir: isolatedEnvDir,
    define: {
      'import.meta.env.VITE_BOARDLY_MODE': JSON.stringify('connected'),
      'import.meta.env.VITE_API_BASE_URL': JSON.stringify('http://127.0.0.1:8000'),
    },
    plugins: [react()],
    server: { host: '127.0.0.1', port: 5173, strictPort: true },
  })
  await viteServer.listen()
})

test.afterAll(async () => {
  try {
    await viteServer?.close()
  } finally {
    if (isolatedEnvDir) await rm(isolatedEnvDir, { recursive: true, force: true })
  }
})

async function startBackend(): Promise<ChildProcess> {
  const child = spawn(python, ['scripts/e2e_server.py'], {
    cwd: backend,
    env: safeEnvironment,
    stdio: 'ignore',
    windowsHide: true,
  })
  for (let attempt = 0; attempt < 120; attempt += 1) {
    if (child.exitCode !== null) throw new Error('The isolated backend stopped before becoming healthy.')
    try {
      const response = await fetch('http://127.0.0.1:8000/health')
      if (response.ok) return child
    } catch { /* Wait for the local backend to start. */ }
    await delay(500)
  }
  child.kill()
  throw new Error('The isolated backend did not become healthy within 60 seconds.')
}

async function stopBackend(child: ChildProcess) {
  if (child.exitCode !== null) return
  child.kill()
  await Promise.race([once(child, 'exit'), delay(5000)])
}

async function makeOwner(page: Page, email: string, password: string) {
  const invitationProcess = spawn(python, ['scripts/e2e_owner_invitation.py'], {
    cwd: backend,
    env: safeEnvironment,
    stdio: ['pipe', 'pipe', 'ignore'],
    windowsHide: true,
  })
  let invitationToken = ''
  invitationProcess.stdout.setEncoding('utf8').on('data', (chunk: string) => { invitationToken += chunk })
  invitationProcess.stdin.end(`${email}\n`)
  const [invitationCode] = await once(invitationProcess, 'close') as [number]
  if (invitationCode !== 0) throw new Error('Could not issue the synthetic owner invitation.')
  invitationToken = invitationToken.trim()
  if (!/^[A-Za-z0-9_-]{20,128}$/.test(invitationToken)) throw new Error('The synthetic invitation token was invalid.')

  const registration = await page.context().request.post('http://127.0.0.1:8000/api/v1/auth/register', {
    headers: { Origin: 'http://127.0.0.1:5173' },
    data: { email, password, invitation_token: invitationToken },
  })
  expect(registration.status(), await registration.text()).toBe(201)
  await page.goto('/')
  await expect(page.getByText('Boardly owner workspace')).toBeVisible()
}

async function expireCurrentSession(page: Page) {
  const cookie = (await page.context().cookies('http://127.0.0.1:8000'))
    .find((item) => item.name === 'boardly_session_dev')
  expect(cookie, 'development session cookie should exist').toBeTruthy()
  const digest = createHash('sha256').update(cookie!.value).digest('hex')
  const child = spawn(python, ['scripts/e2e_expire_session.py'], {
    cwd: backend,
    env: { ...safeEnvironment, BOARDLY_E2E_DATABASE_URL: databaseUrl! },
    stdio: ['pipe', 'ignore', 'ignore'],
    windowsHide: true,
  })
  child.stdin.end(`${digest}\n`)
  const [code] = await once(child, 'exit') as [number]
  if (code !== 0) throw new Error('The exact, synthetic test session could not be expired in the disposable database.')
}

async function getSyntheticOwnerId(email: string): Promise<string> {
  const child = spawn(python, ['scripts/e2e_owner_id.py'], {
    cwd: backend,
    env: safeEnvironment,
    stdio: ['pipe', 'pipe', 'ignore'],
    windowsHide: true,
  })
  let output = ''
  child.stdout.setEncoding('utf8').on('data', (chunk: string) => { output += chunk })
  child.stdin.end(`${email}\n`)
  const [code] = await once(child, 'close') as [number]
  if (code !== 0) throw new Error('Could not resolve the synthetic owner ID from the disposable test database.')
  const ownerId = output.trim()
  if (!/^[0-9a-f-]{36}$/i.test(ownerId)) throw new Error('The synthetic test database returned an invalid owner ID.')
  return ownerId
}

test.describe('authenticated owner workspace', () => {
  test.setTimeout(240_000)

  test('verifies owner workflows, rent-charge creation, isolation, and persistence', async ({ browser }: { browser: Browser }) => {
    let backendProcess = await startBackend()
    const context = await browser.newContext()
    const page = await context.newPage()
    const apiFailures: string[] = []
    page.on('response', (response) => {
      if (response.url().startsWith('http://127.0.0.1:8000/') && response.status() >= 400) {
        apiFailures.push(`${response.request().method()} ${new URL(response.url()).pathname} ${response.status()}`)
      }
    })
    const suffix = `${Date.now()}-${randomBytes(3).toString('hex')}`
    const email = `owner-${suffix}@example.test`
    const password = 'synthetic-boardly-password-2026'
    let propertyName = `E2E House ${suffix}`
    let propertyId = ''
    try {
      await makeOwner(page, email, password)

      // Invalid credentials must be rejected and successful login must restore the owner workspace.
      await page.getByRole('button', { name: 'Log out' }).click()
      await page.getByRole('button', { name: 'Log in' }).first().click()
      await page.getByLabel('Email').fill(email)
      await page.locator('input[name="password"]').fill('invalid synthetic password')
      await page.getByRole('button', { name: 'Log in', exact: true }).click()
      await expect(page.getByRole('status').filter({ hasText: /invalid|unable|credentials|sign in|incorrect/i })).toBeVisible()
      // The approved progressive delay starts at one second after a first failure.
      await page.waitForTimeout(1_200)
      await page.locator('input[name="password"]').fill(password)
      await page.getByRole('button', { name: 'Log in', exact: true }).click()
      await expect(page.getByText('Boardly owner workspace')).toBeVisible()
      await page.getByRole('button', { name: 'Properties & rooms' }).click()

      // The server must reject a state-changing request after the browser CSRF header is stripped.
      let csrfRejectionSeen = false
      await page.route('**/api/v1/properties', async (route) => {
        if (route.request().method() !== 'POST') return route.continue()
        const headers = { ...route.request().headers() }
        delete headers['x-csrf-token']
        const response = await route.fetch({ headers })
        csrfRejectionSeen = response.status() === 403
        await route.fulfill({ response })
      })
      await fillProperty(page, propertyName)
      await page.locator('#new-property-image').setInputFiles(path.join(root, 'public/demo-rooms/room-01.jpg'))
      await page.getByRole('button', { name: 'Create property' }).click()
      await expect(page.getByRole('status').filter({ hasText: /CSRF validation failed/i })).toBeVisible()
      expect(csrfRejectionSeen).toBe(true)
      await page.unroute('**/api/v1/properties')
      const createdResponsePromise = page.waitForResponse((response) => response.url().endsWith('/api/v1/properties') && response.request().method() === 'POST' && response.status() === 201)
      const createPropertyForm = page.getByRole('form', { name: 'Create property form' })
      await createPropertyForm.getByLabel('CCTV').check()
      await createPropertyForm.locator('input[type="file"]').setInputFiles(path.join(root, 'public/demo-rooms/room-01.jpg'))
      await page.getByRole('button', { name: 'Create property' }).click()
      await expect(page.getByText(`Property created: ${propertyName}`)).toBeVisible()
      const createdResponse = await createdResponsePromise
      propertyId = (await createdResponse.json()).id as string
      expect((await createdResponse.json()).amenities).toEqual(['cctv'])

      const editPropertyButton = page.getByRole('button', { name: `Edit property ${propertyName}` })
      await editPropertyButton.click()
      const propertyEditForm = page.getByRole('form', { name: `Edit property ${propertyName}` })
      await propertyEditForm.getByLabel('Edit property name').fill('   ')
      const invalidPropertyUpdate = page.waitForResponse((response) => response.url() === `http://127.0.0.1:8000/api/v1/properties/${propertyId}` && response.request().method() === 'PATCH')
      await propertyEditForm.getByRole('button', { name: 'Save property changes' }).click()
      expect((await invalidPropertyUpdate).status()).toBe(422)
      await expect(propertyEditForm.getByRole('alert')).toContainText(/at least 1 character|cannot be empty/i)
      propertyName = `${propertyName} Updated`
      await propertyEditForm.getByLabel('Edit property name').fill(propertyName)
      await propertyEditForm.getByLabel('Edit city').fill('Cebu City')
      await propertyEditForm.getByLabel('CCTV').uncheck()
      await propertyEditForm.getByLabel('Generator').check()
      const propertyUpdatePromise = page.waitForResponse((response) => response.url() === `http://127.0.0.1:8000/api/v1/properties/${propertyId}` && response.request().method() === 'PATCH' && response.status() === 200)
      await propertyEditForm.getByRole('button', { name: 'Save property changes' }).click()
      const propertyUpdateResponse = await propertyUpdatePromise
      expect(propertyUpdateResponse.status()).toBe(200)
      expect((await propertyUpdateResponse.json()).amenities).toEqual(['generator'])
      await expect(page.getByText(`Property updated: ${propertyName}`)).toBeVisible()
      await expect(page.getByText(/Cebu City/).first()).toBeVisible()
      await expect(page.getByLabel('Saved property amenities')).toContainText('Generator')

      await page.getByRole('button', { name: `Edit property ${propertyName}` }).click()
      const propertyAmenityForm = page.getByRole('form', { name: `Edit property ${propertyName}` })
      await propertyAmenityForm.getByLabel('Generator').uncheck()
      await propertyAmenityForm.getByLabel('Free Wi-Fi').check()
      let amenityCsrfRejected = false
      await page.route(`**/api/v1/properties/${propertyId}`, async (route) => {
        if (route.request().method() !== 'PATCH') return route.continue()
        const headers = { ...route.request().headers() }
        delete headers['x-csrf-token']
        const response = await route.fetch({ headers })
        amenityCsrfRejected = response.status() === 403
        await route.fulfill({ response })
      })
      await propertyAmenityForm.getByRole('button', { name: 'Save property changes' }).click()
      await expect(propertyAmenityForm.getByRole('alert')).toContainText(/CSRF validation failed/i)
      expect(amenityCsrfRejected).toBe(true)
      await expect(page.getByLabel('Saved property amenities')).toContainText('Generator')
      await page.unroute(`**/api/v1/properties/${propertyId}`)
      const propertyAmenitySave = page.waitForResponse((response) => response.url() === `http://127.0.0.1:8000/api/v1/properties/${propertyId}` && response.request().method() === 'PATCH' && response.status() === 200)
      await propertyAmenityForm.getByRole('button', { name: 'Save property changes' }).click()
      expect((await (await propertyAmenitySave).json()).amenities).toEqual(['wifi'])
      await expect(page.getByLabel('Saved property amenities')).toContainText('Free Wi-Fi')

      // Property and room creation, then synthetic tenant and room assignment.
      await page.getByPlaceholder('Room name').fill('E2E Room 01')
      await page.getByPlaceholder('Room number (e.g. 101)').fill(`E2E-${suffix}`)
      await page.getByLabel('Beds in this room').fill('2')
      await createRoomForm.getByLabel('Room style').selectOption('studio')
      await createRoomForm.getByLabel('Bathroom access').selectOption('private')
      await page.getByPlaceholder('Rent amount').fill('8000')
      const createRoomForm = page.getByRole('form', { name: 'Create room form' })
      await createRoomForm.getByLabel('Window').check()
      await createRoomForm.locator('input[type="file"]').setInputFiles(path.join(root, 'public/demo-rooms/room-02.jpg'))
      const createdRoomPromise = page.waitForResponse((response) => response.url().includes('/rooms') && response.request().method() === 'POST' && response.status() === 201)
      await page.getByRole('button', { name: 'Add room' }).click()
      await expect(page.getByText(/Room created: E2E Room 01/)).toBeVisible()
      const createdRoomResponse = await createdRoomPromise
      const roomId = (await createdRoomResponse.json()).id as string
      expect(await createdRoomResponse.json()).toMatchObject({ room_number: `E2E-${suffix}`, bed_count: 2, amenities: ['window'] })

      await page.getByRole('button', { name: 'Tenants' }).click()
      await page.getByLabel('Full name').fill(`Synthetic Tenant ${suffix}`)
      await page.getByRole('checkbox', { name: /communicated the tenant privacy notice/i }).check()
      await page.getByRole('button', { name: 'Save tenant' }).click()
      await expect(page.getByText('Tenant record saved.')).toBeVisible()
      await page.getByLabel('Agreed monthly rent').fill('8000.00')
      await page.getByRole('button', { name: 'Start assignment' }).click()
      await expect(page.getByText('Room assignment started.')).toBeVisible()
      await page.getByLabel(`Presence for Synthetic Tenant ${suffix}`).selectOption('at_property')
      await page.getByRole('button', { name: 'Save presence' }).click()
      await expect(page.getByText('Tenant presence updated.')).toBeVisible()

      await page.getByRole('button', { name: 'Properties & rooms' }).click()
      const roomEditButton = page.getByRole('button', { name: 'Edit room E2E Room 01' })
      await roomEditButton.click()
      const roomEditForm = page.getByRole('form', { name: 'Edit room E2E Room 01' })
      await expect(roomEditForm.getByText('Availability is controlled by the active assignment.')).toBeVisible()
      await expect(roomEditForm.getByLabel('Edit room availability')).toHaveCount(0)
      await roomEditForm.getByLabel('Edit room name').fill('E2E Room Updated')
      await roomEditForm.getByLabel('Edit rent amount').fill('0.00')
      const invalidRoomUpdate = page.waitForResponse((response) => response.url() === `http://127.0.0.1:8000/api/v1/rooms/${roomId}` && response.request().method() === 'PATCH')
      await roomEditForm.getByRole('button', { name: 'Save room changes' }).click()
      expect((await invalidRoomUpdate).status()).toBe(422)
      await expect(roomEditForm.getByRole('alert')).toContainText(/greater than 0/i)
      await roomEditForm.getByLabel('Edit rent amount').fill('8300.50')
      await roomEditForm.getByLabel('Window').uncheck()
      await roomEditForm.getByLabel('Air conditioning').check()
      const roomUpdatePromise = page.waitForResponse((response) => response.url() === `http://127.0.0.1:8000/api/v1/rooms/${roomId}` && response.request().method() === 'PATCH' && response.status() === 200)
      await roomEditForm.getByRole('button', { name: 'Save room changes' }).click()
      const updatedRoomResponse = await roomUpdatePromise
      expect(await updatedRoomResponse.json()).toMatchObject({ name: 'E2E Room Updated', rent_amount: 8300.5, status: 'occupied', amenities: ['air_conditioning'] })
      await expect(page.getByText('Room updated: E2E Room Updated')).toBeVisible()
      await expect(page.getByText('Occupied · active assignment')).toBeVisible()
      await page.getByRole('button', { name: 'Edit room E2E Room Updated' }).click()
      const clearRoomAmenitiesForm = page.getByRole('form', { name: 'Edit room E2E Room Updated' })
      await clearRoomAmenitiesForm.getByLabel('Air conditioning').uncheck()
      const clearedRoomResponsePromise = page.waitForResponse((response) => response.url() === `http://127.0.0.1:8000/api/v1/rooms/${roomId}` && response.request().method() === 'PATCH' && response.status() === 200)
      await clearRoomAmenitiesForm.getByRole('button', { name: 'Save room changes' }).click()
      expect((await (await clearedRoomResponsePromise).json()).amenities).toEqual([])
      await expect(page.getByLabel('Saved room amenities for E2E Room Updated')).toContainText('None')
      await page.getByRole('button', { name: 'Edit room E2E Room Updated' }).click()
      const restoreRoomAmenitiesForm = page.getByRole('form', { name: 'Edit room E2E Room Updated' })
      await restoreRoomAmenitiesForm.getByLabel('Air conditioning').check()
      const restoredRoomResponsePromise = page.waitForResponse((response) => response.url() === `http://127.0.0.1:8000/api/v1/rooms/${roomId}` && response.request().method() === 'PATCH' && response.status() === 200)
      await restoreRoomAmenitiesForm.getByRole('button', { name: 'Save room changes' }).click()
      expect((await (await restoredRoomResponsePromise).json()).amenities).toEqual(['air_conditioning'])

      // Create rent charges, receipts, income, and expenses through the authenticated browser UI.
      // The finance workspace has an explicit refresh control for records created after initial load.
      await page.getByRole('button', { name: 'Finance' }).click()
      await page.getByRole('button', { name: 'Refresh' }).click()
      const assignmentOption = page.getByLabel('Active room assignment').locator('option').filter({ hasText: `Synthetic Tenant ${suffix}` })
      await expect(assignmentOption).toHaveCount(1)
      const assignmentId = await assignmentOption.getAttribute('value')
      expect(assignmentId).toBeTruthy()
      await page.getByLabel('Active room assignment').selectOption(assignmentId!)
      const month = new Date().toISOString().slice(0, 7)
      const today = new Date().toISOString().slice(0, 10)
      await page.getByLabel('Rental month').fill(month)
      await page.getByLabel('Due date').fill(today)
      await page.getByLabel('Amount (PHP)').fill('8000.00')
      const chargeResponsePromise = page.waitForResponse((response) => response.url().includes(`/assignments/${assignmentId}/rent-charges`) && response.request().method() === 'POST')
      await page.getByRole('button', { name: 'Create charge' }).click()
      const chargeResponse = await chargeResponsePromise
      expect(chargeResponse.status()).toBe(201)
      expect(chargeResponse.request().postDataJSON()).toEqual({ period: month, due_date: today, amount: '8000.00' })
      expect(await chargeResponse.json()).toMatchObject({ period: month, outstanding_balance: '8000.00' })
      await expect(page.getByText('Rent charge created.')).toBeVisible()
      await expect(page.getByText(/Balance.*8000\.00/)).toBeVisible()
      await page.getByLabel('Amount (PHP)').fill('8000.00')
      const duplicateChargePromise = page.waitForResponse((response) => response.url().includes(`/assignments/${assignmentId}/rent-charges`) && response.request().method() === 'POST')
      await page.getByRole('button', { name: 'Create charge' }).click()
      expect((await duplicateChargePromise).status()).toBe(409)
      await expect(page.getByRole('alert').filter({ hasText: /already exists for this rental period/i })).toBeVisible()
      await expect(page.getByText(/Balance.*8000\.00/)).toBeVisible()
      await expect(page.locator('.finance-card').filter({ has: page.getByRole('heading', { name: 'Monthly rent charges' }) }).locator('.finance-record').filter({ hasText: month })).toContainText('Open')

      await page.getByLabel('Amount received').fill('0.00')
      await expect(page.getByRole('button', { name: 'Record receipt' })).toBeDisabled()
      await page.getByLabel('Amount received').fill('3000.00')
      const receiptsCard = page.locator('.finance-card').filter({ has: page.getByRole('heading', { name: 'Manual rent receipts' }) })
      await receiptsCard.getByLabel('Received date').fill(today)
      await receiptsCard.getByRole('button', { name: 'Record receipt' }).click()
      await expect(page.getByText('Manual receipt recorded.')).toBeVisible()

      // Receipt reversals are append-only: verify a partial reversal, an over-reversal error,
      // and a full reversal through the browser UI with balances and dashboard totals updated.
      let reversalForm = receiptsCard.locator('form.finance-inline-form').first()
      await reversalForm.getByLabel('Reversal amount').fill('1000.00')
      await reversalForm.getByLabel('Reversal reason').fill('Synthetic partial reversal')
      const partialReversalPromise = page.waitForResponse((response) => response.url().includes('/api/v1/rent-receipts/') && response.url().endsWith('/reversals') && response.request().method() === 'POST')
      await reversalForm.getByRole('button', { name: 'Reverse' }).click()
      expect((await partialReversalPromise).status()).toBe(201)
      await expect(page.getByText('Receipt reversal recorded.')).toBeVisible()
      await expect(page.getByText(/Balance.*6000\.00/)).toBeVisible()
      await expect(receiptsCard).toContainText(/Applied.*2000\.00.*reversed.*1000\.00/s)
      reversalForm = receiptsCard.locator('form.finance-inline-form').first()

      await reversalForm.getByLabel('Reversal amount').fill('2500.00')
      await reversalForm.getByLabel('Reversal reason').fill('Synthetic over reversal')
      const overReversalPromise = page.waitForResponse((response) => response.url().includes('/api/v1/rent-receipts/') && response.url().endsWith('/reversals') && response.request().method() === 'POST')
      await reversalForm.getByRole('button', { name: 'Reverse' }).click()
      expect((await overReversalPromise).status()).toBe(409)
      await expect(page.getByRole('alert').filter({ hasText: /exceeds the receipt amount still applied/i })).toBeVisible()
      await expect(page.getByText(/Balance.*6000\.00/)).toBeVisible()

      await reversalForm.getByLabel('Reversal amount').fill('2000.00')
      await reversalForm.getByLabel('Reversal reason').fill('Synthetic full reversal')
      const fullReversalPromise = page.waitForResponse((response) => response.url().includes('/api/v1/rent-receipts/') && response.url().endsWith('/reversals') && response.request().method() === 'POST')
      await reversalForm.getByRole('button', { name: 'Reverse' }).click()
      expect((await fullReversalPromise).status()).toBe(201)
      await expect(page.getByText('Receipt reversal recorded.')).toBeVisible()
      await expect(page.getByText(/Balance.*8000\.00/)).toBeVisible()
      await expect(receiptsCard).toContainText(/Applied.*0\.00.*reversed.*3000\.00/s)
      await expect(receiptsCard.locator('form.finance-inline-form')).toHaveCount(0)

      // The card locator is reused below for the remaining finance assertions.
      await expect(page.getByText(/Balance.*8000\.00/)).toBeVisible()

      const recordsCard = page.locator('.finance-card').filter({ has: page.getByRole('heading', { name: 'Other income and expenses' }) })
      const incomeForm = recordsCard.locator('form').filter({ has: page.getByText('Record income') })
      await incomeForm.getByLabel('Amount').fill('1200.00')
      await incomeForm.getByLabel('Category').fill('Synthetic misc income')
      await incomeForm.getByLabel('Description').fill('Playwright synthetic income')
      await incomeForm.getByRole('button', { name: 'Save income' }).click()
      await expect(page.getByText('Income entry saved.')).toBeVisible()
      await expect(page.getByText(/Synthetic misc income/)).toBeVisible()

      const expenseForm = recordsCard.locator('form').filter({ has: page.getByText('Record expense') })
      await expenseForm.getByLabel('Amount').fill('500.00')
      await expenseForm.getByLabel('Category').fill('Synthetic maintenance')
      await expenseForm.getByLabel('Description').fill('Playwright synthetic expense')
      await expenseForm.getByRole('button', { name: 'Save expense' }).click()
      await expect(page.getByText('Expense entry saved.')).toBeVisible()
      await expect(page.getByText(/Synthetic maintenance/)).toBeVisible()

      await expect(page.getByText(/Net rent received/).locator('..')).toContainText('0.00')
      await expect(page.getByText('Other income', { exact: true }).locator('..')).toContainText('1200.00')
      await expect(page.getByText(/Expenses paid/).locator('..')).toContainText('500.00')
      await expect(page.getByText(/Net cash result/).locator('..')).toContainText('700.00')
      await expect(page.getByRole('heading', { name: 'Owner audit history' })).toBeVisible()
      await expect(page.locator('.finance-audit')).toContainText(/property|room|tenant|rent|receipt|income|expense/i)

      // A failed request shows a real error and does not render preview financial data.
      let rentChargesAborted = false
      await page.route(/\/api\/v1\/rent-charges(?:\?|$)/, async (route) => {
        rentChargesAborted = true
        await route.abort()
      })
      await page.getByRole('button', { name: 'Refresh' }).click()
      await expect.poll(() => rentChargesAborted).toBe(true)
      await expect(page.getByRole('alert').filter({ hasText: /connect|failed|unable|load/i })).toBeVisible()
      await expect(page.getByText(/Rent charges due/).locator('..')).toContainText('8000.00')
      await page.unroute(/\/api\/v1\/rent-charges(?:\?|$)/)
      await page.getByRole('button', { name: 'Retry loading' }).click()
      await expect(page.getByRole('alert')).toHaveCount(0)

      // Browser refresh and backend restart prove persistence is in PostgreSQL, not page memory.
      await page.reload()
      await expect(page.getByText('Boardly owner workspace')).toBeVisible()
      await page.getByRole('button', { name: 'Properties & rooms' }).click()
      await expect(page.locator('strong').filter({ hasText: propertyName }).first()).toBeVisible()
      await expect(page.getByText(/E2E Room Updated.*8,300\.50/)).toBeVisible()
      await expect(page.getByText(/Cebu City/).first()).toBeVisible()
      await expect(page.getByLabel('Saved property amenities')).toContainText('Free Wi-Fi')
      await expect(page.getByLabel('Saved room amenities for E2E Room Updated')).toContainText('Air conditioning')
      await page.getByRole('button', { name: 'Tenants' }).click()
      await expect(page.locator('li strong').filter({ hasText: `Synthetic Tenant ${suffix}` }).first()).toBeVisible()
      await page.getByRole('button', { name: 'Finance' }).click()
      await expect(page.locator('.finance-card').filter({ has: page.getByRole('heading', { name: 'Monthly rent charges' }) }).locator('.finance-record').filter({ hasText: month })).toContainText('8000.00')
      await expect(page.getByText(/Synthetic misc income/)).toBeVisible()
      await expect(page.locator('.finance-audit')).toContainText('receipt')
      await stopBackend(backendProcess)
      backendProcess = await startBackend()
      await page.reload()
      await expect(page.getByText('Boardly owner workspace')).toBeVisible()
      await page.getByRole('button', { name: 'Properties & rooms' }).click()
      await expect(page.locator('strong').filter({ hasText: propertyName }).first()).toBeVisible()
      await expect(page.getByText(/E2E Room Updated.*8,300\.50/)).toBeVisible()
      await expect(page.getByText(/Cebu City/).first()).toBeVisible()
      await expect(page.getByLabel('Saved property amenities')).toContainText('Free Wi-Fi')
      await expect(page.getByLabel('Saved room amenities for E2E Room Updated')).toContainText('Air conditioning')
      await page.getByRole('button', { name: 'Finance' }).click()
      await expect(page.locator('.finance-card').filter({ has: page.getByRole('heading', { name: 'Monthly rent charges' }) }).locator('.finance-record').filter({ hasText: month })).toContainText('8000.00')

      // A second owner cannot read or write the first owner's property, even with a forged owner header.
      const secondContext = await browser.newContext()
      const secondPage = await secondContext.newPage()
      const secondEmail = `other-owner-${suffix}@example.test`
      await makeOwner(secondPage, secondEmail, password)
      const firstOwnerId = await getSyntheticOwnerId(email)
      const roomImageBuffer = await readFile(path.join(root, 'public/demo-rooms/room-03.jpg'))
      const sessionResponse = await secondContext.request.get('http://127.0.0.1:8000/api/v1/auth/session')
      const secondCsrfToken = (await sessionResponse.json()).csrf_token as string
      const readResponse = await secondContext.request.get(`http://127.0.0.1:8000/api/v1/properties/${propertyId}`, {
        headers: { 'X-Owner-Id': firstOwnerId },
      })
      const writeResponse = await secondContext.request.post(`http://127.0.0.1:8000/api/v1/properties/${propertyId}/rooms`, {
        headers: { Origin: 'http://127.0.0.1:5173', 'X-CSRF-Token': secondCsrfToken, 'X-Owner-Id': firstOwnerId },
        multipart: {
          payload: JSON.stringify({ name: 'Forged cross-owner room', room_number: 'FOREIGN-01', bed_count: 1, room_style: 'standard', bathroom_access: 'shared', rent_amount: '1.00', status: 'available' }),
          image: { name: 'sample-room.jpg', mimeType: 'image/jpeg', buffer: roomImageBuffer },
        },
      })
      const foreignPropertyUpdate = await secondContext.request.patch(`http://127.0.0.1:8000/api/v1/properties/${propertyId}`, {
        headers: { Origin: 'http://127.0.0.1:5173', 'X-CSRF-Token': secondCsrfToken, 'X-Owner-Id': firstOwnerId },
        data: { name: 'Foreign property edit attempt' },
      })
      const foreignRoomUpdate = await secondContext.request.patch(`http://127.0.0.1:8000/api/v1/rooms/${roomId}`, {
        headers: { Origin: 'http://127.0.0.1:5173', 'X-CSRF-Token': secondCsrfToken, 'X-Owner-Id': firstOwnerId },
        data: { name: 'Foreign room edit attempt' },
      })
      const foreignPropertyAmenities = await secondContext.request.patch(`http://127.0.0.1:8000/api/v1/properties/${propertyId}`, {
        headers: { Origin: 'http://127.0.0.1:5173', 'X-CSRF-Token': secondCsrfToken, 'X-Owner-Id': firstOwnerId },
        data: { amenities: ['parking'] },
      })
      const foreignRoomAmenities = await secondContext.request.patch(`http://127.0.0.1:8000/api/v1/rooms/${roomId}`, {
        headers: { Origin: 'http://127.0.0.1:5173', 'X-CSRF-Token': secondCsrfToken, 'X-Owner-Id': firstOwnerId },
        data: { amenities: ['wifi'] },
      })
      const protectedResults = { read: readResponse.status(), write: writeResponse.status(), propertyUpdate: foreignPropertyUpdate.status(), roomUpdate: foreignRoomUpdate.status(), propertyAmenities: foreignPropertyAmenities.status(), roomAmenities: foreignRoomAmenities.status() }
      expect(protectedResults.read).toBe(404)
      expect(protectedResults.write).toBe(404)
      expect(protectedResults.propertyUpdate).toBe(404)
      expect(protectedResults.roomUpdate).toBe(404)
      expect(protectedResults.propertyAmenities).toBe(404)
      expect(protectedResults.roomAmenities).toBe(404)
      await expect(secondPage.getByText(propertyName)).toHaveCount(0)
      // The API session endpoint rotates the CSRF token; reload to update the in-memory frontend token.
      await secondPage.reload()
      await expect(secondPage.getByText('Boardly owner workspace')).toBeVisible()
      await secondPage.getByRole('button', { name: 'Log out' }).click()
      await expect(secondPage.getByRole('button', { name: 'Log in' }).first()).toBeVisible()
      await secondContext.close()

      // Expired sessions are rejected on refresh; the owner returns to the public sign-in page.
      await expireCurrentSession(page)
      await page.reload()
      await expect(page.getByRole('button', { name: 'Log in' }).first()).toBeVisible()
      await expect(page.getByText('Boardly owner workspace')).toHaveCount(0)

      expect(apiFailures).toContain('POST /api/v1/auth/login 401')
      expect(apiFailures).toContain('POST /api/v1/properties 403')
      expect(apiFailures).toContain(`POST /api/v1/assignments/${assignmentId}/rent-charges 409`)
      expect(apiFailures).not.toContain(`POST /api/v1/assignments/${assignmentId}/rent-charges 422`)
      // Record existence and ownership were exercised above; roomId is intentionally retained for diagnostics.
      expect(roomId).toBeTruthy()
    } finally {
      await context.close().catch(() => undefined)
      await stopBackend(backendProcess)
    }
  })
})

async function fillProperty(page: Page, name: string) {
  await page.getByPlaceholder('Property name').fill(name)
  await page.getByPlaceholder('Address line 1').fill('123 Synthetic Test Street')
  await page.getByPlaceholder('Barangay').fill('Test Barangay')
  await page.getByPlaceholder('City').fill('Quezon City')
  await page.getByPlaceholder('Province').fill('Metro Manila')
  await page.getByPlaceholder('Postal code').fill('1100')
}
