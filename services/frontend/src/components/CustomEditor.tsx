import { useRef, useState, type PointerEvent } from 'react'
import { arrange, type Custom } from '../lib/custom'
import type { Game } from '../lib/games'

const Icon = ({ path }: { path: string }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={path} />
  </svg>
)

/** Puts the games in an order and chooses which to show. Each change is saved as it is made. */
export function CustomEditor({ games, custom, onChange }: { games: Game[]; custom: Custom; onChange: (custom: Custom) => void }) {
  const list = useRef<HTMLOListElement>(null)
  const [dragged, setDragged] = useState('')
  const [said, setSaid] = useState('')
  const sorted = arrange(games, custom)

  const move = (from: number, to: number) => {
    if (to < 0 || to >= sorted.length || to === from) return
    const order = sorted.map((game) => game.slug)
    order.splice(to, 0, ...order.splice(from, 1))
    onChange({ ...custom, order })
    setSaid(`${sorted[from].title}, ${to + 1} of ${sorted.length}`)
  }
  const drag = (event: PointerEvent) => {
    const from = sorted.findIndex((game) => game.slug === dragged)
    if (from < 0) return
    const middles = [...list.current!.children].map((row) => row.getBoundingClientRect()).map((box) => box.top + box.height / 2)
    if (event.clientY < 60) window.scrollBy(0, -12)
    else if (event.clientY > window.innerHeight - 60) window.scrollBy(0, 12)
    // A row gives way once the pointer passes its middle.
    move(from, middles.filter((middle, i) => (i < from ? middle < event.clientY : i > from && middle < event.clientY)).length)
  }
  const toggle = ({ slug }: Game) => {
    const hidden = custom.hidden.includes(slug) ? custom.hidden.filter((other) => other !== slug) : [...custom.hidden, slug]
    onChange({ ...custom, hidden })
  }

  return (
    <>
      {/* The list holds the pointer, because a row loses it when it moves. */}
      <ol className="custom" ref={list} onPointerMove={drag} onLostPointerCapture={() => setDragged('')}>
        {sorted.map((game, i) => (
          <li key={game.slug} className={dragged === game.slug ? 'dragged' : undefined}>
            <label>
              <input type="checkbox" checked={!custom.hidden.includes(game.slug)} onChange={() => toggle(game)} />
              {game.title}
            </label>
            <button type="button" aria-label={`Move ${game.title} up`} disabled={i === 0} onClick={() => move(i, i - 1)}>
              <Icon path="m6 15 6-6 6 6" />
            </button>
            <button type="button" aria-label={`Move ${game.title} down`} disabled={i === sorted.length - 1} onClick={() => move(i, i + 1)}>
              <Icon path="m6 9 6 6 6-6" />
            </button>
            {/* For a finger or a mouse; the buttons do the same for everyone else. */}
            <span
              className="grip"
              title="Drag to move"
              onPointerDown={(event) => {
                list.current!.setPointerCapture(event.pointerId)
                setDragged(game.slug)
              }}
            >
              <Icon path="M5 9h14M5 15h14" />
            </span>
          </li>
        ))}
      </ol>
      <p role="status" className="sr-only">
        {said}
      </p>
    </>
  )
}
