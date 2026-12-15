import { Library, NotebookPen, Settings, type LucideIcon } from 'lucide-react'
import { Suspense, useEffect } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { useSharedIn } from '../features/notes/receive'
import { purgeTrash } from '../features/notes/store'
import { SyncLine } from '../features/settings/SyncLine'
import { toneColor, ToneContext, type Tone } from './tone'
import { cx } from './ui'

interface Section {
  to: string
  label: string
  icon: LucideIcon
  tone: Tone
}

const SECTIONS: Section[] = [
  { to: '/', label: 'Notas', icon: NotebookPen, tone: 'notes' },
  { to: '/livros', label: 'Livros', icon: Library, tone: 'books' },
  { to: '/ajustes', label: 'Ajustes', icon: Settings, tone: 'settings' },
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

export function Layout() {
  const { pathname } = useLocation()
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
        <aside className="hidden border-r border-line bg-surface p-4 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-60 lg:shrink-0 lg:flex-col">
          <div className="mb-6 flex items-center gap-2 px-2 text-lg font-semibold">
            <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="size-7" />
            NoneNote
          </div>
          <nav className="flex-1 space-y-1">
            {SECTIONS.map(({ to, label, icon: Icon, tone: own }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  cx('flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition', isActive ? 'bg-surface-2 text-ink' : 'text-ink-2 hover:bg-surface-2')
                }
              >
                <Icon size={18} style={{ color: toneColor(own) }} />
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="mt-3 px-2 text-xs">
            <SyncLine />
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          <Suspense fallback={null}>
            <Outlet />
          </Suspense>
        </main>

        <nav
          hidden={inNote}
          className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
        >
          <div className="mx-auto grid max-w-md grid-cols-3">
            {SECTIONS.map(({ to, label, icon: Icon, tone: own }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  cx('flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium transition', isActive ? 'text-accent-ink' : 'text-muted')
                }
                style={({ isActive }) => (isActive ? { color: toneColor(own) } : undefined)}
              >
                <Icon size={22} />
                {label}
              </NavLink>
            ))}
          </div>
        </nav>
      </div>
    </ToneContext>
  )
}
