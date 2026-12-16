import type { SVGProps } from 'react'
import { cx } from './ui'

/**
 * The None family's icons: a clipboard filled in the app's color, with a drawing cut out of it that tells
 * the apps apart (NoneNote's ruled lines, NoneTask's dots, NoneCash's table, NoneFit's bars). Drawn on 24
 * units, as the icon files (public/icon.svg, the Android launcher).
 */
export type FamilyApp = 'note' | 'task' | 'cash' | 'fit'

export const FAMILY_COLOR: Record<FamilyApp, string> = {
  note: '#72A7F2',
  task: '#E3A452',
  cash: '#E9D24C',
  fit: '#4DB6AE',
}

/** The cut-outs, in the page's color (they read as holes on the dark page). */
const HOLE = '#15161A'

function Drawing({ app }: { app: FamilyApp }) {
  switch (app) {
    case 'note':
      return (
        <>
          {[9.25, 13.45, 17.65].map((y) => (
            <rect key={y} x="6.85" y={y} width="10.3" height="1.1" rx=".55" fill={HOLE} />
          ))}
        </>
      )
    case 'task':
      return (
        <>
          {[9.8, 14, 18.2].flatMap((cy) => [7.8, 12, 16.2].map((cx) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r=".95" fill={HOLE} />))}
        </>
      )
    case 'cash':
      return (
        <g stroke={HOLE} strokeWidth="1.05" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <rect x="7.2" y="8.2" width="9.6" height="11.6" rx=".5" />
          <path d="M7.2 12.07H16.8M7.2 15.93H16.8M12 8.2V19.8" />
        </g>
      )
    case 'fit':
      return (
        <>
          <rect x="6.9" y="14" width="2.9" height="6.4" rx=".7" fill={HOLE} />
          <rect x="10.6" y="10" width="2.9" height="10.4" rx=".7" fill={HOLE} />
          <rect x="14.3" y="16.6" width="2.9" height="3.8" rx=".7" fill={HOLE} />
        </>
      )
  }
}

/** An app's clipboard, in its color. */
export function FamilyIcon({ app, size = 24, className, ...props }: { app: FamilyApp; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill={FAMILY_COLOR[app]} className={cx('shrink-0', className)} {...props}>
      <rect x="3.6" y="3.4" width="16.8" height="19.2" rx="2.8" />
      <rect x="7.6" y="1.2" width="8.8" height="4.6" rx="1.6" stroke={HOLE} strokeWidth="1.4" />
      <Drawing app={app} />
    </svg>
  )
}

/**
 * The other apps of the family, for the menu's switcher. NoneTask's address is the one the notes already
 * link to (task/send.ts); NoneCash and NoneFit are served the same way, from their repositories (nonecash
 * and fitness) on the same GitHub Pages site. In the Android app, NoneTask opens by its own scheme.
 */
export const FAMILY_APPS: { app: Exclude<FamilyApp, 'note'>; name: string; web: string; android?: string }[] = [
  { app: 'task', name: 'NoneTask', web: 'https://nonegustavo.github.io/nonetask/', android: 'nonetask://app/' },
  { app: 'cash', name: 'NoneCash', web: 'https://nonegustavo.github.io/nonecash/' },
  { app: 'fit', name: 'NoneFit', web: 'https://nonegustavo.github.io/fitness/' },
]
