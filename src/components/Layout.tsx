import { CalendarDays, LayoutTemplate, Library, NotebookPen, Settings, type LucideIcon } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Suspense, useEffect } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useSharedIn } from '../features/notes/receive'
import { purgeTrash } from '../features/notes/store'
import { db, SETTINGS_ID } from '../db/schema'
import { isAndroidApp } from '../lib/platform'
import { applyTheme } from '../lib/theme'
import { FAMILY_APPS, FamilyIcon } from './brand'
import { ToneContext, type Tone } from './tone'
import { cx } from './ui'

interface Section {
  to: string
  label: string
  icon: LucideIcon
  tone: Tone
}

/** The phone's bar at the bottom. */
const SECTIONS: Section[] = [
  { to: '/', label: 'Notas', icon: NotebookPen, tone: 'notes' },
  { to: '/livros', label: 'Livros', icon: Library, tone: 'books' },
  { to: '/ajustes', label: 'Ajustes', icon: Settings, tone: 'settings' },
]

type MenuItem = { to: string; label: string; icon: LucideIcon; active: (pathname: string, search: URLSearchParams) => boolean }

/** The computer's menu on the left: a few more ways in than the phone's bar. */
const MENU: MenuItem[] = [
  {
    to: '/',
    label: 'Notas',
    icon: NotebookPen,
    active: (pathname, search) => (pathname === '/' && search.get('modelos') !== '1') || (pathname.startsWith('/nota/') && !pathname.startsWith('/nota/dia-')),
  },
  { to: '/dia/hoje', label: 'Nota de hoje', icon: CalendarDays, active: (pathname) => pathname.startsWith('/nota/dia-') },
  { to: '/livros', label: 'Livros', icon: Library, active: (pathname) => pathname.startsWith('/livros') },
  { to: '/?modelos=1', label: 'Modelos', icon: LayoutTemplate, active: (pathname, search) => pathname === '/' && search.get('modelos') === '1' },
  { to: '/ajustes', label: 'Ajustes', icon: Settings, active: (pathname) => pathname.startsWith('/ajustes') },
]

const toneFor = (pathname: string): Tone =>
  SECTIONS.find((s) => s.to !== '/' && (pathname === s.to || pathname.startsWith(`${s.to}/`)))?.tone ?? 'notes'

declare global {
  interface Window {
    /** Asked by the Android app before going back: "handled" when it closed an open sheet instead. */
    nonenoteBack?: () => 'handled' | 'none'
  }
}

window.nonenoteBack = () => {
  if (!document.querySelector('[role="dialog"]')) return 'none'
  // The sheets close on Escape, the innermost first.
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  return 'handled'
}

/** Opens another app of the family: by its own scheme in the Android app where it has one, else its site. */
function openFamilyApp(web: string, android?: string) {
  if (android && isAndroidApp()) window.location.href = android
  else window.open(web, '_blank', 'noopener')
}

/**
 * The theme of the settings (light, dark or the device's), on the page. Only once they are read: before
 * that, the one index.html put there from the last time stays (no flash of the other theme).
 */
function useTheme() {
  const theme = useLiveQuery(async () => (await db.settings.get(SETTINGS_ID))?.theme ?? 'system', [], null)
  useEffect(() => {
    if (theme) applyTheme(theme)
  }, [theme])
}

export function Layout() {
  useTheme()
  const { pathname, search } = useLocation()
  const params = new URLSearchParams(search)
  // Shares from other apps (Android) open as new notes.
  useSharedIn()
  // Notes in the trash for more than 30 days go for good, once per start.
  useEffect(() => {
    void purgeTrash().catch(() => undefined)
  }, [])
  const tone = toneFor(pathname)
  // A note's page has its own bar at the bottom (its tools), in place of the sections.
  const inNote = pathname.startsWith('/nota/')
  // A new screen opens at its top: all screens share the page's scroll.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <ToneContext value={tone}>
      <div data-tone={tone} data-screen="" className="min-h-dvh overflow-x-clip lg:flex">
        <aside
          aria-label="Menu"
          className="hidden border-r border-line lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-[72px] lg:shrink-0 lg:flex-col lg:items-center lg:gap-2 lg:py-5"
        >
          <Link to="/" aria-label="NoneNote" title="NoneNote" className="rounded-xl transition active:scale-95">
            <FamilyIcon app="note" size={40} />
          </Link>
          <div className="h-4" />
          <nav aria-label="Seções" className="flex flex-col gap-2">
            {MENU.map(({ to, label, icon: Icon, active }) => {
              const on = active(pathname, params)
              return (
                <Link
                  key={to}
                  to={to}
                  aria-label={label}
                  title={label}
                  aria-current={on ? 'page' : undefined}
                  className={cx(
                    'flex size-11 items-center justify-center rounded-[10px] transition',
                    on ? 'bg-accent/18 text-accent-ink' : 'text-ink-2 hover:bg-surface hover:text-ink',
                  )}
                >
                  <Icon size={22} strokeWidth={1.8} />
                </Link>
              )
            })}
          </nav>
          <div className="flex-1" />
          <div className="flex flex-col items-center gap-2.5" aria-label="Outros apps">
            {FAMILY_APPS.map(({ app, name, web, android }) => (
              <button
                key={app}
                type="button"
                onClick={() => openFamilyApp(web, android)}
                aria-label={`Abrir o ${name}`}
                title={name}
                className="rounded-lg p-0.5 opacity-80 transition hover:opacity-100 active:scale-95"
              >
                <FamilyIcon app={app} size={28} />
              </button>
            ))}
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          <Suspense fallback={null}>
            <Outlet />
          </Suspense>
        </main>

        <nav
          hidden={inNote}
          aria-label="Seções"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-plane/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
        >
          <div className="mx-auto grid max-w-md grid-cols-3">
            {SECTIONS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  cx('flex flex-col items-center gap-1 pt-2 pb-1.5 text-[11px] font-medium transition', isActive ? 'text-accent-ink' : 'text-ink-2')
                }
              >
                {({ isActive }) => (
                  <>
                    <span className={cx('flex h-7 w-12 items-center justify-center rounded-full transition', isActive && 'bg-accent/18')}>
                      <Icon size={20} strokeWidth={1.8} />
                    </span>
                    {label}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </nav>
      </div>
    </ToneContext>
  )
}
