import { Trash2 } from 'lucide-react'
import { Link } from 'react-router'
import { Card, Field, Select, Switch } from '../../components/ui'
import { useNotes, useSettings } from '../../db/hooks'
import { patch } from '../../db/repo'
import { db, SETTINGS_ID } from '../../db/schema'
import { shownTitle } from '../notes/logic'

/** How notes behave: checked items to the end, the day's note template, and the trash. */
export function NotesCard() {
  const settings = useSettings()
  const templates = (useNotes() ?? []).filter((note) => note.template)
  return (
    <Card title="Notas">
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium">Marcados vão para o fim</p>
            <p className="text-xs text-muted">Ao marcar um item de uma lista, ele desce para o fim dela.</p>
          </div>
          <Switch
            label="Marcados vão para o fim"
            checked={settings.checkedToBottom !== false}
            onChange={(checked) => void patch(db.settings, SETTINGS_ID, { checkedToBottom: checked })}
          />
        </div>
        <Field label="Modelo da nota do dia" hint={templates.length === 0 ? 'Marque uma nota como modelo (no topo da nota) para escolher aqui.' : undefined}>
          <Select
            value={templates.some((t) => t.id === settings.dailyTemplateId) ? settings.dailyTemplateId : ''}
            onChange={(event) => void patch(db.settings, SETTINGS_ID, { dailyTemplateId: event.target.value || undefined })}
          >
            <option value="">Nenhum (nota em branco)</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {shownTitle(t)}
              </option>
            ))}
          </Select>
        </Field>
        <Link to="/lixeira" className="flex h-11 items-center gap-2 rounded-xl border border-line px-3 text-sm font-medium hover:bg-surface-2">
          <Trash2 size={18} className="text-muted" /> Lixeira
        </Link>
      </div>
    </Card>
  )
}
