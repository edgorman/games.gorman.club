import { Component, type ReactNode } from 'react'
import { Link, Route, Routes, useLocation } from 'react-router-dom'
import { useApp } from './context/AppContext'
import { AppProvider } from './context/AppProvider'
import type { RuntimeConfig } from './lib/config'
import { releaseUrl } from './lib/format'
import { Landing } from './pages/Landing'
import { Board } from './pages/Board'
import { Groups } from './pages/Groups'
import { Me } from './pages/Me'
import { Player } from './pages/Player'
import { Privacy } from './pages/Privacy'

function NotFound() {
  return (
    <div className="page">
      <p className="center-note">Page not found.</p>
      <Link to="/">← All games</Link>
    </div>
  )
}

interface BoundaryProps {
  pathname: string
  children: ReactNode
}

class PageErrorBoundary extends Component<BoundaryProps, { failed: boolean; pathname: string }> {
  state = { failed: false, pathname: this.props.pathname }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  static getDerivedStateFromProps(props: BoundaryProps, state: { pathname: string }) {
    return props.pathname === state.pathname ? null : { failed: false, pathname: props.pathname }
  }

  componentDidCatch(error: unknown) {
    console.error(error)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="page">
        <p role="alert" className="center-note">
          Something went wrong showing this page.
        </p>
        <Link to="/">← All games</Link>
      </div>
    )
  }
}

function Footer() {
  const { config } = useApp()
  if (!config.githubRepo) return null
  return (
    <footer className="site-footer text-muted">
      <a href={`https://github.com/${config.githubRepo}`}>GitHub</a>
      {config.version && <a href={releaseUrl(config.githubRepo, config.version)}>{config.version}</a>}
    </footer>
  )
}

function App({ config }: { config: RuntimeConfig }) {
  const { pathname } = useLocation()
  return (
    <AppProvider config={config}>
      <PageErrorBoundary pathname={pathname}>
        <Routes>
          <Route path="/" element={<Landing />} />
          {config.googleClientId && <Route path="/players/me" element={<Me clientId={config.googleClientId} />} />}
          {config.googleClientId && <Route path="/players/:username" element={<Player />} />}
          {config.googleClientId && <Route path="/leaderboards/:game?" element={<Board clientId={config.googleClientId} />} />}
          {config.googleClientId && <Route path="/leaderboards/groups" element={<Groups clientId={config.googleClientId} />} />}
          {config.googleClientId && <Route path="/privacy" element={<Privacy />} />}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </PageErrorBoundary>
      <Footer />
    </AppProvider>
  )
}

export default App
