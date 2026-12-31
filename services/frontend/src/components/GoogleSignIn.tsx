import { useEffect, useRef, useState } from 'react'

const SCRIPT = 'https://accounts.google.com/gsi/client'
/** The client id of `moon run :dev`, whose backend signs in anyone who sends the token "dev". */
export const DEV_CLIENT_ID = 'dev'

interface GoogleIdentity {
  initialize: (options: { client_id: string; callback: (response: { credential: string }) => void }) => void
  renderButton: (parent: HTMLElement, options: { theme: 'outline'; size: 'large' }) => void
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleIdentity } }
  }
}

let loading: Promise<GoogleIdentity> | undefined

function loadGoogle(): Promise<GoogleIdentity> {
  loading ??= new Promise<GoogleIdentity>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT
    script.onload = () => (window.google ? resolve(window.google.accounts.id) : reject(new Error('no Google sign-in')))
    script.onerror = () => {
      script.remove()
      reject(new Error('no Google sign-in'))
    }
    document.head.append(script)
  }).catch((error: unknown) => {
    loading = undefined
    throw error
  })
  return loading
}

export function GoogleSignIn({ clientId, onToken }: { clientId: string; onToken: (idToken: string) => void }) {
  const container = useRef<HTMLDivElement>(null)
  const [blocked, setBlocked] = useState(false)

  useEffect(() => {
    if (clientId === DEV_CLIENT_ID) return
    let left = false
    loadGoogle().then(
      (google) => {
        if (left || !container.current) return
        google.initialize({ client_id: clientId, callback: ({ credential }) => onToken(credential) })
        google.renderButton(container.current, { theme: 'outline', size: 'large' })
      },
      () => {
        if (!left) setBlocked(true)
      },
    )
    return () => {
      left = true
    }
  }, [clientId, onToken])

  if (clientId === DEV_CLIENT_ID) {
    return (
      <button type="button" className="btn" onClick={() => onToken('dev')}>
        Sign in as a developer
      </button>
    )
  }
  return blocked ? (
    <p role="alert">Google&rsquo;s sign-in didn&rsquo;t load. Check that nothing is blocking it, then reload this page.</p>
  ) : (
    <div ref={container} className="google-sign-in" />
  )
}
