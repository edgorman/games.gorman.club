import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { GameIcon } from '../components/GameIcon'
import { PageMeta } from '../components/PageMeta'
import { SignIn } from '../components/SignIn'
import { ThemeToggle } from '../components/ThemeToggle'
import { useAccount } from '../lib/account'
import { api, ApiError, type BoardRow, type Group } from '../lib/api'
import { day, describe } from '../lib/describe'
import { games } from '../lib/games'
import { sendResults } from '../lib/results'
import { useRequest } from '../lib/useRequest'

const dailies = games.filter((game) => game.live && game.daily)
const GROUP_KEY = 'games_hub_group'

const remembered = () => {
  try {
    return localStorage.getItem(GROUP_KEY) ?? ''
  } catch {
    return ''
  }
}

const remember = (id: string) => {
  try {
    localStorage.setItem(GROUP_KEY, id)
  } catch {
    // The first group shows next time.
  }
}

const longDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })

function outcome(game: string, row: BoardRow) {
  if (row.result) return describe(game, row.result)
  if (row.status) return row.status === 'playing' ? 'Playing' : 'Not finished'
  return `${row.won ?? 0} won, ${row.finished ?? 0} finished`
}

/** One group's board for a game: a day, or the days up to today. */
function Board({ group, game }: { group: Group; game: string }) {
  const [days, setDays] = useState<1 | 7 | 30>(1)
  const [back, setBack] = useState(0)
  const date = day(days === 1 ? back : 0)
  const key = `${group.id} ${game} ${date} ${days}`
  // `of` says which board these rows are, so that another's aren't shown under this heading.
  const [found, setFound] = useState<{ of: string; rows?: BoardRow[] }>()

  useEffect(() => {
    let left = false
    // What is waiting goes first, so that it's on the board.
    sendResults()
      .then(() => api.board(group.id, game, date, days))
      .then(
        (board) => !left && setFound({ of: key, rows: board.rows }),
        () => !left && setFound({ of: key }),
      )
    return () => {
      left = true
    }
  }, [group, game, date, days, key])

  const rows = found?.of === key ? found.rows : undefined
  return (
    <section className="board">
      <div className="board-ranges" role="group" aria-label="Days shown">
        {([1, 7, 30] as const).map((n) => (
          <button key={n} type="button" className="btn btn-quiet" aria-pressed={days === n} onClick={() => setDays(n)}>
            {n === 1 ? 'Day' : `${n} days`}
          </button>
        ))}
      </div>
      {days === 1 && (
        <div className="board-days">
          <button type="button" className="btn btn-quiet" aria-label="Day before" onClick={() => setBack(back + 1)}>
            ‹
          </button>
          <h2 aria-live="polite">{back === 0 ? 'Today' : longDate(date)}</h2>
          <button type="button" className="btn btn-quiet" aria-label="Day after" disabled={back === 0} onClick={() => setBack(back - 1)}>
            ›
          </button>
        </div>
      )}
      {found?.of === key && !found.rows ? (
        <p role="alert">We couldn&rsquo;t load the board. Reload to try again.</p>
      ) : !rows ? (
        <p className="text-muted">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="text-muted">{days === 1 && back === 0 ? 'Nobody has played yet.' : 'No results.'}</p>
      ) : (
        <ol className="board-rows">
          {rows.map((row) => (
            <li key={row.username} className={row.me ? 'board-me' : undefined}>
              <span className="board-place">{row.place ?? '–'}</span>
              <span className="board-name">{row.username}</span>
              <span>{outcome(game, row)}</span>
            </li>
          ))}
        </ol>
      )}
      {days > 1 && <p className="text-muted">Ranked by days won, then days finished.</p>}
    </section>
  )
}

/** A group's code and members, with what the player may do about them. */
function Members({ group, busy, act }: { group: Group; busy: boolean; act: (request: () => Promise<unknown>) => void }) {
  const me = group.members.find((member) => member.me)?.username ?? ''
  const remove = (username: string, warning: string) => {
    if (window.confirm(warning)) act(() => api.removeMember(group.id, username))
  }
  return (
    <section className="account">
      <h2>{group.name}</h2>
      <p>
        Friends join with the code <strong className="board-code">{group.code}</strong>
      </p>
      <ul className="board-members">
        {group.members.map((member) => (
          <li key={member.username}>
            <span>
              {member.username}
              {member.me && ' (you)'}
              {member.owner && ', owner'}
            </span>
            {group.owner && !member.me && (
              <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => remove(member.username, `Remove ${member.username}? They can’t rejoin unless you unblock them.`)}>
                Remove
              </button>
            )}
          </li>
        ))}
        {group.blocked.map((username) => (
          <li key={username}>
            <span className="text-muted">{username}, removed</span>
            <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => act(() => api.unblock(group.id, username))}>
              Unblock
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="btn btn-quiet"
        disabled={busy}
        onClick={() => remove(me, group.owner ? `Close ${group.name}? Its boards are deleted for everyone.` : `Leave ${group.name}?`)}
      >
        {group.owner ? 'Close group' : 'Leave group'}
      </button>
    </section>
  )
}

function Groups({ game, onSignedOut }: { game?: string; onSignedOut: () => void }) {
  const [groups, setGroups] = useState<Group[]>()
  const [chosen, setChosen] = useState(remembered)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [failed, setFailed] = useState(false)
  const { busy, error, run } = useRequest(onSignedOut)

  const load = useCallback(async () => setGroups((await api.groups()).groups), [])
  useEffect(() => {
    let left = false
    api.groups().then(
      (found) => !left && setGroups(found.groups),
      (cause: unknown) => {
        if (cause instanceof ApiError && cause.status === 401) onSignedOut()
        else if (!left) setFailed(true)
      },
    )
    return () => {
      left = true
    }
  }, [onSignedOut])

  const choose = (id: string) => {
    setChosen(id)
    remember(id)
  }
  const act = (request: () => Promise<unknown>) =>
    void run(async () => {
      await request()
      await load()
    })
  const enter = (event: FormEvent, request: () => Promise<Group>, done: () => void) => {
    event.preventDefault()
    act(async () => {
      choose((await request()).id)
      done()
    })
  }

  if (failed) return <p role="alert">We couldn&rsquo;t load your groups. Reload to try again.</p>
  if (!groups) return <p className="text-muted">Loading…</p>
  const group = groups.find((each) => each.id === chosen) ?? groups[0]
  return (
    <>
      {groups.length > 1 && (
        <label className="board-pick">
          Group
          <select value={group.id} onChange={(event) => choose(event.target.value)}>
            {groups.map((each) => (
              <option key={each.id} value={each.id}>
                {each.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <p role="alert">{error}</p>
      {group && game && <Board key={group.id} group={group} game={game} />}
      {group && <Members group={group} busy={busy} act={act} />}
      <section className="account">
        {!group && <p>Start a group and send your friends its code, or join theirs.</p>}
        <p className="text-muted">A group sees your username and your daily results from the day you join.</p>
        <form onSubmit={(event) => enter(event, () => api.joinGroup(code, day()), () => setCode(''))}>
          <label htmlFor="code">Join with a code</label>
          <div className="account-row">
            <input id="code" value={code} maxLength={8} autoComplete="off" autoCapitalize="characters" spellCheck={false} onChange={(event) => setCode(event.target.value)} />
            <button type="submit" className="btn" disabled={busy || code.trim().length !== 8}>
              Join
            </button>
          </div>
        </form>
        <form onSubmit={(event) => enter(event, () => api.createGroup(name, day()), () => setName(''))}>
          <label htmlFor="group-name">Start a group</label>
          <div className="account-row">
            <input id="group-name" value={name} maxLength={40} autoComplete="off" onChange={(event) => setName(event.target.value)} />
            <button type="submit" className="btn" disabled={busy || !name.trim()}>
              Start
            </button>
          </div>
        </form>
      </section>
    </>
  )
}

/** Friends' groups, and their board for one game when the address names it. */
export function Leaderboards({ clientId }: { clientId: string }) {
  const { game: slug } = useParams()
  const game = dailies.find((each) => each.slug === slug)
  const { user, setUser, failed } = useAccount({ ask: true })
  const signedOut = useCallback(() => setUser(null), [setUser])
  return (
    <main className="page">
      <PageMeta path={game ? `/leaderboards/${game.slug}` : '/leaderboards'} title={game ? `${game.title} leaderboard` : 'Leaderboards'} />
      <header className="page-header">
        <div>
          {game ? <a href={`/${game.slug}/`}>← {game.title}</a> : <Link to="/">← All games</Link>}
          <h1>{game ? 'Leaderboard' : 'Leaderboards'}</h1>
        </div>
        <ThemeToggle />
      </header>
      <nav className="board-games" aria-label="Games">
        {dailies.map((each) => (
          <Link key={each.slug} to={`/leaderboards/${each.slug}`} aria-label={each.title} title={each.title} aria-current={each === game ? 'page' : undefined}>
            <GameIcon slug={each.slug} />
          </Link>
        ))}
      </nav>
      {game && <p className="board-game">{game.title}</p>}
      {failed ? (
        <p role="alert">We couldn&rsquo;t load your groups. Reload to try again.</p>
      ) : user === undefined ? (
        <p className="text-muted">Loading…</p>
      ) : user ? (
        <Groups game={game?.slug} onSignedOut={signedOut} />
      ) : (
        <SignIn clientId={clientId} reason="Sign in to compare daily results with your friends. You can play every game without signing in." onSignedIn={setUser} />
      )}
      <p>
        <Link to="/players/me">Your page</Link> · <Link to="/privacy">Privacy</Link>
      </p>
    </main>
  )
}
