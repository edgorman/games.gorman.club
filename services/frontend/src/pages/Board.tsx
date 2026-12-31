import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { GameIcon } from '../components/GameIcon'
import { PageMeta } from '../components/PageMeta'
import { SignedIn } from '../components/SignedIn'
import { api, type BoardRow, type Group } from '../lib/api'
import { day, describe } from '../lib/describe'
import { games } from '../lib/games'
import { rememberedGroup, rememberGroup, share, useGroups } from '../lib/groups'
import { sendResults } from '../lib/results'

type Days = 1 | 7 | 30

const dailies = games.filter((game) => game.live && game.daily)
const GAME_KEY = 'games_hub_board'
// Too long for the strip of games.
const SHORT: Record<string, string> = { millionaire: 'Richer-aire' }

function rememberedGame() {
  try {
    return dailies.find((each) => each.slug === localStorage.getItem(GAME_KEY))
  } catch {
    return undefined
  }
}

const longDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** What a row says under the name, and at the end. */
function outcome(game: string, row: BoardRow): { note: string; score: string } {
  if (row.result) return { note: '', score: describe(game, row.result) }
  if (row.status) return { note: row.status === 'playing' ? 'Still playing' : 'Not finished', score: '…' }
  return { note: `${plural(row.finished ?? 0, 'day')} played`, score: plural(row.won ?? 0, 'win') }
}

function Ranking({ group, game }: { group: Group; game: (typeof dailies)[number] }) {
  const [days, setDays] = useState<Days>(1)
  const [back, setBack] = useState(0)
  const [said, setSaid] = useState('')
  const date = day(days === 1 ? back : 0)
  const key = `${group.id} ${game.slug} ${date} ${days}`
  // `of` says which board these rows are, so that another's aren't shown under this heading.
  const [found, setFound] = useState<{ of: string; rows?: BoardRow[] }>()

  useEffect(() => {
    let left = false
    // What is waiting goes first, so that it's on the board.
    sendResults()
      .then(() => api.board(group.id, game.slug, date, days))
      .then(
        (board) => !left && setFound({ of: key, rows: board.rows }),
        () => !left && setFound({ of: key }),
      )
    return () => {
      left = true
    }
  }, [group, game.slug, date, days, key])

  const rows = found?.of === key ? found.rows : undefined
  const when = days > 1 ? `Last ${days} days` : back === 0 ? 'Today' : longDate(date)

  const send = async () => {
    const lines = (rows ?? []).map((row) => `${row.place ?? '–'}. ${row.username}: ${outcome(game.slug, row).score}`)
    setSaid(await share([`${game.title} · ${group.name} · ${when === 'Today' ? longDate(date) : when}`, ...lines].join('\n')))
  }

  return (
    <>
      <div className="card board">
        <div className="board-bar">
          <span className="board-group">{group.name}</span>
          <div className="segments" role="group" aria-label="Days shown">
            {([1, 7, 30] as const).map((n) => (
              <button key={n} type="button" aria-pressed={days === n} aria-label={n === 1 ? 'Day' : `${n} days`} onClick={() => setDays(n)}>
                {n === 1 ? 'Day' : `${n}d`}
              </button>
            ))}
          </div>
        </div>
        <div className="board-days">
          {days === 1 && (
            <button type="button" aria-label="Day before" onClick={() => setBack(back + 1)}>
              ‹
            </button>
          )}
          <h2 aria-live="polite">{when}</h2>
          {days === 1 && (
            <button type="button" aria-label="Day after" disabled={back === 0} onClick={() => setBack(back - 1)}>
              ›
            </button>
          )}
        </div>
        {found?.of === key && !found.rows ? (
          <p role="alert">We couldn&rsquo;t load the board. Reload to try again.</p>
        ) : !rows ? (
          <p className="board-empty text-muted">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="board-empty text-muted">{days === 1 && back === 0 ? 'Nobody has played yet.' : 'No results.'}</p>
        ) : (
          <ol className="board-rows">
            {rows.map((row) => {
              const { note, score } = outcome(game.slug, row)
              return (
                <li key={row.username} className={row.me ? 'board-me' : undefined}>
                  <span className={row.place && row.place <= 3 ? `board-place medal-${row.place}` : 'board-place'}>{row.place ?? '–'}</span>
                  <span className="board-name">
                    <strong>
                      {row.username}
                      {row.me && ' (you)'}
                    </strong>
                    {note && <span className="text-muted">{note}</span>}
                  </span>
                  <strong>{score}</strong>
                </li>
              )
            })}
          </ol>
        )}
      </div>
      {days > 1 && <p className="page-note text-muted">Ranked by days won, then days finished.</p>}
      {rows && rows.length > 0 && (
        <button type="button" className="btn board-share" onClick={send}>
          {days === 1 && back === 0 ? 'Share today’s board' : 'Share this board'}
        </button>
      )}
      <p className="page-note" role="status">
        {said}
      </p>
    </>
  )
}

function Chosen({ game, onSignedOut }: { game: (typeof dailies)[number]; onSignedOut: () => void }) {
  const { groups, failed } = useGroups(onSignedOut)
  const [chosen, setChosen] = useState(rememberedGroup)
  if (failed) return <p role="alert">We couldn&rsquo;t load your groups. Reload to try again.</p>
  if (!groups) return <p className="text-muted">Loading…</p>
  const group = groups.find((each) => each.id === chosen) ?? groups[0]
  if (!group)
    return (
      <section className="card account">
        <p>A board compares you with a group of friends. Start one, or join theirs with its code.</p>
        <Link className="btn" to="/leaderboards/groups">
          Set up a group
        </Link>
      </section>
    )
  return (
    <>
      {groups.length > 1 && (
        <label className="board-pick">
          Group
          <select
            value={group.id}
            onChange={(event) => {
              setChosen(event.target.value)
              rememberGroup(event.target.value)
            }}
          >
            {groups.map((each) => (
              <option key={each.id} value={each.id}>
                {each.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <Ranking key={`${group.id} ${game.slug}`} group={group} game={game} />
    </>
  )
}

/** A group's board for one game: the one in the address, or the last one looked at. */
export function Board({ clientId }: { clientId: string }) {
  const { game: slug } = useParams()
  const named = dailies.find((each) => each.slug === slug)
  const game = named ?? rememberedGame() ?? dailies[0]
  // The chosen game may be off the side of the strip. The strip comes late, once the player is known.
  const show = useCallback((chip: HTMLAnchorElement | null) => chip?.scrollIntoView?.({ block: 'nearest', inline: 'center' }), [])

  useEffect(() => {
    try {
      localStorage.setItem(GAME_KEY, game.slug)
    } catch {
      // The first game shows next time.
    }
  }, [game])

  return (
    <main className="page narrow">
      <PageMeta path={named ? `/leaderboards/${named.slug}` : '/leaderboards'} title={named ? `${named.title} leaderboard` : 'Leaderboards'} />
      <SignedIn clientId={clientId} game={named}>
        {(signedOut) => (
          <>
            <nav className="board-games" aria-label="Games">
              {dailies.map((each) => (
                <Link key={each.slug} ref={each === game ? show : undefined} to={`/leaderboards/${each.slug}`} aria-current={each === game ? 'page' : undefined}>
                  <GameIcon slug={each.slug} />
                  {SHORT[each.slug] ?? each.title}
                </Link>
              ))}
            </nav>
            <Chosen game={game} onSignedOut={signedOut} />
          </>
        )}
      </SignedIn>
    </main>
  )
}
