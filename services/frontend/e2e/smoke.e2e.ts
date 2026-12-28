import { expect, test } from '@playwright/test'
import games from '../src/games.json' with { type: 'json' }

const NO_MENU = ['jigsaw', 'room-demo']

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
    if (!NO_MENU.includes(game.slug)) {
      await expect(page.getByRole('button', { name: 'Multiplayer' })).toBeDisabled()
      await page.getByRole('button', { name: 'Daily', exact: true }).click()
      await expect(page).toHaveURL(/#daily$/)
      await page.reload()
      await expect(page.getByRole('button', { name: 'Multiplayer' })).toBeHidden()
      await page.goBack()
      await expect(page.getByRole('button', { name: 'Solo', exact: true })).toBeVisible()
    }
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

test('a finished daily golf round reopens at its scorecard, and leaving that goes to the menu', async ({ page }) => {
  await page.goto('/golf/')
  const day = Number(/Course (\d+)/.exec(await page.locator('#gm-daily').innerText())![1])
  await page.evaluate((round) => localStorage.setItem('games_golf_round', round), JSON.stringify({ day, scores: Array(9).fill(4), strokes: 0 }))
  await page.reload()
  await page.getByRole('button', { name: 'Daily', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Back to the menu' }).click()
  await expect(page.getByRole('button', { name: 'Solo', exact: true })).toBeVisible()
})

test('a room carries the host and a player to the big screen', async ({ page, browser }) => {
  const phone = async (button: string) => {
    const device = await (await browser.newContext()).newPage()
    await device.goto('/room-demo/')
    await device.getByLabel('Room code').fill(new URL(page.url()).hash.slice(-4))
    await device.getByRole('button', { name: button }).click()
    return device
  }
  await page.goto('/room-demo/')
  await page.getByRole('button', { name: 'Host a new game' }).click()
  await expect(page).toHaveURL(/#host\/[A-Z]{4}$/)

  const screen = await phone('Use as the big screen')
  await page.getByRole('button', { name: 'One more' }).click()
  await expect(screen.locator('#number')).toHaveText('1')
  await page.reload()
  await expect(page.locator('#number')).toHaveText('1')

  const player = await phone('Be a player')
  await expect(screen.locator('.dot')).toHaveCount(1)
  await player.getByRole('button', { name: 'Buzz the host' }).click()
  await expect(page.getByRole('status')).toContainText('buzzed')

  await page.getByRole('button', { name: 'End the game for everyone' }).click()
  await expect(screen.getByRole('status')).toHaveText('The game has ended.')
  await expect(player.getByRole('status')).toHaveText('The game has ended.')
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
