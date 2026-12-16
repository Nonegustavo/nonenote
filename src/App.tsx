import { lazy } from 'react'
import { createHashRouter, Navigate, RouterProvider, useRouteError } from 'react-router'
import { Layout } from './components/Layout'
import { ToastProvider } from './components/Toast'
import { Button } from './components/ui'
import NotesPage from './features/notes/NotesPage'
import NotesShell from './features/notes/NotesShell'

// Hash routing works the same on GitHub Pages, in the installed PWA and inside Capacitor.
const NotePage = lazy(() => import('./features/notes/NotePage'))
const NewNote = lazy(() => import('./features/notes/NewNote'))
const DailyNote = lazy(() => import('./features/notes/DailyNote'))
const TrashPage = lazy(() => import('./features/notes/TrashPage'))
const BooksPage = lazy(() => import('./features/notes/BooksPage'))
const SettingsPage = lazy(() => import('./features/settings/SettingsPage'))

const router = createHashRouter([
  {
    path: '/',
    element: <Layout />,
    errorElement: <RouteError />,
    children: [
      {
        // On the computer, the list of notes stays beside the open note.
        element: <NotesShell />,
        children: [
          { index: true, element: <NotesPage /> },
          // NoneTask links a bullet to its note here (#/nota/<id>), and the Android app opens it from nonenote://app/nota/<id>.
          { path: 'nota/:id', element: <NotePage /> },
        ],
      },
      { path: 'nova', element: <NewNote /> },
      // A day's note: NoneTask opens it from a day's page (#/dia/AAAA-MM-DD, nonenote://app/dia/AAAA-MM-DD).
      { path: 'dia/:day', element: <DailyNote /> },
      { path: 'lixeira', element: <TrashPage /> },
      { path: 'livros', element: <BooksPage /> },
      { path: 'ajustes', element: <SettingsPage /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])

/** Usually a page chunk that changed after an app update; reloading fetches the new one. */
function RouteError() {
  const error = useRouteError()
  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <h1 className="text-xl font-semibold">Algo deu errado</h1>
      <p className="mt-2 text-sm text-ink-2">Pode ser uma atualização do app. Recarregar costuma resolver.</p>
      <Button variant="primary" className="mt-6" onClick={() => location.reload()}>
        Recarregar
      </Button>
      <p className="mt-6 text-xs break-words text-muted">{error instanceof Error ? error.message : String(error)}</p>
    </div>
  )
}

export function App() {
  return (
    <ToastProvider>
      <RouterProvider router={router} />
    </ToastProvider>
  )
}
