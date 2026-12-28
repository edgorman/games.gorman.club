import { expect, test } from '@playwright/test'
import games from '../src/games.json' with { type: 'json' }

const NO_MENU = ['jigsaw', 'room-demo']
const NO_DAILY = ['mastermind-quiz']
const MULTIPLAYER = ['golf', 'mastermind-quiz', 'millionaire']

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
      await expect(page.getByRole('button', { name: 'Multiplayer' })).toBeEnabled({ enabled: MULTIPLAYER.includes(game.slug) })
      const daily = page.getByRole('button', { name: 'Daily', exact: true }), hasDaily = !NO_DAILY.includes(game.slug)
      await expect(daily).toBeVisible({ visible: hasDaily })
      await (hasDaily ? daily : page.getByRole('button', { name: 'Solo', exact: true })).click()
      await expect(page).toHaveURL(hasDaily ? /#daily$/ : /#solo$/)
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

test('two golfers who press Multiplayer play the same round', async ({ page, browser }) => {
  const other = await (await browser.newContext()).newPage()
  for (const golfer of [page, other]) {
    await golfer.goto('/golf/')
    await golfer.getByRole('button', { name: 'Multiplayer', exact: true }).click()
    await golfer.getByRole('button', { name: 'Open the scorecard' }).click()
    await expect(golfer.locator('#cBoard')).toContainText('Hole')
  }
  const names = async (golfer: typeof page) => (await golfer.locator('#cBoard tbody th').allInnerTexts()).map((name) => name.replace(/\s*\(you\)/, '')).sort()
  await expect.poll(async () => (await names(page)).length).toBeGreaterThan(1)
  await expect.poll(() => names(other)).toEqual(await names(page))
})

// One test, because staging allows few rooms at once.
test('friends play a quiz together, with a big screen', async ({ page, browser }) => {
  const [friend, screen] = [await (await browser.newContext()).newPage(), await (await browser.newContext()).newPage()]
  const quizzes = [
    { path: '/mastermind-quiz/', stage: '#stage', begun: (device: typeof page) => device.locator('#soloText') },
    { path: '/millionaire/', stage: '.stage', begun: (device: typeof page) => device.locator('#o0') },
  ]
  for (const { path, stage, begun } of quizzes) {
    for (const device of [page, friend, screen]) {
      await device.goto(path)
      await device.getByRole('button', { name: 'Multiplayer', exact: true }).click()
    }
    await page.getByLabel('Your name').fill('Ann')
    await page.getByRole('button', { name: 'Start a room' }).click()
    await expect(page).toHaveURL(/#multiplayer\/[A-Z]{4}$/)
    const code = new URL(page.url()).hash.slice(-4)
    await friend.getByLabel('Your name').fill('Bob')
    await friend.getByLabel('Code', { exact: true }).fill(code)
    await friend.getByRole('button', { name: 'Join', exact: true }).click()
    await screen.getByLabel('Code', { exact: true }).fill(code)
    await screen.getByRole('button', { name: 'Use this device as the big screen' }).click()
    await expect(screen.locator(stage)).toContainText('Bob')
    await expect(friend.getByRole('button', { name: 'Start the game' })).toBeHidden()
    await page.getByRole('button', { name: 'Start the game' }).click()
    for (const device of [page, friend]) await expect(begun(device)).toBeVisible({ timeout: 10_000 })
    await friend.reload()
    await expect(begun(friend)).toBeVisible()
    await page.goto(path)
    await page.getByRole('button', { name: 'Multiplayer', exact: true }).click()
    await page.getByRole('button', { name: `Go back to room ${code}` }).click()
    await expect(begun(page)).toBeVisible()
    await page.evaluate(([game, room]) => {
      const { Room } = window as unknown as { Room: { join(o: object): { leave(): void } } }
      const host = Room.join({ game, code: room, role: 'host', on: (m: { t: string }) => { if (m.t === 'welcome') host.leave() } })
    }, [path.slice(1, -1), code])
    await expect(friend.getByText('The game has ended.')).toBeVisible()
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
