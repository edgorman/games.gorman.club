import { expect, test, type Page } from '@playwright/test'
import games from '../src/games.json' with { type: 'json' }

const NO_MENU = ['jigsaw', 'room-demo']
const MULTIPLAYER = ['fairway-finder', 'know-it-all', 'millionaire', 'places', 'tetris', 'word-tiles']
const NEVER_MULTIPLAYER = ['crossy-mccrossword', 'solitaire']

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
      if (NEVER_MULTIPLAYER.includes(game.slug)) await expect(page.getByRole('button', { name: 'Multiplayer' })).toHaveCount(0)
      else await expect(page.getByRole('button', { name: 'Multiplayer' })).toBeEnabled({ enabled: MULTIPLAYER.includes(game.slug) })
      const daily = page.getByRole('button', { name: 'Daily', exact: true }), hasDaily = 'daily' in game
      await expect(daily).toBeVisible({ visible: hasDaily })
      await (hasDaily ? daily : page.getByRole('button', { name: 'Solo', exact: true })).click()
      await expect(page).toHaveURL(hasDaily ? /#daily$/ : /#solo$/)
      await page.reload()
      await expect(page.getByRole('button', { name: 'Multiplayer' })).toBeHidden()
      await page.goBack()
      await expect(page.getByRole('button', { name: hasDaily ? 'Solo' : 'New solo', exact: true })).toBeVisible() // a solo game now waits
    }
    expect(errors).toEqual([])
  })
}

for (const game of games.filter((g) => g.live && g.daily)) {
  test(`${game.title} opens an earlier daily from the archive`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.clock.setFixedTime('2027-01-05T12:00:00')
    await page.goto(`/${game.slug}/`)
    const pick = async (day: string) => {
      await page.getByRole('button', { name: 'Archive' }).click()
      await expect(page.getByRole('button', { name: '6 January', exact: true })).toBeDisabled()
      await page.getByRole('button', { name: day, exact: true }).click()
      await expect(page).toHaveURL(/#daily$/)
      await expect(page.getByRole('dialog', { name: 'Archive' })).toBeHidden()
      await expect(page.getByRole('button', { name: 'Solo', exact: true })).toBeHidden()
    }
    await pick('3 January')
    await page.goBack()
    await pick('5 January, today')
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
  await page.goto('/fairway-finder/')
  const day = Number(/Course (\d+)/.exec(await page.locator('#gm-daily').innerText())![1])
  await page.evaluate((round) => localStorage.setItem('games_golf_round', round), JSON.stringify({ day, scores: Array(9).fill(4), strokes: 0 }))
  await page.reload()
  await page.getByRole('button', { name: 'Daily', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Menu', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Solo', exact: true })).toBeVisible()
})

test('leaving a golf shot while it flies does not take it back', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }) // no fly-over before the first shot
  await page.goto('/fairway-finder/#daily')
  await expect(page.locator('#cNextC')).toBeEnabled()
  await page.keyboard.press('Space')
  await page.keyboard.press('Space')
  await expect(page.locator('#toast')).toBeVisible() // it has been struck
  await page.getByRole('link', { name: 'Back to the menu' }).click()
  const { strokes, x, z } = await page.evaluate(() => JSON.parse(localStorage.getItem('games_golf_round')!))
  expect(strokes === 2 || Math.hypot(x, z) > 5).toBe(true) // a lost ball costs a second stroke and goes back to the tee
})

test('a daily round of five pitches can be played once', async ({ page }) => {
  await page.clock.install()
  await page.goto('/it-hertz/#daily')
  const press = (name: string) => page.getByRole('button', { name }).click(), slider = page.getByRole('slider', { name: 'Your pitch' })
  for (let pitch = 1; pitch <= 5; pitch++) {
    await press(pitch === 1 ? 'Play the pitch' : 'Next pitch')
    await expect(page.getByRole('heading', { name: 'Listen', exact: true })).toBeVisible()
    await page.clock.runFor(6000)
    await expect(slider).toBeFocused()
    if (pitch === 2) {
      await page.reload()
      await expect(page.getByText('pitch 2 of 5')).toBeVisible()
      await press('Start tuning')
    }
    const before = Number(await slider.inputValue())
    await page.keyboard.press('ArrowLeft')
    await expect(slider).toHaveValue(String(before - 1))
    await press('Lock it in')
    await expect(page.getByText(`Yours: ${before - 1} Hz`)).toBeVisible()
  }
  await press('See your score')
  await page.reload()
  await expect(page.getByRole('list', { name: 'Each pitch' }).getByRole('listitem')).toHaveCount(5)
  await expect(page.getByRole('button', { name: 'Play the pitch' })).toHaveCount(0)
})

test('a daily booster landing is one go, whichever tab flies it', async ({ page, context }) => {
  const other = await context.newPage()
  for (const tab of [page, other]) await tab.goto('/booster-catch/#daily')
  const start = (tab: Page) => tab.getByRole('button', { name: 'Start' }).click()
  await page.bringToFront()
  await start(page)
  await page.evaluate('Object.assign(s, { x: 0, y: TALL / 2 + 1, vx: 0, vy: -60, a: 0 })')
  await expect(page.getByRole('heading', { name: 'Crashed' })).toBeVisible()
  await other.bringToFront()
  await start(other)
  await expect(other.getByRole('heading', { name: 'Crashed' })).toBeVisible()
  await expect(other.getByRole('button', { name: 'Start' })).toBeHidden()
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

// Closing the page keeps a golfer's place, so the next real player would find them still in the round.
const leaveGolf = (golfer: Page) => golfer.evaluate(() => {
  const place = localStorage.getItem('games_fairway-finder_room_player')
  if (!place) return
  const { code, key } = JSON.parse(place)
  return new Promise<void>((resolve) => {
    const socket = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/api/rooms/${code}?${new URLSearchParams({ game: 'fairway-finder', role: 'player', key })}`)
    socket.onmessage = ({ data }) => {
      const { t } = JSON.parse(data)
      if (t === 'welcome') socket.send(JSON.stringify({ t: 'leave' }))
      if (t === 'bye') resolve()
    }
    socket.onerror = () => resolve()
  })
})

test('two golfers who press Multiplayer play the same round, and leave nobody in it', async ({ page, browser }) => {
  const other = await (await browser.newContext()).newPage()
  const names = async (golfer: Page) => (await golfer.locator('#cBoard tbody th').allInnerTexts()).map((name) => name.replace(/\s*\(you\)/, '')).sort()
  try {
    for (const golfer of [page, other]) {
      await golfer.goto('/fairway-finder/')
      await golfer.getByRole('button', { name: 'Multiplayer', exact: true }).click()
      await golfer.getByRole('button', { name: 'Open the scorecard' }).click()
      await expect(golfer.locator('#cBoard')).toContainText('Hole')
    }
    await expect.poll(async () => (await names(page)).length).toBeGreaterThan(1)
    await expect.poll(() => names(other)).toEqual(await names(page))
    const name = (await other.locator('#cBoard tr.me th').innerText()).replace(/\s*\(you\)/, '')
    await leaveGolf(other)
    await expect.poll(() => names(page)).not.toContain(name)
  } finally {
    await Promise.all([page, other].map(leaveGolf))
  }
})

// One test, because staging allows few rooms at once.
test('friends play together, with a big screen', async ({ page, browser }) => {
  const [friend, screen] = [await (await browser.newContext()).newPage(), await (await browser.newContext()).newPage()]
  const games = [
    { path: '/know-it-all/', stage: '#stage', begun: (device: typeof page) => device.locator('#soloText') },
    { path: '/millionaire/', stage: '.stage', begun: (device: typeof page) => device.locator('#o0') },
    { path: '/tetris/', stage: '#room', begun: (device: typeof page) => device.locator('#board') },
    { path: '/places/', stage: '#room', begun: (device: typeof page) => device.locator('#answer') },
    { path: '/word-tiles/', stage: '#room', begun: (device: typeof page) => device.locator('#hand button').first() },
  ]
  for (const { path, stage, begun } of games) {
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

test('own questions come up in solo, and never in the daily', async ({ page }) => {
  await page.goto('/millionaire/')
  await page.getByRole('button', { name: 'Your questions' }).click()
  await page.getByRole('button', { name: 'Add a question' }).click()
  await page.getByLabel('Question', { exact: true }).fill('Who made this quiz?')
  await page.getByLabel('Right answer').fill('We did')
  for (const n of [1, 2, 3]) await page.getByLabel(`Wrong answer ${n}`).fill(`Somebody else ${n}`)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('You have 1 question.')).toBeVisible()
  await page.getByRole('button', { name: 'Close' }).click()
  for (const [mode, own] of [['Daily', false], ['Solo', true]] as const) {
    await page.goto('/millionaire/')
    await page.getByRole('button', { name: mode, exact: true }).click()
    await page.getByRole('button', { name: 'Show question' }).click()
    await expect(page.locator('#o3')).toBeVisible()
    await expect(page.getByText('Who made this quiz?')).toBeVisible({ visible: own })
  }
})

test('the audience of a hosted show votes on their phones', async ({ page, browser }) => {
  const [phone, tv] = [await (await browser.newContext()).newPage(), await (await browser.newContext()).newPage()]
  await page.goto('/millionaire/#host')
  await page.getByRole('button', { name: 'Connect a TV or audience phones' }).click()
  const code = await page.locator('#tvcode').innerText()
  await phone.goto(`/millionaire/#multiplayer/${code}`)
  await phone.getByLabel('Your name').fill('Bob')
  await phone.getByRole('button', { name: 'Join', exact: true }).click()
  await expect(phone.getByRole('heading', { name: 'You are in the audience' })).toBeVisible()
  await tv.goto(`/millionaire/#screen/${code}`)
  await expect(tv.locator('.stage')).toContainText(code)
  await page.getByRole('button', { name: 'Start with a contestant' }).click()
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await page.getByRole('button', { name: 'Show question 1 on TV' }).click()
  await page.getByRole('button', { name: 'Show all four' }).click()
  await page.getByRole('button', { name: /Ask the Audience/ }).click()
  await expect(tv.locator('.stage')).toContainText('The audience is voting')
  await phone.locator('#o1').click()
  await expect(tv.getByRole('img', { name: 'Audience votes: A 0%, B 100%, C 0%, D 0%' })).toBeVisible()
  await expect(phone.getByText('You said B.')).toBeVisible()
  await page.evaluate((room) => {
    const { Room } = window as unknown as { Room: { join(o: object): { leave(): void } } }
    const host = Room.join({ game: 'millionaire', code: room, role: 'host', on: (m: { t: string }) => { if (m.t === 'welcome') host.leave() } })
  }, code)
  await expect(phone.getByText('The game has ended.')).toBeVisible()
})

test('a placed jigsaw piece stays on its spot when the box photo is rotated', async ({ page }) => {
  const game = (seed: boolean) => page.evaluate(async (fill) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1200, height: 800 })
    canvas.getContext('2d')!.fillRect(0, 0, 600, 800)
    const buf = await (await new Promise<Blob>((resolve) => canvas.toBlob((blob) => resolve(blob!)))).arrayBuffer()
    return new Promise<{ done: { px: number; py: number }[] }>((resolve) => {
      const open = indexedDB.open('games_jigsaw_puzzle')
      open.onsuccess = () => {
        const change = open.result.transaction('v', 'readwrite'), saved = change.objectStore('v')
        if (fill) {
          saved.put({ id: 1, buf, type: 'image/png', turn: 0, pieces: 96, corners: [[0, 0], [1, 0], [1, 1], [0, 1]] }, 'box')
          saved.put({ anchors: [], no: [], done: [{ px: 99.5, py: 49.5, at: [] }] }, 'game')
        }
        const read = saved.get('game')
        change.oncomplete = () => { open.result.close(); resolve(read.result) }
      }
    })
  }, seed)
  await page.goto('/jigsaw/')
  await expect(page.locator('#start')).not.toHaveAttribute('inert')
  await game(true)
  await page.reload()
  await page.getByRole('button', { name: 'Adjust' }).click()
  await page.getByRole('button', { name: 'Rotate' }).click()
  await page.getByRole('button', { name: 'Use this picture' }).click()
  await expect(page.getByRole('heading', { name: 'Your loose pieces' })).toBeVisible()
  await expect.poll(async () => (await game(false)).done.map(({ px, py }) => [Math.round(px * 10) / 10, Math.round(py * 10) / 10])).toEqual([[397.5, 99.5]]) // the picture is 672 by 448, turned to 448 by 672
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

test('the backend answers, and the player page offers to sign in with Google', async ({ page, request }) => {
  expect((await request.get('/api/health')).ok()).toBe(true)
  expect((await request.get('/api/users/me')).status()).toBe(401)
  const { googleClientId } = await (await request.get('/config.json')).json()
  test.skip(!googleClientId, 'infrastructure/config/stag has no google_client_id yet')
  await page.goto('/')
  await page.getByRole('link', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/players\/me$/)
  await expect(page.locator('iframe[src^="https://accounts.google.com/gsi/"]')).toBeVisible()
})
