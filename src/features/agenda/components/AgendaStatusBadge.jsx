import { CalendarClock, Check, CircleCheck, CircleMinus, CircleX, Clock3 } from "lucide-react";
import { PENDING_STATUS_LABEL, STATUS_LABELS } from "../agendaPresentation";

const STATUS_ICONS = {
  agendado: CalendarClock,
  confirmado: Check,
  concluido: CircleCheck,
  falta: CircleX,
  cancelado: CircleMinus,
};

export function AgendaStatusBadge({ status, pending = false }) {
  const Icon = pending ? Clock3 : STATUS_ICONS[status];
  if (!Icon) return null;
  const badge = <span className="agenda-status-badge" data-agenda-status={status} data-agenda-pending={pending || undefined}>
    <Icon aria-hidden="true" size={14} />
    <span>{pending ? PENDING_STATUS_LABEL : STATUS_LABELS[status]}</span>
  </span>;
  return pending ? <span className="agenda-status-with-note">
    {badge}<small>Aguardando classificação.</small>
  </span> : badge;
}
