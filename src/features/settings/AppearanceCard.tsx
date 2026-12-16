import { Card, Field, Segmented } from '../../components/ui'
import { useSettings } from '../../db/hooks'
import { updateSettings } from '../../db/settings'
import type { Theme } from '../../db/types'

const THEMES: { value: Theme; label: string }[] = [
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
  { value: 'system', label: 'Sistema' },
]

/** Light, dark, or as the device is (the Layout puts it on the page). */
export function AppearanceCard() {
  const settings = useSettings()
  return (
    <Card title="Aparência">
      <Field label="Tema" group hint="Sistema segue o modo claro ou escuro do aparelho.">
        <Segmented label="Tema" value={settings.theme ?? 'system'} options={THEMES} onChange={(theme) => void updateSettings(() => ({ theme }))} />
      </Field>
    </Card>
  )
}
