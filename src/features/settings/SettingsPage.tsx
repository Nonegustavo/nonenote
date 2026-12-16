import { Settings } from 'lucide-react'
import { Page } from '../../components/ui'
import { AppUpdateCard } from '../../ota/AppUpdateCard'
import { AppearanceCard } from './AppearanceCard'
import { NotesCard } from './NotesCard'
import { SyncCard } from './SyncCard'

export default function SettingsPage() {
  return (
    <Page title="Ajustes" icon={Settings} tone="settings">
      <SyncCard />
      <NotesCard />
      <AppearanceCard />
      <AppUpdateCard />
    </Page>
  )
}
