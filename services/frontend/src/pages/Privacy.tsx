import { Link } from 'react-router-dom'
import { PageMeta } from '../components/PageMeta'
import { ThemeToggle } from '../components/ThemeToggle'
import { useApp } from '../context/AppContext'

export function Privacy() {
  const { config } = useApp()
  return (
    <main className="page">
      <PageMeta path="/privacy" title="Privacy" />
      <header className="page-header">
        <div>
          <Link to="/">← All games</Link>
          <h1>Privacy</h1>
        </div>
        <ThemeToggle />
      </header>
      <article className="prose">
        <p>You can play every game without an account, and then we save nothing about you on our servers. Your progress stays in your browser.</p>
        <h2>If you sign in</h2>
        <p>Google tells us a number that stands for your Google account. We keep that, and never save your email or your real name. We also keep:</p>
        <ul>
          <li>your username, which starts as three random words</li>
          <li>your results for each daily you finish, and the figures worked out from them</li>
          <li>the games you have starred</li>
          <li>the friends&rsquo; groups you are in, their names, and which dailies you have started</li>
          <li>a cookie that keeps you signed in until 90 days after your last visit</li>
        </ul>
        <h2>Who sees it</h2>
        <p>
          If you join or start a friends&rsquo; group, its members see your username and your daily results from the day you join until you leave. Leaving takes them off the group&rsquo;s boards.
        </p>
        <p>Your page is hidden until you turn it on. Then anyone with its address can see your username, favourites and daily results. Turn it off and it is hidden again at once.</p>
        <h2>How long</h2>
        <p>
          We keep it until you delete your account on <Link to="/players/me">your page</Link>, which erases all of it.
        </p>
        <h2>Where</h2>
        <p>The site runs on Cloudflare and the accounts on Google Cloud. They process your internet address to deliver the pages and to limit abuse.</p>
        {config.githubRepo && (
          <p>
            Questions? <a href={`https://github.com/${config.githubRepo}/issues`}>Open an issue</a>.
          </p>
        )}
      </article>
    </main>
  )
}
