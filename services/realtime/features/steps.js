import { After, Given, Then, When } from 'quickpickle'
import { expect, vi } from 'vitest'
import { limits } from '../worker/limits.js'
import { start } from '../local.js'

const SITE = 'https://games.example'
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const until = (check) => vi.waitFor(check, { timeout: 4000, interval: 20 })

/** What a page would know: the messages it got, and why it was disconnected. */
class Device {
  constructor(socket) {
    Object.assign(this, { socket, got: [], closed: null, all: {} })
    socket.accept()
    socket.addEventListener('message', ({ data }) => {
      const message = JSON.parse(data)
      this.got.push(message)
      if (message.t === 'welcome') Object.assign(this, { id: message.id, key: message.key, shows: message.state, all: message.players })
      if (message.t === 'state') this.shows = message.data
      if (message.t === 'mine') this.all[message.id] = message.data
      if (message.t === 'bye') this.closed = message.reason
    })
  }
  send(t, data) {
    this.socket.send(JSON.stringify({ t, data }))
  }
}

const relay = (world) => (world.relay ??= start({ bindings: { LIMITS: world.limits ?? {}, ENVIRONMENT: world.environment ?? 'prod' } }))

async function openRoom(world, address = '192.0.2.1', headers = {}) {
  const init = { method: 'POST', body: JSON.stringify({ game: 'demo' }), headers: { 'CF-Connecting-IP': address, ...headers } }
  const response = await relay(world).dispatchFetch(`${SITE}/api/rooms`, init)
  return { status: response.status, ...(await response.json()) }
}

async function join(world, code, role, { key = '', game = 'demo' } = {}) {
  const response = await relay(world).dispatchFetch(`${SITE}/api/rooms/${code}?game=${game}&role=${role}&key=${key}`, { headers: { Upgrade: 'websocket' } })
  const device = new Device(response.webSocket)
  await until(() => expect(device.id ?? device.closed).toBeTruthy())
  world.last = device
  return device
}

After(async (world) => {
  await world.relay?.dispose()
})

Given('a room {word} with a host and a stage', async (world, name) => {
  const { code, key } = await openRoom(world)
  const stage = await join(world, code, 'stage')
  const host = await join(world, code, 'host', { key })
  world[name] = { code, stage, host, devices: [stage, host] }
})

Given('a room {word} with players Ann and Bob', async (world, name) => {
  const { code } = await openRoom(world)
  world.Ann = await join(world, code, 'player')
  world.Bob = await join(world, code, 'player')
  world[name] = { code, devices: [world.Ann, world.Bob] }
})

Given('production has as many rooms open as it can', async (world) => {
  const opened = []
  for (let i = 0; i < limits({}).rooms; i++) opened.push(await openRoom(world, `192.0.2.${i}`))
  const { code, key } = opened[0]
  const stage = await join(world, code, 'stage')
  const host = await join(world, code, 'host', { key })
  world.A = { code, host, devices: [stage, host] }
  expect((await openRoom(world, '198.51.100.1')).error).toBe('busy')
})

Given('rooms close after 1 second without use', (world) => {
  world.limits = { unusedFor: 1000 }
})

Given('rooms close after 1 second without use, or 60 seconds for a game that lasts for days', (world) => {
  world.limits = { unusedFor: 1000, daysUnusedFor: 60_000 }
})

async function openLongRoom(world, address = '192.0.2.1') {
  const init = { method: 'POST', body: JSON.stringify({ game: 'demo', days: true }), headers: { 'CF-Connecting-IP': address } }
  return (await relay(world).dispatchFetch(`${SITE}/api/rooms`, init)).json()
}

Given(/^a room (\w+) for a game that lasts for days, with (only a host|a host and a friend)$/, async (world, name, players) => {
  const { code, key } = await openLongRoom(world)
  const host = await join(world, code, 'host', { key })
  const friend = players === 'only a host' ? [] : [await join(world, code, 'player')]
  world[name] = { code, host, devices: [host, ...friend] }
})

Given('production has as many rooms for games that last for days as it can', async (world) => {
  for (let i = 0; i < limits({}).daysRooms; i++) expect((await openLongRoom(world, `192.0.2.${i}`)).code).toBeTruthy()
  expect((await openLongRoom(world, '198.51.100.1')).error).toBe('busy')
})

Then(/^the room is (open|closed)$/, (world, state) => (state === 'closed'
  ? until(() => expect(world.A.host.closed).toBe('ended'))
  : expect(world.A.devices.map((device) => device.closed)).toEqual([null, null])))

Given('rooms close 2 seconds after opening', (world) => {
  world.limits = { openFor: 2000, unusedFor: 1000 }
})

When('the host of room {word} shows {string}', async (world, name, text) => {
  world[name].host.send('state', text)
  await until(() => expect(world[name].stage.shows).toBe(text))
})

When('a stage enters {}', async (world, what) => {
  const codes = { 'a code no room has': world.A.code === 'ZZZZ' ? 'XXXX' : 'ZZZZ', 'something that is not a code': 'hello1' }
  await join(world, codes[what] ?? world.A.code, 'stage', { game: what.endsWith('another game') ? 'other' : 'demo' })
})

When('a {word} in room {word} tries to show {string}', async (world, role, name, text) => {
  const device = await join(world, world[name].code, role)
  device.send('state', text)
})

When('a phone opens room {word}', async (world, name) => {
  world[name] = await openRoom(world)
})

Then('it can join as the host', async (world) => {
  expect((await join(world, world.A.code, 'host', { key: world.A.key })).id).toBe('host')
})

Then('no other device can', async (world) => {
  expect((await join(world, world.A.code, 'host')).closed).toBe('host-taken')
})

When('as many devices as fit enter room {word}\'s code', async (world, name) => {
  for (let i = 0; i < limits({}).devices; i++) expect((await join(world, world[name].code, 'stage')).closed).toBeNull()
})

When('a second host enters room {word}\'s code', (world, name) => join(world, world[name].code, 'host'))

When('another stage enters room {word}\'s code', (world, name) => join(world, world[name].code, 'stage'))

When(/^(Ann|Bob) moves to "(.*)"$/, async (world, name, place) => {
  world[name].send('mine', place)
  const others = world.A.devices.filter((device) => device !== world[name])
  await until(() => others.forEach((device) => expect(device.all[world[name].id]).toBe(place)))
})

When('the room has gone to sleep', async (world) => {
  // What the runtime does by itself after ten quiet seconds.
  await relay(world).unsafeEvictDurableObject('relay', 'Room', { name: world.A.code, webSockets: 'hibernate' })
})

When('the host of room {word} drops out and returns', async (world, name) => {
  const { host, code } = world[name]
  host.socket.close()
  world.before = host
  world[name].host = await join(world, code, 'host', { key: host.key })
})

When('Ann drops out and returns', async (world) => {
  const before = world.Ann
  before.socket.close()
  world.Ann = await join(world, world.A.code, 'player', { key: before.key })
  expect(world.Ann.id).toBe(before.id)
  world.A.devices = [world.Ann, world.Bob]
})

When(/^(production|staging|one home|one room|one device) tries (\d+) (.*)$/, async (world, who, many, what) => {
  if (who === 'staging') world.environment = 'stag'
  world.results = []
  const note = (reason) => world.results.push(reason ?? 'allowed')
  if (what === 'open rooms') for (let i = 0; i < many; i++) note((await openRoom(world, `192.0.2.${i}`)).error)
  if (what === 'new rooms in an hour') for (let i = 0; i < many; i++) note((await openRoom(world, `2001:db8:1:2::${i + 1}`)).error)
  if (what === 'devices') {
    const { code } = await openRoom(world)
    for (let i = 0; i < many; i++) note((await join(world, code, 'stage')).closed)
  }
  if (what === 'messages in a second') {
    const { code, key } = await openRoom(world)
    const host = await join(world, code, 'host', { key })
    const stage = await join(world, code, 'stage')
    for (let i = 0; i < many; i++) host.send('state', i)
    await until(() => expect(host.closed).toBeTruthy())
    world.results = [...stage.got.filter(({ t }) => t === 'state').map(() => 'allowed'), host.closed]
  }
})

When('the host of room {word} shows 17 KB of text', (world, name) => {
  world.last = world[name].host
  world.last.send('state', 'x'.repeat(17 * 1024))
})

When('the host of one ends it', (world) => {
  world.A.host.send('end')
})

When('{int} seconds pass', (_world, seconds) => pause(seconds * 1000))

When('the host of room {word} keeps using it for {int} seconds', async (world, name, seconds) => {
  for (let i = 0; i < seconds * 4 && !world[name].host.closed; i++) {
    world[name].host.send('state', i)
    await pause(250)
  }
  // Closed for its age, not for lack of use.
  expect(world[name].stage.shows).toBeGreaterThan(5)
})

When('a page on {string} asks for a room', async (world, origin) => {
  world.answer = await openRoom(world, undefined, { Origin: origin })
})

Then('the stage of room {word} shows {string}', (world, name, text) => until(() => expect(world[name].stage.shows).toBe(text)))

Then('the stage of room {word} shows nothing', async (world, name) => {
  await pause(200)
  expect(world[name].stage.shows).toBeNull()
})

Then(/^it is (?:refused|disconnected) because of "(.*)"$/, (world, reason) => until(() => expect(world.last.closed).toBe(reason)))

Then('everyone in room {word} sees Ann at {string} and Bob at {string}', async (world, name, ann, bob) => {
  // A device knows its own place already, so one that joins now stands for what the room remembers.
  const watcher = await join(world, world[name].code, 'stage')
  const place = (text) => (text === 'nowhere' ? null : text)
  expect(watcher.all).toEqual({ [world.Ann.id]: place(ann), [world.Bob.id]: place(bob) })
})

Then('it is still the host, and sees {string}', (world, text) => {
  expect(world.last).toMatchObject({ id: 'host', key: world.before.key, shows: text })
})

Then('it sees {string}', (world, text) => {
  expect(world.last.shows).toBe(text)
})

Then('{int} are allowed, and the next is refused because of {string}', (world, allowed, reason) => {
  expect(world.results).toEqual([...Array(allowed).fill('allowed'), reason])
})

Then('its devices are told that it {string}', (world, reason) =>
  until(() => world.A.devices.forEach((device) => expect(device.closed).toBe(reason))))

Then('another room can be opened', (world) =>
  until(async () => expect((await openRoom(world, '198.51.100.2')).status).toBe(201)))

Then('the answer is {int}', (world, status) => {
  expect(world.answer.status).toBe(status)
})

/** What public/room.js does for a random round: ask, then join as a player. */
async function find(world, name, { game = 'demo', not } = {}) {
  const init = { method: 'POST', body: JSON.stringify({ game, random: true, not }), headers: { 'CF-Connecting-IP': `203.0.113.${name.length}` } }
  const { code } = await (await relay(world).dispatchFetch(`${SITE}/api/rooms`, init)).json()
  world[name] = await join(world, code, 'player', { game })
  Object.assign(world[name], { code, game })
}

const back = (world, { code, key, game }) => join(world, code, 'player', { key, game })

When('Ann drops out of the round and returns', async (world) => {
  const { id, code, key, game, socket } = world.Ann
  socket.close()
  world.Ann = await back(world, world.Ann)
  Object.assign(world.Ann, { code, key, game })
  expect(world.Ann.id).toBe(id)
})

Given('empty rounds close after 1 second', (world) => {
  world.limits = { emptyFor: 1000 }
})

Given('Ann is in a random round', async (world) => {
  // Short enough for a test to outlast, long enough for the others to join in.
  world.limits = { newcomersFor: 1500, ...world.limits }
  await find(world, 'Ann')
})

Given("Bob is in Ann's round", async (world) => {
  await find(world, 'Bob')
  expect(world.Bob.code).toBe(world.Ann.code)
})

Given('it has as many players as fit', async (world) => {
  for (let i = 1; i < limits({}).devices; i++) expect((await join(world, world.Ann.code, 'player')).closed).toBeNull()
})

Given('it is too old to take newcomers', () => pause(1600))

Given('Bob has just finished that round', (world) => {
  world.asking = { not: world.Ann.code }
})

Given('Bob is playing a different game', (world) => {
  world.asking = { game: 'other' }
})

Given('Ann has moved to {string}', async (world, place) => {
  world.Ann.send('mine', place)
  await until(() => expect(world.Bob.all[world.Ann.id]).toBe(place))
})

When('Bob asks for a random round', (world) => find(world, 'Bob', world.asking))

When('Ann and Bob ask for a random round together', (world) => Promise.all([find(world, 'Ann'), find(world, 'Bob')]))

When('Ann drops out', async (world) => {
  world.Ann.socket.close()
  // The room hears of it a moment later.
  await pause(100)
})

When("a new {word} tries to join Ann's round", (world, role) => join(world, world.Ann.code, role))

When('Ann leaves', (world) => world.Ann.send('leave'))

Then(/^Bob is in (the same|another) round (?:as|than) Ann$/, (world, which) => {
  expect(world.Bob.closed).toBeNull()
  expect(world.Bob.code === world.Ann.code).toBe(which === 'the same')
})

Then('Ann is in the same round as before', (world) => {
  expect(world.Ann.closed).toBeNull()
})

Then("Ann can't return, because of {string}", async (world, reason) => {
  expect((await back(world, world.Ann)).closed).toBe(reason)
})

Then('Ann can return', async (world) => {
  expect((await back(world, world.Ann)).id).toBe(world.Ann.id)
})

Then('Bob no longer sees Ann', (world) => until(() => expect(world.Bob.all[world.Ann.id]).toBeNull()))
