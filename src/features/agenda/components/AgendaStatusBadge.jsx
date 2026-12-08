import { CalendarClock, Check, CircleCheck, CircleMinus, CircleX } from "lucide-react";
import { STATUS_LABELS } from "../agendaPresentation";

const STATUS_ICONS = {
  agendado: CalendarClock,
  confirmado: Check,
  concluido: CircleCheck,
  falta: CircleX,
  cancelado: CircleMinus,
};

export function AgendaStatusBadge({ status }) {
  const Icon = STATUS_ICONS[status];
  if (!Icon) return null;
  return <span className="agenda-status-badge" data-agenda-status={status}>
    <Icon aria-hidden="true" size={14} />
    <span>{STATUS_LABELS[status]}</span>
  </span>;
}
