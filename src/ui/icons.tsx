import type { ReactNode } from 'react'

/** Drawn as outlines. The stylesheet fills the icon of the active tab. */
function Icon({ children }: { children: ReactNode }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      {children}
    </svg>
  )
}

export const CalendarIcon = () => (
  <Icon>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
    <path className="detail" d="M3.5 10h17" />
    <path d="M8 2.75V6M16 2.75V6" />
  </Icon>
)

export const PeopleIcon = () => (
  <Icon>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 19.5c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6z" />
    <path d="M15.5 4.9a3.5 3.5 0 0 1 0 6.2M18.2 14.3c2 .9 3.3 2.7 3.3 5.2h-2.6" />
  </Icon>
)

export const WalletIcon = () => (
  <Icon>
    <path d="M3.5 7.5v10a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2z" />
    <path d="M3.5 7.5a2 2 0 0 1 2-2H17v2" />
    <circle className="detail" cx="16.5" cy="13.5" r="1" />
  </Icon>
)

export const MoreIcon = () => (
  <Icon>
    <circle cx="5" cy="12" r="1.9" />
    <circle cx="12" cy="12" r="1.9" />
    <circle cx="19" cy="12" r="1.9" />
  </Icon>
)
