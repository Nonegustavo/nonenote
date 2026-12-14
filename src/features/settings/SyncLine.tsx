import { Cloud, CloudOff, RefreshCw, TriangleAlert } from 'lucide-react'
import { format } from 'date-fns'
import type { ReactNode } from 'react'
import { cx } from '../../components/ui'
import { useSyncState } from '../../sync/controller'

function Line({ icon, children, className }: { icon: ReactNode; children: ReactNode; className?: string }) {
  return (
    <span className={cx('flex items-center gap-1.5', className)}>
      {icon}
      <span className="min-w-0">{children}</span>
    </span>
  )
}

/** The sync's state in one line, with when it last worked. */
export function SyncLine() {
  const sync = useSyncState()
  if (!sync.configured) return <Line icon={<CloudOff size={14} />} className="text-muted">Só neste aparelho</Line>
  if (sync.expired) {
    return <Line icon={<TriangleAlert size={14} />} className="text-critical">Sua sessão expirou. Entre de novo.</Line>
  }
  if (!sync.email) return <Line icon={<CloudOff size={14} />} className="text-muted">Sincronização desligada</Line>
  switch (sync.phase) {
    case 'syncing':
      return <Line icon={<RefreshCw size={14} className="animate-spin" />} className="text-ink-2">Sincronizando…</Line>
    case 'offline':
      return <Line icon={<CloudOff size={14} />} className="text-ink-2">Sem internet</Line>
    case 'error':
      return (
        <span className="block">
          <Line icon={<TriangleAlert size={14} />} className="text-critical">{sync.error ?? 'Erro ao sincronizar.'}</Line>
          {sync.errorDetail && <span className="mt-0.5 block text-xs break-words text-muted">{sync.errorDetail}</span>}
        </span>
      )
    default:
      return (
        <Line icon={<Cloud size={14} />} className="text-ink-2">
          {sync.lastOkAt ? `Sincronizado em ${format(sync.lastOkAt, "dd/MM 'às' HH:mm")}` : 'Conectado'}
        </Line>
      )
  }
}
