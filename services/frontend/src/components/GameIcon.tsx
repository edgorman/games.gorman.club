import type { ReactNode } from 'react'

// Drawn in the card's own colours: --accent, --on-accent and white.
const ICONS: Record<string, ReactNode> = {
  millionaire: (
    <g fill="var(--accent)" stroke="var(--on-accent)" strokeWidth="2.500">
      <path d="M10 45v7c0 4 10 8 22 8s22-4 22-8v-7" />
      <ellipse cx="32" cy="45" rx="22" ry="8" />
      <path d="M7 31v7c0 4 10 8 22 8s22-4 22-8v-7" />
      <ellipse cx="29" cy="31" rx="22" ry="8" />
      <path d="M12 16v7c0 4 10 8 22 8s22-4 22-8v-7" />
      <ellipse cx="34" cy="16" rx="22" ry="8" />
      <ellipse cx="34" cy="16" rx="13" ry="4" fill="#fff" stroke="none" />
    </g>
  ),
  solitaire: (
    <>
      <rect x="3" y="5" width="58" height="54" rx="9" fill="#fff" />
      <path d="M3 20v-6a9 9 0 0 1 9-9h40a9 9 0 0 1 9 9v6z" fill="var(--accent)" />
      <g fill="var(--on-accent)">
        <circle cx="12" cy="12.500" r="2.400" />
        <circle cx="19.500" cy="12.500" r="2.400" />
        <circle cx="27" cy="12.500" r="2.400" />
        <path
          transform="translate(17 24) scale(1.250)"
          d="M12 1.500C7 7 2 10.500 2 15a4.700 4.700 0 0 0 8.700 2.400c-.2 2.200-1.200 4-2.900 5.100h8.400c-1.700-1.100-2.700-2.900-2.900-5.100A4.700 4.700 0 0 0 22 15c0-4.500-5-8-10-13.500z"
        />
      </g>
    </>
  ),
  'know-it-all': (
    <>
      <path d="M24 2h16l20 58H4z" fill="#fff" opacity=".28" />
      <g fill="var(--accent)" stroke="var(--on-accent)" strokeWidth="2.500" strokeLinejoin="round">
        <path d="M32 50v8M22 60h20" fill="none" strokeWidth="4" strokeLinecap="round" />
        <path d="M19 40V22a9 9 0 0 1 9-9h8a9 9 0 0 1 9 9v18z" />
        <rect x="17" y="38" width="30" height="12" rx="4" />
        <rect x="11" y="30" width="9" height="20" rx="4.500" />
        <rect x="44" y="30" width="9" height="20" rx="4.500" />
      </g>
    </>
  ),
  jigsaw: (
    <path
      d="M8 20h13c2 0 2.500-1.500 1.500-3a7.500 7.500 0 1 1 13 0c-1 1.500-.5 3 1.500 3h11v12c0 2 1.500 2.500 3 1.500a7.500 7.500 0 1 1 0 13c-1.500-1-3-.5-3 1.500v12H35c-2 0-2.500-1.500-1.500-3a6.500 6.500 0 1 0-11 0c1 1.500.5 3-1.500 3H8V47c0-2 1.500-2.500 3-1.500a6.500 6.500 0 1 0 0-11c-1.500 1-3 .5-3-1.500z"
      fill="var(--accent)"
      stroke="#fff"
      strokeWidth="3"
      strokeLinejoin="round"
    />
  ),
  'letter-rip': (
    <>
      <clipPath id="rip-top">
        <path d="M0 0h64v26l-8 6-8-6-8 6-8-6-8 6-8-6-8 6-8-6z" />
      </clipPath>
      <clipPath id="rip-bottom">
        <path d="M0 64h64V26l-8 6-8-6-8 6-8-6-8 6-8-6-8 6-8-6z" />
      </clipPath>
      {['top', 'bottom'].map((half) => (
        <g key={half} transform={half === 'top' ? 'translate(-2 -2) rotate(-5 32 32)' : 'translate(2 5)'}>
          <g clipPath={`url(#rip-${half})`}>
            <rect x="8" y="6" width="48" height="50" rx="8" fill={half === 'top' ? 'var(--accent)' : '#fff'} />
            <path d="M25 46V17h9a7.500 7.500 0 0 1 0 15h-9M34 32l8 14" fill="none" stroke="var(--on-accent)" strokeWidth="6" strokeLinejoin="round" />
          </g>
        </g>
      ))}
    </>
  ),
  'crossy-mccrossword': (
    <>
      <rect x="4" y="4" width="56" height="56" rx="8" fill="var(--on-accent)" />
      <path d="M8 8h15v15H8zM41 8h15v15H41zM8 41h15v15H8zM41 41h15v15H41z" fill="#fff" />
      <path d="M8 24.500h15v15H8zM24.500 24.500h15v15h-15zM41 24.500h15v15H41z" fill="var(--accent)" />
      <path d="m12 36 3.500-8 3.500 8M13.300 33.500h4.400M29 28v8h3a2 2 0 0 0 0-4h-3 2.500a2 2 0 0 0 0-4zM51.500 29.300a4 4 0 1 0 0 5.400" fill="none" stroke="var(--on-accent)" strokeWidth="2" strokeLinejoin="round" />
    </>
  ),
  'number-nook': (
    <>
      <rect x="4" y="4" width="56" height="56" rx="10" fill="#fff" />
      <rect x="23" y="23" width="18" height="18" fill="var(--accent)" />
      <path d="M23 4v56M41 4v56M4 23h56M4 41h56" stroke="var(--on-accent)" strokeWidth="2" />
      <path d="M10 9h7l-4 10M47.500 11l3-2v10M34 37V27l-6 7h9M10 46h7l-4 4a3 3 0 1 1-3 4" fill="none" stroke="var(--on-accent)" strokeWidth="2.500" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  tetris: (
    <>
      <path d="M10 5h44a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H40v14a2 2 0 0 1-2 2H26a2 2 0 0 1-2-2V21H10a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" fill="var(--accent)" />
      <path d="M24 6v15h16V6" fill="none" stroke="var(--on-accent)" strokeWidth="2" opacity=".5" />
      <path d="M8 29h13v13H8zM43 29h13v13H43zM8 45h13v13H8zM25.500 45h13v13h-13zM43 45h13v13H43z" fill="#fff" />
    </>
  ),
  'fairway-finder': (
    <>
      <ellipse cx="32" cy="50" rx="29" ry="11" fill="var(--accent)" />
      <ellipse cx="37" cy="48" rx="8" ry="3" fill="var(--on-accent)" />
      <path d="M37 48V5" fill="none" stroke="#fff" strokeWidth="3.500" strokeLinecap="round" />
      <path d="M37 5 12 14l25 10z" fill="#e0322b" stroke="#fff" strokeWidth="2.500" strokeLinejoin="round" />
      <circle cx="17" cy="48" r="6" fill="#fff" stroke="var(--on-accent)" strokeWidth="1.500" />
    </>
  ),
  places: (
    <>
      <path d="M4 17 23 9l18 8 19-8v42l-19 8-18-8-19 8z" fill="#fff" stroke="var(--on-accent)" strokeWidth="2.500" strokeLinejoin="round" />
      <path d="M23 9v42M41 17v42" fill="none" stroke="var(--on-accent)" strokeWidth="2.500" opacity=".35" />
      <path d="m8 48 9-6 6 3 8-4M46 47l10-5" fill="none" stroke="var(--on-accent)" strokeWidth="2.500" strokeLinecap="round" strokeDasharray="4 4" opacity=".55" />
      <path d="M36 47C27 35 23 29 23 21a13 13 0 0 1 26 0c0 8-4 14-13 26z" fill="var(--accent)" stroke="var(--on-accent)" strokeWidth="2.500" strokeLinejoin="round" />
      <circle cx="36" cy="21" r="5" fill="#fff" />
    </>
  ),
  'booster-catch': (
    <>
      <path d="M9 9l1.200 3.300L13.500 13.500l-3.300 1.200L9 18l-1.200-3.300L4.500 13.500l3.300-1.200zM54 20l1 2.500 2.500 1-2.500 1-1 2.500-1-2.500-2.500-1 2.500-1z" fill="#ffd86b" />
      <path d="M26 40h12c4 7 1 13-6 20-7-7-10-13-6-20z" fill="var(--accent)" />
      <path d="M29 41h6c2 5 1 9-3 13-4-4-5-8-3-13z" fill="#fff3b0" />
      <g fill="#fff">
        <circle cx="9" cy="57" r="5.500" />
        <circle cx="18" cy="53.500" r="7" />
        <circle cx="46" cy="53.500" r="7" />
        <circle cx="55" cy="57" r="5.500" />
        <path d="M4 56h56v4a2.500 2.500 0 0 1-2.500 2.500h-51A2.500 2.500 0 0 1 4 60z" />
      </g>
      <path d="M26 56c1-5 1-9 0-13h12c-1 4-1 8 0 13z" fill="var(--accent)" />
      <path d="M29.500 56c.8-5 .8-9 0-13h5c-.8 4-.8 8 0 13z" fill="#fff3b0" />
      <path d="M25 27v11L14 48l3-13zM39 27v11l11 10-3-13zM25 14v6l-8-3v-5zM39 14v6l8-3v-5z" fill="var(--accent)" />
      <path d="M25 42V17C25 9 28 4 32 1c4 3 7 8 7 16v25z" fill="#fff" />
      <path d="M34 42V2.700C37 6 39 11 39 17v25z" fill="#b9c6da" />
      <path d="M25.300 14C26 8 28.500 4 32 1c3.500 3 6 7 6.700 13z" fill="var(--on-accent)" />
      <path d="M25 27h14v3.500H25z" fill="var(--accent)" />
    </>
  ),
  'word-tiles': (
    <>
      <g stroke="var(--on-accent)" strokeWidth="2.500" strokeLinejoin="round">
        <rect x="22.500" y="2.500" width="19" height="19" rx="4" fill="#fff" />
        <rect x="3" y="22" width="19" height="19" rx="4" fill="#fff" />
        <rect x="42" y="22" width="19" height="19" rx="4" fill="#fff" />
        <rect x="22.500" y="41.500" width="19" height="19" rx="4" fill="#fff" />
        <rect x="22.500" y="22" width="19" height="19" rx="4" fill="var(--accent)" />
      </g>
      <g fill="none" stroke="var(--on-accent)" strokeWidth="2.800" strokeLinecap="round" strokeLinejoin="round">
        <path d="M7.500 27l2.500 9 2.500-7 2.500 7 2.500-9M46.500 27l2.500 9 2.500-7 2.500 7 2.500-9M28 7.500h8M32 7.500v9.500M28.500 46.500l3.500 4.700 3.500-4.700M32 51.200v4.800" />
        <circle cx="32" cy="31.500" r="4.800" />
      </g>
    </>
  ),
  'it-hertz': (
    <>
      <circle cx="32" cy="32" r="28" fill="none" stroke="#fff" strokeWidth="3" opacity=".35" />
      <path d="M4 32c5-22 9-22 14 0s9 22 14 0 9-22 14 0 9 22 14 0" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
      <path d="M41 8v48" stroke="var(--on-accent)" strokeWidth="8" strokeLinecap="round" />
      <path d="M41 8v48" stroke="var(--accent)" strokeWidth="4" strokeLinecap="round" />
      <circle cx="41" cy="44" r="8" fill="var(--accent)" stroke="var(--on-accent)" strokeWidth="2.500" />
    </>
  ),
  'room-demo': (
    <>
      <rect x="4" y="6" width="44" height="31" rx="5" fill="#fff" />
      <path d="M18 44h16" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      <circle cx="17" cy="21" r="5" fill="var(--accent)" stroke="var(--on-accent)" strokeWidth="2" />
      <circle cx="30" cy="16" r="5" fill="#2f7fe0" />
      <rect x="38" y="24" width="22" height="36" rx="5" fill="var(--accent)" stroke="var(--on-accent)" strokeWidth="2.500" />
      <path d="M46 54h6" stroke="var(--on-accent)" strokeWidth="2.500" strokeLinecap="round" />
    </>
  ),
}

export function GameIcon({ slug }: { slug: string }) {
  const icon = ICONS[slug]
  return icon ? (
    <svg className="game-icon" viewBox="0 0 64 64" aria-hidden="true">
      {icon}
    </svg>
  ) : null
}
