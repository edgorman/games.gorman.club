import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithApp } from '../testUtils'
import { Landing } from './Landing'
import { Me } from './Me'

const originalFetch = globalThis.fetch
let answers: Record<string, () => Response>
let bodies: unknown[]

beforeEach(() => {
  localStorage.clear()
  bodies = []
  answers = { 'GET /api/users/me': () => Response.json({ username: 'otter' }) }
  globalThis.fetch = (async (request: Request) => {
    if (request.method === 'POST' || request.method === 'PUT') bodies.push(await request.json())
    return answers[`${request.method} ${new URL(request.url).pathname}`]()
  }) as typeof fetch
})
afterEach(() => {
  globalThis.fetch = originalFetch
  vi.restoreAllMocks()
})

const gone = () => new Response(null, { status: 204 })
const signedOut = () => Response.json({ error: 'not signed in' }, { status: 401 })
const openPage = () => renderWithApp(<Me clientId="dev" />)

it('changes the username, and says why when it is refused', async () => {
  const user = userEvent.setup()
  answers['PUT /api/users/me'] = () => Response.json({ error: 'username already taken' }, { status: 409 })
  openPage()
  await user.click(await screen.findByRole('button', { name: 'Edit name' }))
  const input = screen.getByLabelText('Username')
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()

  await user.clear(input)
  await user.type(input, 'heron')
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByText('username already taken')).toBeInTheDocument()

  answers['PUT /api/users/me'] = () => Response.json({ username: 'heron' })
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByText('heron', { selector: 'strong' })).toBeInTheDocument()
  expect(bodies).toEqual([{ username: 'heron' }, { username: 'heron' }])
})

it('signs in and out', async () => {
  const user = userEvent.setup()
  answers['GET /api/users/me'] = signedOut
  answers['POST /api/session'] = () => Response.json({ username: 'calm-gliding-otter' })
  answers['DELETE /api/session'] = gone
  openPage()

  await user.click(await screen.findByRole('button', { name: 'Sign in as a developer' }))
  expect(await screen.findByLabelText('Username')).toHaveValue('calm-gliding-otter')
  expect(bodies).toEqual([{ idToken: 'dev' }])

  await user.click(screen.getByRole('button', { name: 'Sign out' }))
  expect(await screen.findByRole('button', { name: 'Sign in as a developer' })).toBeInTheDocument()
})

it('deletes the account only once the player is sure', async () => {
  const user = userEvent.setup()
  const deleted = vi.fn(gone)
  answers['DELETE /api/users/me'] = deleted
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
  openPage()

  await user.click(await screen.findByRole('button', { name: 'Delete account' }))
  expect(deleted).not.toHaveBeenCalled()
  confirm.mockReturnValue(true)
  await user.click(screen.getByRole('button', { name: 'Delete account' }))
  expect(await screen.findByRole('button', { name: 'Sign in as a developer' })).toBeInTheDocument()
  expect(deleted).toHaveBeenCalledOnce()
})

it('asks to sign in again when the session ends in the middle', async () => {
  const user = userEvent.setup()
  answers['DELETE /api/users/me'] = signedOut
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  openPage()
  await user.click(await screen.findByRole('button', { name: 'Delete account' }))
  expect(await screen.findByRole('button', { name: 'Sign in as a developer' })).toBeInTheDocument()
})

it('says so when the page cannot be loaded', async () => {
  answers['GET /api/users/me'] = () => Response.json({ error: 'internal error' }, { status: 500 })
  openPage()
  expect(await screen.findByRole('alert')).toHaveTextContent('couldn’t load your page')
})

describe('the link on the hub', () => {
  const config = { siteUrl: 'https://example.com', siteName: 'Example' }
  const link = () => screen.queryByRole('link', { name: /^(Sign in|Your page|otter)$/ })

  it('is missing where there are no accounts', () => {
    renderWithApp(<Landing games={[]} />, { context: { config } })
    expect(link()).toBeNull()
  })

  it('asks the backend nothing until someone has signed in here', async () => {
    const fetched = vi.spyOn(globalThis, 'fetch')
    renderWithApp(<Landing games={[]} />, { context: { config: { ...config, googleClientId: 'dev' } } })
    expect(link()).toHaveAccessibleName('Sign in')
    expect(fetched).not.toHaveBeenCalled()
  })

  it('shows the username of someone who has', async () => {
    openPage()
    await screen.findByLabelText('Username')
    renderWithApp(<Landing games={[]} />, { context: { config: { ...config, googleClientId: 'dev' } } })
    for (const found of await screen.findAllByRole('link', { name: 'otter' })) expect(found).toHaveAttribute('href', '/players/me')
  })
})
