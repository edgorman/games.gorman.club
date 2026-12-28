import { expect, test } from '@playwright/test'
import games from '../src/games.json' with { type: 'json' }

test('the hub lists every game', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(games.map((game) => game.title).sort((a, b) => a.localeCompare(b)))
})

for (const game of games.filter((g) => g.live)) {
  test(`${game.title} opens without errors`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    await page.goto('/')
    await page.getByRole('link', { name: game.title }).click()
    await expect(page).toHaveURL(new RegExp(`/${game.slug}/`))
    await expect(page).toHaveTitle(/./)
    expect(errors).toEqual([])
  })
}

test('the theme chosen on the hub carries over to every game and back', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Use light mode' }).click()
  for (const game of games.filter((g) => g.live)) {
    await page.getByRole('link', { name: game.title }).click()
    await expect(page).toHaveURL(new RegExp(`/${game.slug}/`))
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'light')
    await page.getByRole('link', { name: 'All games' }).click()
    await expect(page.getByRole('button', { name: 'Use dark mode' })).toBeVisible()
  }
})

test('/robots.txt and /sitemap.xml answer', async ({ request }) => {
  expect((await request.get('/robots.txt')).ok()).toBe(true)
  const response = await request.get('/sitemap.xml')
  expect(response.headers()['content-type']).toContain('application/xml')
  expect(await response.text()).toContain('<loc>')
})

test('the deployment is marked noindex outside production', async ({ request }) => {
  const response = await request.get('/')
  expect(response.ok()).toBe(true)
  expect(response.headers()['x-robots-tag']).toBe('noindex')
})
