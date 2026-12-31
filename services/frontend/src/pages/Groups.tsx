import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PageMeta } from '../components/PageMeta'
import { SignedIn } from '../components/SignedIn'
import { api, type Group } from '../lib/api'
import { day } from '../lib/describe'
import { rememberGroup, share, useGroups } from '../lib/groups'
import { useRequest } from '../lib/useRequest'

type Act = (request: () => Promise<unknown>) => void

/** One group: its code to hand out, and its members behind a button. */
function Card({ group, busy, act }: { group: Group; busy: boolean; act: Act }) {
  const [open, setOpen] = useState(false)
  const [said, setSaid] = useState('')
  const me = group.members.find((member) => member.me)?.username ?? ''
  const remove = (username: string, warning: string) => {
    if (window.confirm(warning)) act(() => api.removeMember(group.id, username))
  }
  const invite = async () => {
    setSaid(await share(`Join ${group.name} on Gorman Club Games with the code ${group.code}: ${window.location.origin}/leaderboards/groups?code=${group.code}`))
  }
  return (
    <section className="card group" aria-label={group.name}>
      <div className="group-head">
        <div>
          <h2>{group.name}</h2>
          <span className="text-muted">
            {group.members.length} {group.members.length === 1 ? 'member' : 'members'}
            {group.owner && ' · you own it'}
          </span>
        </div>
        <button type="button" className="btn btn-quiet" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Done' : 'Members'}
        </button>
      </div>
      <div className="group-code">
        <strong>{group.code}</strong>
        <button type="button" className="btn" onClick={invite}>
          Invite
        </button>
      </div>
      <p className="page-note" role="status">
        {said}
      </p>
      {open && (
        <>
          <ul className="group-members">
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
            className="btn btn-quiet danger"
            disabled={busy}
            onClick={() => remove(me, group.owner ? `Close ${group.name}? Its boards are deleted for everyone.` : `Leave ${group.name}?`)}
          >
            {group.owner ? 'Close group' : 'Leave group'}
          </button>
        </>
      )}
    </section>
  )
}

const SHEETS = {
  join: { title: 'Enter the code', go: 'Join group', hint: 'Eight letters', length: 8 },
  new: { title: 'Name your group', go: 'Create group', hint: 'Sunday crew', length: 40 },
}

function Mine({ onSignedOut }: { onSignedOut: () => void }) {
  const { groups, failed, load } = useGroups(onSignedOut)
  const [query, setQuery] = useSearchParams()
  // An invitation's link brings its code with it.
  const invited = query.get('code') ?? ''
  const [sheet, setSheet] = useState<keyof typeof SHEETS | null>(invited ? 'join' : null)
  const [value, setValue] = useState(invited)
  const { busy, error, run } = useRequest(onSignedOut)

  const open = (next: keyof typeof SHEETS | null) => {
    setSheet(next)
    setValue('')
    if (invited) setQuery({}, { replace: true })
  }
  const act: Act = (request) =>
    void run(async () => {
      await request()
      await load()
    })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    act(async () => {
      const group = await (sheet === 'join' ? api.joinGroup(value, day()) : api.createGroup(value, day()))
      rememberGroup(group.id)
      open(null)
    })
  }

  if (failed) return <p role="alert">We couldn&rsquo;t load your groups. Reload to try again.</p>
  if (!groups) return <p className="text-muted">Loading…</p>
  const ready = sheet === 'join' ? value.trim().length === 8 : value.trim() !== ''
  return (
    <>
      {!sheet && error && <p role="alert">{error}</p>}
      {groups.length === 0 && <p>You aren&rsquo;t in a group yet. Start one and invite your friends, or join theirs.</p>}
      {groups.map((group) => (
        <Card key={group.id} group={group} busy={busy} act={act} />
      ))}
      <div className="group-actions">
        <button type="button" className="btn btn-quiet" onClick={() => open('join')}>
          Join with code
        </button>
        <button type="button" className="btn btn-quiet" onClick={() => open('new')}>
          New group
        </button>
      </div>
      <p className="page-note text-muted">A group sees your username and your daily results from the day you join.</p>
      {sheet && (
        <div className="sheet" onKeyDown={(event) => event.key === 'Escape' && open(null)}>
          <form role="dialog" aria-modal="true" aria-labelledby="sheet-title" className="account" onSubmit={submit}>
            <label id="sheet-title" htmlFor="sheet-input">
              {SHEETS[sheet].title}
            </label>
            <div className="account-row">
              <input
                id="sheet-input"
                value={value}
                maxLength={SHEETS[sheet].length}
                placeholder={SHEETS[sheet].hint}
                autoFocus
                autoComplete="off"
                autoCapitalize={sheet === 'join' ? 'characters' : 'sentences'}
                spellCheck={false}
                onChange={(event) => setValue(event.target.value)}
              />
            </div>
            <p role="alert">{error}</p>
            <button type="submit" className="btn" disabled={busy || !ready}>
              {SHEETS[sheet].go}
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => open(null)}>
              Cancel
            </button>
          </form>
        </div>
      )}
    </>
  )
}

export function Groups({ clientId }: { clientId: string }) {
  return (
    <main className="page narrow">
      <PageMeta path="/leaderboards/groups" title="Groups" />
      <SignedIn clientId={clientId}>{(signedOut) => <Mine onSignedOut={signedOut} />}</SignedIn>
    </main>
  )
}
