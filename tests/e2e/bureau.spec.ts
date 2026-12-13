import { test as base, expect, type Page } from '@playwright/test'

const apiURL = (process.env.E2E_API_URL || 'http://127.0.0.1:8000').replace(/\/$/, '')

const test = base.extend<{ monitorErrors: void }>({
  monitorErrors: [async ({ page }, use) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('response', response => {
      const url = new URL(response.url())
      if (['127.0.0.1', 'localhost'].includes(url.hostname) && response.status() >= 500) {
        errors.push(`HTTP ${response.status()}: ${response.url()}`)
      }
    })
    page.on('requestfailed', request => {
      if (request.url().startsWith(apiURL) && request.failure()?.errorText !== 'net::ERR_ABORTED') {
        errors.push(`API request failed: ${request.url()} (${request.failure()?.errorText})`)
      }
    })
    await use()
    expect(errors, 'No browser runtime errors, failed API requests, or local HTTP 500 responses').toEqual([])
  }, { auto: true }],
})

async function login(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Streetlamp' }).first().dblclick()
  await page.getByRole('button', { name: 'Standard Login (demo)' }).click()
  await expect(page).toHaveURL(/\/bureau\/wall$/)
  await expect(page.getByPlaceholder('Search cases...')).toBeVisible()
}

test('demo login loads real cases, searches the wall, and opens a case', async ({ page, request }) => {
  await login(page)
  const response = await request.get(`${apiURL}/api/cases`)
  expect(response.ok()).toBeTruthy()
  const cases = await response.json()
  const knownCase = cases.find((item: { case_id: string }) => item.case_id === 'case-001')
  expect(knownCase, 'The backend should contain its demo seed data').toBeTruthy()
  await page.getByPlaceholder('Search cases...').fill(knownCase.label)
  await page.getByRole('heading', { name: knownCase.label, exact: true }).click()
  await page.getByRole('button', { name: 'Open Case', exact: true }).click()
  await expect(page).toHaveURL(`/bureau/case/${knownCase.case_id}`)
  await expect(page.getByRole('heading', { level: 1, name: knownCase.label })).toBeVisible()
  const storyResponse = page.waitForResponse(response => response.url() === `${apiURL}/api/cases/${knownCase.case_id}/story`)
  await page.getByRole('button', { name: 'Story View', exact: true }).click()
  expect((await storyResponse).ok()).toBeTruthy()
  await expect(page.getByRole('heading', { name: 'CASE NARRATIVE' })).toBeVisible()
})

test('Solved Wall shows resolved backend cases and opens their workspace', async ({ page, request }) => {
  await login(page)
  const response = await request.get(`${apiURL}/api/cases`)
  expect(response.ok()).toBeTruthy()
  const cases = await response.json()
  const resolved = cases.filter((item: { status: string }) =>
    ['verified', 'confirmed', 'debunked', 'resolved', 'all_clear'].includes(item.status.toLowerCase()))
  expect(resolved.length).toBeGreaterThan(0)
  await page.getByRole('link', { name: 'Solved Wall', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Solved Wall' })).toBeVisible()
  const links = page.locator('a[href^="/bureau/case/"]')
  await expect(links).toHaveCount(resolved.length)
  for (const item of resolved) {
    await expect(page.getByRole('heading', { name: item.label, exact: true })).toBeVisible()
  }
  await page.locator(`a[href="/bureau/case/${resolved[0].case_id}"]`).click()
  await expect(page.getByRole('heading', { level: 1, name: resolved[0].label })).toBeVisible()
})

test('Settings navigation and GROQ preference survive reload', async ({ page }) => {
  await login(page)
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()
  await expect(page.getByText('DEMO-001', { exact: true })).toHaveCount(2)
  const toggle = page.getByRole('button', { name: /^(Enable|Disable) GROQ API$/ })
  const wasEnabled = await toggle.getAttribute('aria-label') === 'Disable GROQ API'
  await toggle.click()
  await expect.poll(() => page.evaluate(() => localStorage.getItem('wolftrace_use_groq')))
    .toBe(String(!wasEnabled))
  await page.reload()
  await expect(page.getByRole('button', {
    name: wasEnabled ? 'Enable GROQ API' : 'Disable GROQ API', exact: true,
  })).toBeVisible()
  await page.getByRole('link', { name: 'Solved Wall', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Solved Wall' })).toBeVisible()
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()
})

test('logout clears the demo session and private navigation redirects home', async ({ page, context }) => {
  await login(page)
  await page.getByRole('button', { name: 'Leave Bureau' }).click()
  await expect(page).toHaveURL('/')
  expect((await context.cookies()).some(cookie => cookie.name === 'wt-auth')).toBeFalsy()
  await page.goto('/bureau/settings')
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('heading', { level: 1, name: 'WolfTrace', exact: true })).toBeVisible()
})

test('the demo Admin session opens the Admin Dashboard', async ({ page }) => {
  await login(page)
  await page.getByRole('link', { name: 'Admin', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Admin Dashboard' })).toBeVisible()
  await expect(page.getByText('Access Restricted', { exact: true })).toHaveCount(0)
})

test('CORS permits local origins and POST preflights while rejecting an unlisted origin', async ({ request }) => {
  for (const origin of [
    'http://127.0.0.1:3000', 'http://localhost:3000',
    'http://127.0.0.1:5173', 'http://localhost:5173',
  ]) {
    const response = await request.get(`${apiURL}/api/cases`, { headers: { Origin: origin } })
    expect(response.ok()).toBeTruthy()
    expect(response.headers()['access-control-allow-origin']).toBe(origin)
    const preflight = await request.fetch(`${apiURL}/api/report`, {
      method: 'OPTIONS',
      headers: {
        Origin: origin,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type,x-llm-provider',
      },
    })
    expect(preflight.ok()).toBeTruthy()
    expect(preflight.headers()['access-control-allow-origin']).toBe(origin)
  }
  const response = await request.get(`${apiURL}/api/cases`, {
    headers: { Origin: 'https://unlisted.example' },
  })
  expect(response.headers()['access-control-allow-origin']).toBeUndefined()
  const rejected = await request.fetch(`${apiURL}/api/report`, {
    method: 'OPTIONS',
    headers: { Origin: 'https://unlisted.example', 'Access-Control-Request-Method': 'POST' },
  })
  expect(rejected.status()).toBe(400)
})

test('a real browser report request broadcasts over WebSocket and appears in its case workspace', async ({ page, request }) => {
  await page.goto('/')
  const marker = `E2E local smoke check ${Date.now()}`
  const result = await page.evaluate(async ({ apiURL, marker }) => {
    const socket = new WebSocket(`${apiURL.replace(/^http/, 'ws')}/ws/caseboard`)
    try {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('WebSocket snapshots timed out')), 10_000)
        socket.onmessage = event => {
          if (JSON.parse(event.data).type === 'snapshots') {
            clearTimeout(timer)
            resolve()
          }
        }
        socket.onerror = () => { clearTimeout(timer); reject(new Error('WebSocket connection failed')) }
      })
      let timeout: ReturnType<typeof setTimeout>
      const update = new Promise<{ action: string; payload: { id: string } }>((resolve, reject) => {
        timeout = setTimeout(() => reject(new Error('Report broadcast timed out')), 10_000)
        socket.onmessage = event => {
          const data = JSON.parse(event.data)
          if (data.action === 'add_node' && data.payload?.data?.text_body === marker) {
            clearTimeout(timeout)
            resolve(data)
          }
        }
      })
      const response = await fetch(`${apiURL}/api/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text_body: marker, anonymous: true }),
      })
      if (!response.ok) throw new Error(`Report creation returned HTTP ${response.status}`)
      return { status: response.status, report: await response.json(), update: await update }
    } finally {
      socket.close()
    }
  }, { apiURL, marker })
  expect(result.status).toBe(201)
  expect(result.update.payload.id).toBe(result.report.report_id)
  const snapshot = await request.get(`${apiURL}/api/cases/${result.report.case_id}`)
  expect(snapshot.ok()).toBeTruthy()
  expect((await snapshot.json()).nodes.some((node: { id: string }) => node.id === result.report.report_id)).toBeTruthy()
  const reports = await request.get(`${apiURL}/api/reports`)
  expect(reports.ok()).toBeTruthy()
  expect((await reports.json()).some((report: { report_id: string }) => report.report_id === result.report.report_id)).toBeTruthy()
  await login(page)
  await page.goto(`/bureau/case/${result.report.case_id}`)
  await expect(page.getByRole('heading', { level: 1, name: result.report.case_id })).toBeVisible()
})

test.fixme('public tip form persists its submission through the report API', async ({ page, request }) => {
  // Currently skipped: TipSubmission.handleSubmit generates only a local reference code.
  const marker = `E2E public tip ${Date.now()}`
  await page.goto('/')
  const form = page.locator('#submit-tip')
  await form.getByPlaceholder('Describe what you observed...').fill(marker)
  await form.getByRole('combobox').nth(0).selectOption('Public')
  await form.getByRole('combobox').nth(1).selectOption('Library')
  const posted = page.waitForResponse(response =>
    response.url() === `${apiURL}/api/report` && response.request().method() === 'POST')
  await form.getByRole('button', { name: 'File Tip', exact: true }).click()
  expect((await posted).status()).toBe(201)
  const reports = await request.get(`${apiURL}/api/reports`)
  expect(reports.ok()).toBeTruthy()
  expect((await reports.json()).some((item: { text_body: string }) => item.text_body === marker)).toBeTruthy()
})
